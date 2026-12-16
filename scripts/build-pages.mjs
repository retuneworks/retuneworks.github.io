import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const output = join(root, 'pages-public');
const list = readFileSync(new URL('pages-allowlist.txt', import.meta.url), 'utf8').trim().split(/\r?\n/);
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const secrets = [
  /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/,
  /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[A-Z0-9]{16}|sk-(?:proj-)?[A-Za-z0-9_-]{25,})\b/,
  /(?:api[_-]?key|api[_-]?token|access[_-]?token|password|secret)\s*[:=]\s*["'][^\s"']{14,}["']/i,
];
const allowedPath = /^(?:\.nojekyll|404\.html|index\.html|robots\.txt|sitemap\.xml|favicon\.ico|google[0-9a-f]+\.html|(?:about|ai|buy|contact|instruments)\/(?:[a-z0-9-]+\/)*index\.html|assets\/(?:css|images|js)\/(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.(?:css|js|gif|ico|jpe?g|png|svg|webp))$/i;
assert.equal(new Set(list).size, list.length, 'Duplicate Pages allowlist entry');
for (const file of ['.nojekyll', 'index.html', '404.html', 'robots.txt', 'sitemap.xml', 'google476f69f4de5fff6d.html']) {
  assert.ok(list.includes(file), 'Missing required Pages file: ' + file);
}

function verifyTree(directory, prefix = '') {
  assert.equal(realpathSync(directory), directory);
  return readdirSync(directory).flatMap(name => {
    const file = join(directory, name);
    const stat = lstatSync(file);
    assert.ok(!stat.isSymbolicLink() && realpathSync(file).startsWith(output + sep), 'Unsafe Pages path: ' + file);
    if (stat.isDirectory()) return verifyTree(file, prefix + name + '/');
    assert.ok(stat.isFile(), 'Unexpected Pages file type: ' + file);
    return [prefix + name];
  });
}

for (const file of list) {
  assert.match(file, allowedPath);
  if (file !== '.nojekyll') assert.doesNotMatch(file, /(?:^|\/)\.|\.\./, file);
  const source = join(root, file);
  assert.ok(realpathSync(source) === source && lstatSync(source).isFile(), file);
  if (/\.(?:css|html|js|svg|txt|xml)$/i.test(file)) {
    const content = readFileSync(source, 'utf8');
    for (const pattern of secrets) assert.doesNotMatch(content, pattern, file);
  }
}

if (!process.argv.includes('--check')) {
  let stat;
  try {
    stat = lstatSync(output);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (stat) {
    assert.ok(stat.isDirectory() && !stat.isSymbolicLink());
    verifyTree(output);
    rmSync(output, { recursive: true });
  }
  mkdirSync(output);
  for (const file of list) {
    const target = join(output, file);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(root, file), target);
  }
}

assert.deepEqual(verifyTree(output).sort(), [...list].sort(), 'Pages artifact differs from the explicit allowlist');
for (const file of list) assert.equal(digest(join(output, file)), digest(join(root, file)), file);
console.log(`GitHub Pages artifact passed: ${list.length} explicitly allowed files with matching SHA-256.`);
