#!/usr/bin/env node

import { copyFileSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { aiRedirects } from './ai-redirects.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const output = join(root, 'public');
const rootFiles = new Set([
  '404.html',
  'google476f69f4de5fff6d.html',
  'index.html',
]);
const pageDirectories = new Set(['about', 'ai', 'buy', 'contact', 'instruments']);
const assetExtensions = new Map([
  ['css', new Set(['.css'])],
  ['images', new Set(['.gif', '.ico', '.jpeg', '.jpg', '.png', '.svg', '.webp'])],
  ['js', new Set(['.js'])],
]);

function projectPath(file) {
  return relative(root, file).split(sep).join('/');
}

function copy(source, destination) {
  const stat = lstatSync(source);
  if (stat.isSymbolicLink()) throw new Error(`Refusing to publish symlink: ${projectPath(source)}`);
  if (stat.isDirectory()) {
    mkdirSync(destination, { recursive: true });
    for (const name of readdirSync(source)) copy(join(source, name), join(destination, name));
    return;
  }
  if (!stat.isFile()) throw new Error(`Refusing to publish non-file: ${projectPath(source)}`);
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(source, destination);
}

function assertPageTree(directory) {
  const visit = (current) => {
    for (const name of readdirSync(current)) {
      const file = join(current, name);
      const stat = lstatSync(file);
      if (stat.isSymbolicLink()) throw new Error(`Refusing to publish symlink: ${projectPath(file)}`);
      if (stat.isDirectory()) visit(file);
      else if (!stat.isFile() || name !== 'index.html') {
        throw new Error(`Unexpected file in page tree: ${projectPath(file)}`);
      }
    }
  };
  visit(join(root, directory));
}

function assertAssetTree(kind) {
  const allowed = assetExtensions.get(kind);
  const visit = (current) => {
    for (const name of readdirSync(current)) {
      const file = join(current, name);
      const stat = lstatSync(file);
      if (stat.isSymbolicLink()) throw new Error(`Refusing to publish symlink: ${projectPath(file)}`);
      if (stat.isDirectory()) visit(file);
      else if (!stat.isFile() || !allowed.has(extname(name).toLowerCase())) {
        throw new Error(`Unexpected file in asset tree: ${projectPath(file)}`);
      }
    }
  };
  visit(join(root, 'assets', kind));
}

rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });

for (const name of rootFiles) copy(join(root, name), join(output, name));
for (const directory of pageDirectories) {
  assertPageTree(directory);
  copy(join(root, directory), join(output, directory));
}
for (const kind of assetExtensions.keys()) {
  assertAssetTree(kind);
  copy(join(root, 'assets', kind), join(output, 'assets', kind));
}
for (const name of ['_headers', 'robots.txt', 'sitemap.xml']) {
  copy(join(root, 'cloudflare', name), join(output, name));
}
writeFileSync(join(output, '_redirects'), aiRedirects(root));

console.log('Built Cloudflare static assets in public/ from the explicit publish allowlist.');
