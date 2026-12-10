#!/usr/bin/env node

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const port = process.env.PREVIEW_TEST_PORT || '4173';
const base = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, ['scripts/preview.mjs'], {
  cwd: root,
  env: { ...process.env, HOST: '127.0.0.1', PORT: port },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let output = '';
child.stdout.on('data', (chunk) => { output += chunk; });
child.stderr.on('data', (chunk) => { output += chunk; });

const routes = ['/', '/about/', '/ai/', '/ai/journal/', '/buy/', '/instruments/', '/contact/', '/assets/css/style.css', '/assets/js/main.js', '/sitemap.xml', '/robots.txt'];

async function waitForServer() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(`${base}/`, { signal: AbortSignal.timeout(1000) });
      if (response.ok) return;
    } catch { /* retry while the process starts */ }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 100));
  }
  throw new Error(`Preview did not start on ${base}\n${output}`);
}

try {
  await waitForServer();
  for (const route of routes) {
    const response = await fetch(`${base}${route}`, { redirect: 'manual' });
    if (response.status !== 200) throw new Error(`${route} returned HTTP ${response.status}`);
    const body = await response.text();
    if (!body.trim()) throw new Error(`${route} returned an empty response`);
  }
  const missing = await fetch(`${base}/definitely-not-a-page/`);
  if (missing.status !== 404) throw new Error(`missing page returned HTTP ${missing.status}, expected 404`);
  console.log(`HTTP preview smoke test passed (${routes.length} routes plus 404).`);
} finally {
  child.kill('SIGTERM');
}
