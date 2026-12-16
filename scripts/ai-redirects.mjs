import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export function aiRedirects(root) {
  const journal = join(root, 'ai', 'journal');
  const articles = readdirSync(journal, { withFileTypes: true })
    .filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
  assert.equal(articles.length, 43);
  const paths = ['/ai/', '/ai/journal/', ...articles.map(slug => {
    assert.match(slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    return '/ai/journal/' + slug + '/';
  })];
  return paths.flatMap(path => {
    const destination = 'https://www.retunemanager.workers.dev' + path.slice(3);
    const html = readFileSync(join(root, path.slice(1), 'index.html'), 'utf8');
    const canonicals = [...html.matchAll(/<link rel="canonical" href="([^"]+)">/g)].map(match => match[1]);
    assert.deepEqual(canonicals, [destination], path);
    assert.ok(html.includes('<a href="' + destination + '">RETUNE MANAGERの対応ページ</a>'), path);
    return [path, path.slice(0, -1), path + 'index.html'].map(source => source + ' ' + destination + ' 301\n');
  }).join('');
}
