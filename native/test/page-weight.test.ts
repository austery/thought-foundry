import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { bundleCss } from '../src/prepare.js';

test('site stylesheet is bundled into one file in source order', async () => {
  const bundled = await bundleCss(resolve('../src/css/main.css'));
  assert.doesNotMatch(bundled, /@import\b/);
  const main = await readFile(resolve('../src/css/main.css'),'utf8');
  const parts = [...main.matchAll(/@import url\("\.\/([^"]+)"\);/g)].map(m => m[1]!);
  assert.ok(parts.length > 1);
  let position = -1;
  for (const part of parts) {
    const body = (await readFile(resolve('../src/css',part),'utf8')).trim();
    const next = bundled.indexOf(body);
    assert.ok(next > position, `${part} is inlined after its predecessor`);
    position = next;
  }
});

test('stylesheet bundling resolves nested imports and rejects remote or circular imports', async () => {
  const root = await mkdtemp(join(tmpdir(),'tf-css-'));
  await mkdir(join(root,'a'));
  await writeFile(join(root,'main.css'),'@import url("./a/one.css");\nbody{color:red}\n');
  await writeFile(join(root,'a/one.css'),"@import url('../two.css');\n.one{}");
  await writeFile(join(root,'two.css'),'.two{}');
  assert.equal(await bundleCss(join(root,'main.css')),'.two{}\n.one{}\nbody{color:red}\n');
  await writeFile(join(root,'remote.css'),'@import url("https://example.com/x.css");');
  await assert.rejects(bundleCss(join(root,'remote.css')),/Unsupported stylesheet import/);
  await writeFile(join(root,'loop.css'),'@import url("./loop.css");');
  await assert.rejects(bundleCss(join(root,'loop.css')),/Circular/);
});
