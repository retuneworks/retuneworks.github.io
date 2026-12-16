#!/usr/bin/env node

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const siteOrigin = 'https://retuneworks.github.io';
const canonicalOrigin = 'https://retuneworks.retuneworks.workers.dev';
const excluded = new Set(['.git', '.github', '.codex', 'node_modules', 'public', 'pages-public', 'scripts']);
const externalSameOriginPrefixes = ['/boss-serial-decoder/'];
const errors = [];
const warnings = [];

function filesUnder(directory) {
  const result = [];
  for (const entry of readdirSync(directory)) {
    if (excluded.has(entry)) continue;
    const full = join(directory, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) result.push(...filesUnder(full));
    else result.push(full);
  }
  return result;
}

const allFiles = filesUnder(root);
const htmlFiles = allFiles.filter((file) => extname(file).toLowerCase() === '.html');
const pageFiles = htmlFiles.filter((file) => !/^google[^/\\]+\.html$/i.test(projectPath(file)));

function projectPath(file) {
  return relative(root, file).split(sep).join('/');
}

function attr(tag, name) {
  const match = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return match ? (match[1] ?? match[2] ?? match[3] ?? '') : null;
}

function localTarget(source, raw) {
  const value = raw.trim();
  if (!value || value.startsWith('#') || /^(?:mailto:|tel:|javascript:|data:)/i.test(value)) return null;
  let url;
  try {
    url = new URL(value, `${siteOrigin}/${projectPath(source)}`);
  } catch {
    return { error: `invalid URL '${value}'` };
  }
  if (![siteOrigin, canonicalOrigin].includes(url.origin)) return null;
  if (url.origin === siteOrigin && externalSameOriginPrefixes.some((prefix) => url.pathname.startsWith(prefix))) return null;
  const decoded = decodeURIComponent(url.pathname).replace(/^\//, '');
  let target = resolve(root, decoded);
  if (target !== root && !target.startsWith(root + sep)) return { error: `path escapes repository: '${value}'` };
  if (existsSync(target) && statSync(target).isDirectory()) target = join(target, 'index.html');
  return { target, anchor: url.hash ? decodeURIComponent(url.hash.slice(1)) : '', raw: value };
}

const idsByFile = new Map();
for (const file of pageFiles) {
  const content = readFileSync(file, 'utf8');
  const label = projectPath(file);
  if (!/^\s*<!doctype html>/i.test(content)) errors.push(`${label}: missing HTML5 doctype`);
  if (!/<html\b[^>]*\blang=(?:"[^"]+"|'[^']+'|[^\s>]+)/i.test(content)) errors.push(`${label}: missing html lang`);
  if (!/<meta\b[^>]*\bname=["']viewport["'][^>]*>/i.test(content)) errors.push(`${label}: missing mobile viewport meta`);
  if (!/<title>\s*[^<]+\s*<\/title>/i.test(content)) errors.push(`${label}: missing title`);
  if (label !== '404.html' && !/<meta\b[^>]*\bname=["']description["'][^>]*\bcontent=["'][^"']+["'][^>]*>/i.test(content) &&
      !/<meta\b[^>]*\bcontent=["'][^"']+["'][^>]*\bname=["']description["'][^>]*>/i.test(content)) errors.push(`${label}: missing meta description`);
  if (file.endsWith(`${sep}index.html`) && !/<link\b[^>]*\brel=["'][^"']*canonical[^"']*["'][^>]*>/i.test(content)) errors.push(`${label}: missing canonical link`);

  const ids = new Set();
  for (const tag of content.matchAll(/<[^!][^>]*>/g)) {
    const id = attr(tag[0], 'id');
    if (id !== null) {
      if (ids.has(id)) errors.push(`${label}: duplicate id '${id}'`);
      ids.add(id);
    }
    if (/^<img\b/i.test(tag[0]) && attr(tag[0], 'alt') === null) errors.push(`${label}: image missing alt attribute`);
  }
  idsByFile.set(file, ids);
}

for (const file of pageFiles) {
  const content = readFileSync(file, 'utf8');
  const label = projectPath(file);
  for (const tag of content.matchAll(/<(?:a|img|script|link|source)\b[^>]*>/gi)) {
    for (const name of ['href', 'src']) {
      const value = attr(tag[0], name);
      if (value === null) continue;
      const resolved = localTarget(file, value);
      if (!resolved) continue;
      if (resolved.error) errors.push(`${label}: ${resolved.error}`);
      else if (!existsSync(resolved.target)) errors.push(`${label}: missing target '${resolved.raw}'`);
      else if (resolved.anchor && extname(resolved.target).toLowerCase() === '.html') {
        const ids = idsByFile.get(resolved.target);
        if (ids && !ids.has(resolved.anchor)) errors.push(`${label}: missing anchor '${resolved.raw}'`);
      }
    }
    const srcset = attr(tag[0], 'srcset');
    if (srcset) {
      for (const candidate of srcset.split(',').map((part) => part.trim().split(/\s+/)[0])) {
        const resolved = localTarget(file, candidate);
        if (resolved?.error) errors.push(`${label}: ${resolved.error}`);
        else if (resolved && !existsSync(resolved.target)) errors.push(`${label}: missing srcset target '${candidate}'`);
      }
    }
  }
}

for (const file of allFiles.filter((item) => extname(item).toLowerCase() === '.css')) {
  const content = readFileSync(file, 'utf8');
  for (const match of content.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) {
    const resolved = localTarget(file, match[1]);
    if (resolved?.error) errors.push(`${projectPath(file)}: ${resolved.error}`);
    else if (resolved && !existsSync(resolved.target)) errors.push(`${projectPath(file)}: missing CSS asset '${match[1]}'`);
  }
}

const mainCss = readFileSync(join(root, 'assets', 'css', 'style.css'), 'utf8');
if (!/@media\s*\([^)]*max-width\s*:/i.test(mainCss)) {
  errors.push('assets/css/style.css: missing responsive max-width media query');
}

for (const file of allFiles.filter((item) => ['.js', '.mjs'].includes(extname(item).toLowerCase()))) {
  const check = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (check.status !== 0) errors.push(`${projectPath(file)}: JavaScript syntax error\n${check.stderr.trim()}`);
}

const sitemap = readFileSync(join(root, 'cloudflare', 'sitemap.xml'), 'utf8');
const sitemapUrls = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]));
for (const file of pageFiles.filter((item) => item.endsWith(`${sep}index.html`))) {
  const content = readFileSync(file, 'utf8');
  if ([...content.matchAll(/<meta\b[^>]*>/gi)].some(([tag]) =>
    ['robots', 'googlebot'].includes(attr(tag, 'name')?.toLowerCase()) &&
    /\bnoindex\b/i.test(attr(tag, 'content') ?? ''))) continue;
  const rel = projectPath(dirname(file));
  if (rel === 'ai' || rel.startsWith('ai/')) continue;
  const url = `${canonicalOrigin}/${rel ? `${rel}/` : ''}`;
  if (!sitemapUrls.has(url)) errors.push(`sitemap.xml: missing ${url}`);
}

const pythonCandidates = process.platform === 'win32'
  ? [['py', ['-3']], ['python', []], ['python3', []]]
  : [['python3', []], ['python', []]];
let pythonChecked = false;
for (const [command, prefix] of pythonCandidates) {
  const version = spawnSync(command, [...prefix, '--version'], { encoding: 'utf8' });
  if (version.status !== 0) continue;
  pythonChecked = true;
  const result = spawnSync(command, [...prefix, 'scripts/generate_sitemap.py', '--check'], { cwd: root, encoding: 'utf8' });
  if (result.status !== 0) errors.push(`sitemap generator check failed\n${(result.stderr || result.stdout).trim()}`);
  else console.log(result.stdout.trim());
  break;
}
if (!pythonChecked) {
  const message = 'Python 3 is unavailable; generator-level sitemap check was skipped';
  if (process.argv.includes('--require-python')) errors.push(message);
  else warnings.push(message);
}

for (const warning of warnings) console.warn(`WARNING: ${warning}`);
if (errors.length) {
  for (const error of errors) console.error(`ERROR: ${error}`);
  console.error(`Validation failed with ${errors.length} error(s).`);
  process.exit(1);
}
console.log(`Validated ${pageFiles.length} HTML pages and ${allFiles.length} public files.`);
