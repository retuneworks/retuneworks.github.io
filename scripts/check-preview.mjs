#!/usr/bin/env node

import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { createPreviewServer } from './preview.mjs';

async function withPreview(directory, check) {
  const server = createPreviewServer(directory);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    await check(server.address().port);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

// Pass the request target directly so the client preserves dot segments.
function get(port, path, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port, path, method }, (res) => {
      res.setEncoding('utf8');
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('error', reject);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.setTimeout(3000, () => req.destroy(new Error(`Request timed out: ${path}`)));
    req.end();
  });
}

const routes = [
  '/', '/about/', '/ai/', '/ai/journal/', '/buy/', '/instruments/', '/contact/',
  '/assets/css/style.css', '/assets/js/main.js', '/assets/images/ai-hero.png',
  '/sitemap.xml', '/robots.txt', '/google476f69f4de5fff6d.html',
];
const blocked = [
  '/.git/HEAD', '/.github/workflows/validate.yml', '/.codex/config.toml', '/.env',
  '/README.md', '/AGENTS.md', '/docs/development-and-operations.md', '/scripts/preview.mjs',
  '/ai/.env', '/ai/draft.md', '/assets/css/config.json', '/assets/images/.cache/photo.png',
  '/assets/%2e%2e/index.html', '/ai/../index.html', '/ai/./index.html',
  '/ai%2findex.html', '/ai%5cindex.html', '/ai/%252e%252e/index.html',
  '/assets/css/style.css%3A%3A%24DATA', '/ai/index.html%20', '/AI/index.html',
  '//ai/index.html', '/cloudflare/sitemap.xml', '/cloudflare/robots.txt', '/_headers', '/_redirects',
];

const useCloudflareOutput = process.argv.includes('--cloudflare-output');
const usePagesOutput = process.argv.includes('--pages-output');
const directory = useCloudflareOutput ? new URL('../public/', import.meta.url)
  : usePagesOutput ? new URL('../pages-public/', import.meta.url) : undefined;
const canonicalOrigin = 'https://retuneworks.retuneworks.workers.dev';
const sitemapOrigin = useCloudflareOutput ? canonicalOrigin : 'https://retuneworks.github.io';

await withPreview(directory, async (port) => {
  if (usePagesOutput) {
    const allowlist = readFileSync(new URL('pages-allowlist.txt', import.meta.url), 'utf8').trim().split(/\r?\n/);
    const pages = allowlist.filter(file => file.endsWith('index.html'));
    assert.equal(pages.length, 51);
    assert.equal(pages.filter(file => file.startsWith('ai/')).length, 45);
    for (const file of pages) {
      const route = '/' + file.slice(0, -'index.html'.length);
      assert.equal((await get(port, route)).status, 200, route);
    }
  }
  for (const route of routes) {
    const result = await get(port, route);
    assert.equal(result.status, 200, route);
    assert.ok(result.body.length, route);
  }
  const redirect = await get(port, '/about?preview=1');
  assert.equal(redirect.status, 301);
  assert.equal(redirect.headers.location, '/about/?preview=1');
  const missing = await get(port, '/definitely-not-a-page/');
  assert.equal(missing.status, 404);
  assert.equal(missing.body, (await get(port, '/404.html')).body);
  for (const path of ['/', '/instruments/']) {
    const page = await get(port, path);
    assert.ok(page.body.includes(`rel="canonical" href="${canonicalOrigin}${path}"`), path);
  }
  if (!useCloudflareOutput) {
    const legacy = await get(port, '/ai/');
    assert.ok(legacy.body.includes('rel="canonical" href="https://www.retunemanager.workers.dev/"'));
  }
  const robots = await get(port, '/robots.txt');
  assert.equal(robots.body.replace(/\r\n/g, '\n'),
    `User-agent: *\nAllow: /\n\nSitemap: ${sitemapOrigin}/sitemap.xml\n`);
  const sitemap = await get(port, '/sitemap.xml');
  assert.equal(sitemap.body.includes(`<loc>${canonicalOrigin}/</loc>`), useCloudflareOutput);
  assert.equal(sitemap.body.includes('/boss-serial-decoder/en/about.html</loc>'), !useCloudflareOutput);
  const instruments = await get(port, '/instruments/');
  assert.ok(instruments.body.includes('href="https://retuneworks.github.io/boss-serial-decoder/en/"'));

  for (const path of blocked) {
    assert.equal((await get(port, path)).status, 404, path);
    const head = await get(port, path, 'HEAD');
    assert.equal(head.status, 404, path);
    assert.equal(head.body, '', path);
  }
  assert.equal((await get(port, '/%ZZ')).status, 400);
});

const tempRoot = realpathSync(tmpdir());
const fixture = mkdtempSync(join(tempRoot, 'retune-preview-test-'));
try {
  const site = join(fixture, 'site');
  const outside = join(fixture, 'outside');
  const secret = 'outside-fixture-content';
  mkdirSync(join(site, 'assets', 'images'), { recursive: true });
  mkdirSync(outside);
  writeFileSync(join(site, 'index.html'), 'Preview fixture');
  writeFileSync(join(site, '404.html'), 'Fixture 404');
  writeFileSync(join(site, '.env'), secret);
  writeFileSync(join(outside, 'index.html'), secret);
  symlinkSync(outside, join(site, 'about'), process.platform === 'win32' ? 'junction' : 'dir');
  const linkedImage = join(site, 'assets', 'images', 'linked.png');
  let fileLinkCreated = false;
  try {
    symlinkSync(join(outside, 'index.html'), linkedImage, 'file');
    fileLinkCreated = true;
  } catch (error) {
    if (process.platform !== 'win32' || !['EPERM', 'EACCES'].includes(error.code)) throw error;
    console.warn('Windows file symlink creation unavailable. The directory junction test still runs.');
  }
  await withPreview(site, async (port) => {
    assert.equal((await get(port, '/')).status, 200);
    const paths = ['/.env', '/about', '/about/', '/about/index.html'];
    if (fileLinkCreated) paths.push('/assets/images/linked.png');
    for (const path of paths) {
      const result = await get(port, path);
      assert.equal(result.status, 404, path);
      assert.ok(!result.body.includes(secret), path);
    }
  });
} finally {
  const resolved = realpathSync(fixture);
  assert.equal(resolved, fixture);
  assert.equal(dirname(resolved), tempRoot);
  assert.ok(basename(resolved).startsWith('retune-preview-test-'));
  rmSync(resolved, { recursive: true });
}

console.log(`HTTP preview passed (${routes.length} public routes, 404, and access restrictions).`);
