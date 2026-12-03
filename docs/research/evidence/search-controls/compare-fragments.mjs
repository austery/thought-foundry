import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

function readFragments(index) {
  const directory = join(index, 'fragment');
  const fragments = new Map();
  for (const filename of readdirSync(directory)) {
    if (!filename.endsWith('.pf_fragment')) continue;
    // Pagefind 1.5.2 prefixes the fragment JSON with a 12-byte header.
    const payload = gunzipSync(readFileSync(join(directory, filename))).subarray(12);
    const fragment = JSON.parse(payload.toString('utf8'));
    assert.equal(typeof fragment.url, 'string', filename);
    assert.equal(typeof fragment.content, 'string', filename);
    assert.ok(!fragments.has(fragment.url), `Duplicate URL: ${fragment.url}`);
    fragments.set(fragment.url, fragment);
  }
  assert.ok(fragments.size, `No Pagefind fragments found in ${directory}`);
  return fragments;
}

const [baselineIndex, candidateIndex] = process.argv.slice(2);
assert.ok(baselineIndex && candidateIndex, 'Expected baseline and candidate Pagefind index directories.');
const baseline = readFragments(baselineIndex);
const candidate = readFragments(candidateIndex);
assert.equal(candidate.size, baseline.size, 'Indexed URL counts differ.');
for (const [url, before] of baseline) {
  const after = candidate.get(url);
  assert.ok(after, `Missing URL: ${url}`);
  assert.equal(after.content, before.content, `Indexed text differs: ${url}`);
  assert.deepEqual(after.meta, before.meta, `Result metadata differs: ${url}`);
  assert.deepEqual(after.anchors, before.anchors, `Anchors differ: ${url}`);
}

console.log(JSON.stringify({
  pages: baseline.size,
  exactIndexedText: true,
  metadata: true,
  anchors: true,
  uniqueURLs: true,
}, null, 2));
