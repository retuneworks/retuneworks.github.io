# RETUNE WORKS website agent rules

## Scope and architecture

- This repository serves the canonical site at <https://retuneworks.retuneworks.workers.dev/> and retains the legacy pages at <https://retuneworks.github.io/>.
- Preserve the current HTML, CSS, and Vanilla JavaScript architecture. Do not add a framework, package manager, build step, CMS, paid service, or third-party runtime unless the owner explicitly approves it.
- Preserve the visual design, published content, URL structure, canonical URLs, and GitHub Pages deployment behavior unless the task explicitly requests a change.
- Treat `main` as production. Never commit or push directly to `main`.

## Safe Git workflow

1. Before editing, inspect `git status --short --branch`, the current branch, and the remote `main` revision.
2. Preserve all pre-existing local changes. If they overlap the requested work, stop and explain the conflict.
3. Work on a `codex/` branch created from the latest confirmed `main`.
4. Run the checks below before committing or opening/updating a pull request.
5. Push only the development branch and use a draft pull request by default.
6. Never merge a pull request or change GitHub Pages settings without the owner's explicit approval.
7. Never commit credentials, tokens, private keys, `.env` files, or customer/private data.

## Content and file rules

- Published pages use directory URLs with an `index.html` file, for example `ai/journal/example/index.html` -> `/ai/journal/example/`.
- Use root-relative internal links and asset paths where practical.
- Every published page must retain a unique title, meta description, canonical URL, language, and mobile viewport metadata.
- Images must have meaningful `alt` text (or an explicitly empty `alt` for decorative images), sensible dimensions, and optimized file sizes.
- Use the matching Cloudflare URL for instrument canonical and Open Graph URLs on both hosts. The 45 legacy AI pages use the matching RETUNE MANAGER URL as canonical and retain their migration notice. Their exact Cloudflare redirects are generated from those pages. Preserve links to the separate BOSS decoder at `https://retuneworks.github.io/boss-serial-decoder/`.
- When adding, updating, moving, or removing a published page, run `python scripts/generate_sitemap.py` and review both `sitemap.xml` files. The root sitemap lists only the decoder; `cloudflare/sitemap.xml` lists the official site.
- Keep `.nojekyll`, `robots.txt`, and existing verification files intact.
- Review every GitHub Pages file addition in `scripts/pages-allowlist.txt`. Keep repository documentation and tooling outside the Pages artifact.

## Required checks

From the repository root:

```sh
node scripts/validate-site.mjs --require-python
node scripts/check-preview.mjs
node scripts/build-cloudflare.mjs
node scripts/check-cloudflare-build.mjs
node scripts/check-preview.mjs --cloudflare-output
node scripts/build-pages.mjs
node scripts/check-preview.mjs --pages-output
```

For a manual preview:

```sh
node scripts/preview.mjs
```

The local default is `http://localhost:8000/` on the loopback interface. For an authenticated Codex Cloud HTTP Preview, configure port 3000 and run `HOST=0.0.0.0 PORT=3000 node scripts/preview.mjs`. Keep the preview allowlist limited to published pages and assets.

## Review expectations

- Check the changed pages at desktop and mobile widths.
- Verify navigation, internal links, images, JavaScript behavior, the 404 page, `robots.txt`, and `sitemap.xml`.
- Clearly separate Windows-local results from Codex Cloud results in the handoff.
- Report the tested commit SHA and any check that could not be run.
