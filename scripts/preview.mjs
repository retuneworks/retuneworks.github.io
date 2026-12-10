#!/usr/bin/env node

import { createReadStream, lstatSync, readdirSync, realpathSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const rootFiles = new Set(['index.html', '404.html', 'robots.txt', 'sitemap.xml', 'google476f69f4de5fff6d.html']);
const pageDirectories = new Set(['about', 'ai', 'buy', 'contact', 'instruments']);
const imageTypes = new Set(['.gif', '.ico', '.jpeg', '.jpg', '.png', '.svg', '.webp']);

const types = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.gif', 'image/gif'],
  ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'],
  ['.jpeg', 'image/jpeg'],
  ['.jpg', 'image/jpeg'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.webp', 'image/webp'],
  ['.xml', 'application/xml; charset=utf-8'],
]);

function sendFile(request, response, file, status = 200) {
  const headers = {
    'Cache-Control': 'no-store',
    'Content-Type': types.get(extname(file).toLowerCase()) || 'application/octet-stream',
  };
  response.writeHead(status, headers);
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  const stream = createReadStream(file);
  stream.on('error', () => response.destroy());
  response.on('close', () => stream.destroy());
  stream.pipe(response);
}

function isPublic(parts) {
  const [first, second] = parts;
  const name = parts.at(-1);
  if (parts.length === 1) return rootFiles.has(name);
  if (pageDirectories.has(first)) return name === 'index.html';
  if (first !== 'assets' || parts.length < 3) return false;
  const extension = extname(name);
  if (second === 'css') return extension === '.css';
  if (second === 'js') return extension === '.js';
  return second === 'images' && imageTypes.has(extension);
}

function publicFile(siteRoot, parts) {
  if (!isPublic(parts)) return null;
  let file = siteRoot;
  try {
    for (const [index, part] of parts.entries()) {
      // Match case exactly, including on Windows, and reject filesystem aliases.
      if (!readdirSync(file).includes(part)) return null;
      file = join(file, part);
      const entry = lstatSync(file);
      if (entry.isSymbolicLink()) return null;
      if (index === parts.length - 1 ? !entry.isFile() : !entry.isDirectory()) return null;
    }
    const canonical = realpathSync(file);
    return canonical === file && canonical.startsWith(siteRoot + sep) ? canonical : null;
  } catch (error) {
    if (['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'].includes(error.code)) return null;
    throw error;
  }
}

function requestPath(target) {
  // Decode before validating, without URL normalization that would erase dot segments.
  const raw = target.split('?', 1)[0];
  if (!raw.startsWith('/') || /%2f|%5c/i.test(raw)) return null;
  const path = decodeURIComponent(raw);
  if (/[\\%:\x00-\x1f\x7f]/u.test(path) || path.includes('//')) return null;
  const parts = path.slice(1).split('/');
  if (parts.at(-1) === '') parts.pop();
  if (parts.some((part) => !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(part) || part.endsWith('.'))) return null;
  return { parts, directory: path.endsWith('/') };
}

export function createPreviewServer(directory = root) {
  const siteRoot = realpathSync(directory);
  return createServer((request, response) => {
    if (!['GET', 'HEAD'].includes(request.method || '')) {
      response.writeHead(405, { Allow: 'GET, HEAD' });
      response.end('Method Not Allowed');
      return;
    }

    let path;
    try {
      path = requestPath(request.url || '/');
    } catch {
      response.writeHead(400);
      response.end('Bad Request');
      return;
    }

    if (path) {
      const { parts, directory } = path;
      const file = !directory && publicFile(siteRoot, parts);
      if (file) return sendFile(request, response, file);
      const index = publicFile(siteRoot, [...parts, 'index.html']);
      if (index) {
        if (directory) return sendFile(request, response, index);
        const queryStart = request.url.indexOf('?');
        const location = queryStart < 0
          ? request.url + '/'
          : request.url.slice(0, queryStart) + '/' + request.url.slice(queryStart);
        response.writeHead(301, { Location: location });
        return response.end();
      }
    }

    const notFound = publicFile(siteRoot, ['404.html']);
    if (notFound) return sendFile(request, response, notFound, 404);
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Not Found');
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const host = process.env.HOST || '127.0.0.1';
  const portValue = process.env.PORT || process.argv[2] || '8000';
  const port = Number(portValue);
  if (!/^\d+$/.test(portValue) || port < 1 || port > 65535) {
    console.error(`Invalid port: ${portValue}`);
    process.exit(2);
  }
  const server = createPreviewServer();
  server.listen(port, host, () => console.log(`RETUNE WORKS preview listening on ${host}:${port}`));
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => server.close(() => process.exit(0)));
  }
}
