"""Generate and validate both hosts' sitemaps from published index.html files.

Run: python scripts/generate_sitemap.py
Check without writing: python scripts/generate_sitemap.py --check
"""

import argparse
import datetime
from html.parser import HTMLParser
import io
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import quote, urlsplit
import xml.etree.ElementTree as ET


ROOT = Path(__file__).resolve().parent.parent
LEGACY_URL = "https://retuneworks.github.io/"
SITE_URL = "https://retuneworks.retuneworks.workers.dev/"
NAMESPACE = "http://www.sitemaps.org/schemas/sitemap/0.9"
# Match the Cloudflare build's page allowlist.
PAGE_DIRS = ("about", "ai", "buy", "contact", "instruments")
EXCLUDED_DIRS = {"_site", "node_modules", "public", "scripts", "test", "tests",
                 "tmp", "temp", "backup", "backups", "draft", "drafts"}
# These pages are published by the separate BOSS project under the same host.
# Their canonical URLs and indexability were verified on the live pages.
# No lastmod is emitted because this repository cannot establish their edit dates.
EXTERNAL_PAGES = (
    LEGACY_URL + "boss-serial-decoder/",
    LEGACY_URL + "boss-serial-decoder/en/",
    LEGACY_URL + "boss-serial-decoder/about.html",
    LEGACY_URL + "boss-serial-decoder/en/about.html",
)


class HeadParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.in_title = False
        self.title = ""
        self.description = ""
        self.in_head = False
        self.canonicals = []
        self.og_urls = []
        self.og_images = []
        self.noindex = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "head":
            self.in_head = True
        elif tag == "title":
            self.in_title = True
        elif tag == "link" and "canonical" in attrs.get("rel", "").lower().split():
            if not self.in_head:
                raise ValueError("canonical outside <head>")
            self.canonicals.append(attrs.get("href", ""))
        elif tag == "meta":
            name = attrs.get("name", "").lower()
            if name == "description":
                self.description = attrs.get("content", "")
            elif name in {"robots", "googlebot"}:
                self.noindex |= "noindex" in attrs.get("content", "").lower()
            prop = attrs.get("property", "").lower()
            if prop == "og:url":
                if not self.in_head:
                    raise ValueError("og:url outside <head>")
                self.og_urls.append(attrs.get("content", ""))
            elif prop == "og:image" or prop in {"og:image:url", "og:image:secure_url"}:
                self.og_images.append(attrs.get("content", ""))

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False
        elif tag == "head":
            self.in_head = False

    def handle_data(self, data):
        if self.in_title:
            self.title += data


def git_output(*args):
    try:
        result = subprocess.run(
            ["git", *args], cwd=ROOT, check=True, capture_output=True, text=True,
            encoding="utf-8", errors="replace"
        )
        return result.stdout
    except (OSError, subprocess.CalledProcessError) as exc:
        raise RuntimeError("Git history is required to produce reliable lastmod dates") from exc


def significant_content(html):
    # Ignore the migration's host substitution and addition of og:url.
    html = re.sub(r'<meta\b[^>]*\bproperty=["\']og:url["\'][^>]*>', "", html, flags=re.I)
    return html.replace(LEGACY_URL, "/").replace(SITE_URL, "/").replace('href="/#contact"', 'href="#contact"')


def last_modified(path, html):
    current = significant_content(html)
    date = datetime.datetime.now().astimezone().date().isoformat()
    history = git_output("log", "--format=%H%x09%cs", "--", path).splitlines()
    for revision in history:
        commit, committed_date = revision.split("\t")
        previous = git_output("show", f"{commit}:{path}")
        if significant_content(previous) != current:
            break
        date = committed_date
    return datetime.date.fromisoformat(date).isoformat()


def public_pages():
    pages = []
    files = [ROOT / "index.html"]
    for directory in PAGE_DIRS:
        files.extend((ROOT / directory).rglob("index.html"))
    for html_file in files:
        relative = html_file.relative_to(ROOT)
        if any(part.startswith(".") or part.lower() in EXCLUDED_DIRS for part in relative.parts[:-1]):
            continue
        suffix = "/".join(quote(part) for part in relative.parts[:-1])
        url = SITE_URL + (suffix + "/" if suffix else "")
        head = HeadParser()
        html = html_file.read_text(encoding="utf-8")
        head.feed(html)
        if head.canonicals != [url]:
            raise ValueError(f"{relative}: expected exactly one canonical {url}")
        if head.og_urls != [url]:
            raise ValueError(f"{relative}: expected exactly one og:url {url}")
        for image in head.og_images:
            image_path = urlsplit(image).path
            if not image.startswith(SITE_URL + "assets/images/") or not (ROOT / image_path[1:]).is_file():
                raise ValueError(f"{relative}: invalid Open Graph image {image}")
        if head.noindex:
            print("Excluded noindex page: " + relative.as_posix(), file=sys.stderr)
            continue
        missing = [name for name, value in (("title", head.title), ("description", head.description)) if not value.strip()]
        if missing:
            raise ValueError("Missing " + ", ".join(missing) + " in " + relative.as_posix())
        path = relative.as_posix()
        pages.append((url, last_modified(path, html)))
    pages.sort(key=lambda page: (page[0] != SITE_URL, page[0]))
    urls = [url for url, _ in pages]
    if len(urls) != len(set(urls)):
        raise ValueError("Duplicate public URL found")
    return pages


def sitemap_bytes(pages):
    ET.register_namespace("", NAMESPACE)
    root = ET.Element("{" + NAMESPACE + "}urlset")
    for url, lastmod in pages:
        item = ET.SubElement(root, "{" + NAMESPACE + "}url")
        ET.SubElement(item, "{" + NAMESPACE + "}loc").text = url
        if lastmod:
            ET.SubElement(item, "{" + NAMESPACE + "}lastmod").text = lastmod
    def indent(element, level=0):
        # Compatible with Python versions before ElementTree.indent was added.
        space = "\n" + "  " * level
        if len(element):
            element.text = space + "  "
            for child in element:
                indent(child, level + 1)
            element[-1].tail = space
        if level:
            element.tail = space

    indent(root)
    buffer = io.BytesIO()
    ET.ElementTree(root).write(buffer, encoding="utf-8", xml_declaration=True)
    return buffer.getvalue() + b"\n"


def validate(content, pages, origin, robots_path):
    root = ET.fromstring(content)
    if root.tag != "{" + NAMESPACE + "}urlset":
        raise ValueError("Invalid sitemap namespace")
    entries = []
    for item in root.findall("{" + NAMESPACE + "}url"):
        url = item.findtext("{" + NAMESPACE + "}loc")
        lastmod = item.findtext("{" + NAMESPACE + "}lastmod")
        if not url or not url.startswith(origin) or "index.html" in url or "404.html" in url:
            raise ValueError("Invalid sitemap URL: " + str(url))
        if lastmod and datetime.date.fromisoformat(lastmod).isoformat() != lastmod:
            raise ValueError("Invalid lastmod: " + str(lastmod))
        if not lastmod and url not in EXTERNAL_PAGES:
            raise ValueError("Missing lastmod: " + url)
        entries.append((url, lastmod))
    if entries != pages:
        raise ValueError("Sitemap entries do not match the published pages")
    expected_robots = f"User-agent: *\nAllow: /\n\nSitemap: {origin}sitemap.xml\n"
    if robots_path.read_text(encoding="utf-8") != expected_robots:
        raise ValueError(f"{robots_path}: expected an open crawl policy and the host's sitemap")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Validate sitemap.xml without changing it")
    args = parser.parse_args()
    for directory, origin, pages in (
        (ROOT, LEGACY_URL, [(url, None) for url in EXTERNAL_PAGES]),
        (ROOT / "cloudflare", SITE_URL, public_pages()),
    ):
        sitemap = directory / "sitemap.xml"
        content = sitemap_bytes(pages)
        validate(content, pages, origin, directory / "robots.txt")
        label = sitemap.relative_to(ROOT)
        current = sitemap.exists() and sitemap.read_text(encoding="utf-8") == content.decode()
        if not current:
            if args.check:
                raise ValueError(f"{label} is out of date; run python scripts/generate_sitemap.py")
            sitemap.write_bytes(content)
            print(f"Updated {label} ({len(pages)} URLs)")
        else:
            print(f"{label} is current ({len(pages)} URLs)")


if __name__ == "__main__":
    try:
        main()
    except (OSError, RuntimeError, ValueError, ET.ParseError) as exc:
        print("Error: " + str(exc), file=sys.stderr)
        sys.exit(1)
