#!/usr/bin/env node

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { aiRedirects } from './ai-redirects.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const output = join(root, 'public');
const config = JSON.parse(readFileSync(join(root, 'wrangler.jsonc'), 'utf8'));
const cloudflareFiles = new Set(['robots.txt', 'sitemap.xml']);
const forbiddenNames = new Set([
  '.env', '.git', '.github', '.gitignore', '.nojekyll',
  'AGENTS.md', 'README.md', 'cloudflare', 'docs', 'scripts', 'wrangler.jsonc',
]);

function walk(directory) {
  const result = [];
  for (const name of readdirSync(directory)) {
    const file = join(directory, name);
    const stat = lstatSync(file);
    assert.ok(!stat.isSymbolicLink(), `Output contains a symlink: ${file}`);
    if (stat.isDirectory()) result.push(...walk(file));
    else result.push(file);
  }
  return result;
}

function outputPath(file) {
  return relative(output, file).split(sep).join('/');
}

function digest(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

assert.equal(config.name, 'retuneworks');
// Keep the switch explicit in both the launch and emergency shutdown states.
assert.equal(typeof config.workers_dev, 'boolean', 'workers_dev must be explicitly true or false');
assert.equal(config.preview_urls, false, 'Version and Preview URLs must stay disabled');
for (const key of ['main', 'route', 'routes', 'env']) {
  assert.ok(!Object.hasOwn(config, key), `Unexpected Wrangler configuration: ${key}`);
}
assert.deepEqual(config.assets, {
  directory: './public',
  html_handling: 'auto-trailing-slash',
  not_found_handling: '404-page',
  run_worker_first: false,
});

assert.ok(existsSync(output), 'Run node scripts/build-cloudflare.mjs first');
const files = walk(output);
assert.ok(files.length > 0, 'public/ is empty');

for (const name of forbiddenNames) assert.ok(!existsSync(join(output, name)), `Forbidden output entry: ${name}`);
for (const file of files) {
  const path = outputPath(file);
  if (path === '_headers' || path === '_redirects') continue;
  const source = cloudflareFiles.has(path) ? join(root, 'cloudflare', path) : join(root, path);
  assert.ok(existsSync(source), `Output has no source counterpart: ${path}`);
  assert.ok(statSync(source).isFile(), `Output counterpart is not a file: ${path}`);
  assert.equal(digest(file), digest(source), `Output differs from source: ${path}`);
}

const required = [
  'index.html', '404.html', 'robots.txt', 'sitemap.xml', 'google476f69f4de5fff6d.html',
  'about/index.html', 'ai/index.html', 'ai/journal/index.html', 'buy/index.html',
  'contact/index.html', 'instruments/index.html', 'instruments/journal/index.html',
  'assets/css/style.css', 'assets/js/main.js', '_headers',
];
for (const path of required) assert.ok(existsSync(join(output, path)), `Missing required output: ${path}`);

const headers = readFileSync(join(output, '_headers'), 'utf8');
const redirects = readFileSync(join(output, '_redirects'), 'utf8');
assert.equal(redirects, aiRedirects(root));
assert.equal(redirects.trimEnd().split('\n').length, 135);
assert.equal(digest(join(output, '_headers')), digest(join(root, 'cloudflare', '_headers')),
  'Output _headers differs from its reviewed source');
for (const header of [
  'Content-Security-Policy:', 'Permissions-Policy:', 'Referrer-Policy:',
  'X-Content-Type-Options:', 'X-Frame-Options:',
]) assert.ok(headers.includes(header), `Missing security header: ${header}`);
for (const line of headers.split(/\r?\n/)) {
  assert.ok(line.length <= 2_000, `A _headers line exceeds Cloudflare's 2,000 character limit`);
}

const largest = files.reduce((current, file) => Math.max(current, statSync(file).size), 0);
assert.ok(files.length <= 20_000, `Static asset count exceeds Workers Free limit: ${files.length}`);
assert.ok(largest <= 25 * 1024 * 1024, `Static asset exceeds 25 MiB limit: ${largest} bytes`);

const htmlCount = files.filter((file) => extname(file).toLowerCase() === '.html').length;
console.log(`Cloudflare output passed: ${files.length} files, ${htmlCount} HTML pages, largest file ${largest} bytes.`);
