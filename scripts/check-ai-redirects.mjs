import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const endpoint = 'http://127.0.0.1:8792';
const get = path => fetch(endpoint + path, { redirect: 'manual', signal: AbortSignal.timeout(5000) });
const rules = readFileSync(new URL('../public/_redirects', import.meta.url), 'utf8').trim().split('\n');
assert.equal(rules.length, 135);
const query = '?utm_source=legacy&item=a%2Fb';
for (let offset = 0; offset < rules.length; offset += 12) {
  await Promise.all(rules.slice(offset, offset + 12).map(async rule => {
    const [source, destination, code] = rule.split(' ');
    for (const suffix of ['', query]) {
      const response = await get(source + suffix);
      assert.equal(response.status, Number(code), source);
      assert.equal(response.headers.get('location'), destination + suffix, source);
      await response.arrayBuffer();
    }
  }));
}
for (const path of ['/', '/instruments/', '/instruments/journal/', '/buy/', '/contact/']) {
  assert.equal((await get(path)).status, 200, path);
}
for (const path of ['/_redirects', '/docs/seo-url-map.md', '/ai/journal/not-a-page/']) {
  assert.equal((await get(path)).status, 404, path);
}
console.log('Verified 135 exact 301 routes with and without queries, five instrument routes, and three 404 routes.');
