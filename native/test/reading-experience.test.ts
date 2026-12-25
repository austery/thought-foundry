import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, readFile, cp, access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {load} from 'cheerio';
import {prepare, restore} from '../src/prepare.js';

test('reader header, outline, original controls and search exclusions render together', async () => {
  const root = await mkdtemp(join(tmpdir(), 'tf-reader-'));
  const site = join(root, 'source');
  await mkdir(join(site, 'src/content/notes'), {recursive: true});
  for (const folder of ['css','js']) await cp(resolve('../src', folder), join(site,'src',folder), {recursive: true});
  const doc = (body: string, extra = '') => `---\ntitle: Reader\nlayout: post.njk\ndate: '2026-09-26'\nsummary: Summary\ninsight: Insight\nspeaker: Source\ntags: [rare]\n${extra}---\n${body}`;
  const body = '## First\n\nBody\n\n### Child\n\nText\n\n<details><summary>Original English</summary>\n\nOriginal body\n\n</details>\n\n<details><summary>Other disclosure</summary>Other</details>';
  await writeFile(join(site,'src/content/notes/Variants.md'), doc('<details><summary>View/Hide Original English</summary>English</details>\n\n<details><summary>Original English Source</summary>Source English</details>\n\n<details><summary>Original Transcript</summary>Unknown language</details>\n\n<details><summary>View/Hide Original Chinese</summary>中文内容</details>'));
  await writeFile(join(site,'src/content/notes/Reader.md'), doc(body).replace('tags: [rare]','tags: [unique-reader-tag]'));
  await writeFile(join(site,'src/content/notes/EmptyOriginal.md'), doc('<details><summary>View/Show Original English</summary> </details>'));
  await writeFile(join(site,'src/content/notes/Short.md'), doc('## Only heading\n\nShort'));
  await writeFile(join(site,'src/content/notes/Long.md'), doc(Array.from({length:9}, (_,i)=>`## Section ${i}\n\nBody`).join('\n\n')));
  await writeFile(join(site,'src/content/notes/Excluded.md'), doc(body, 'exclude: true\n'));
  await writeFile(join(site,'src/content/notes/Bilingual.md'), doc('### 第一节\n\n**[Speaker 1]**: 中文段落。\n\n<details><summary>Original English</summary>\n\n**[Speaker 1]**: English passage.\n\n</details>\n\n### 第二节\n\n另一段中文。\n\n<details><summary>Original English</summary>\n\nAnother passage.\n\n</details>'));
  const transcriptBody = [
    '[Speaker 0]: 中文句子一。',
    '[Speaker 0]: 中文句子二。',
    '<details><summary>Original English</summary>\n[Speaker 0]:  english words\n</details>',
    'A later [Speaker 0] mention.',
    '[ref]: https://example.com/',
    '[link][ref]',
  ].join('\n\n');
  await writeFile(join(site,'src/content/notes/Transcript.md'), doc(transcriptBody));
  const stage = join(root,'stage'), output = join(root,'output');
  await prepare(site,stage);
  execFileSync('hugo',['--source',stage,'--destination',output],{stdio:'pipe'});
  await restore(stage,output);
  const page = async (name: string) => load(await readFile(join(output,`content/notes/${name}/index.html`),'utf8'));
  const reader = await page('Reader');
  assert.equal(reader('h1').text(),'Reader');
  assert.equal(reader('.article-header .metadata-block').length,1);
  assert.equal(reader('.provenance dt').filter((_,el)=>reader(el).text()==='来源').length,1);
  assert.equal(reader('.article-header .tags-section .tag-pill--no-page').text(),'unique-reader-tag');
  assert.equal(reader('.article-outline[open]').length,1);
  assert.deepEqual(reader('.article-outline a').map((_,el)=>reader(el).attr('href')).get(),['#first','#child']);
  assert.equal(reader('.article-body details[data-original="en"]').length,1);
  assert.equal(reader('.article-body details[open]').length,0);
  assert.equal(reader('footer#reader-tools #toggleAllDetailsBtn').length,1);
  assert.equal(reader('#toc-container a[href="#reader-tools"]').text(),'读者工具');
  assert.equal(reader('[data-pagefind-body]').length,1);
  assert.equal(reader('[data-pagefind-meta="speaker"]').text(),'Source');
  assert.equal(reader('#copy-md-button, a[download], #reader-status, #copy-fallback').length,0);
  await assert.rejects(access(join(output,'reader')),{code:'ENOENT'});
  const bilingual=await page('Bilingual');
  assert.deepEqual(bilingual('.reading-mode[hidden][data-pagefind-ignore] button').map((_,el)=>bilingual(el).attr('value')).get(),['folded','zh','both','en']);
  assert.deepEqual(bilingual('#toc-container #reading-mode-select option').map((_,el)=>bilingual(el).attr('value')).get(),['folded','zh','both','en']);
  assert.equal(bilingual('script[src="/js/reading-mode.js"]').length,1);
  assert.equal(bilingual('[data-pagefind-body] .article-body > [data-translation="zh"]').length,2);
  assert.equal(bilingual('.article-body > details[data-reading="paired"][lang="en"]').length,2);
  assert.equal(bilingual('#reader-tools, a[href="#reader-tools"]').length,0);
  assert.equal(reader('.reading-mode, #reading-mode-select, script[src="/js/reading-mode.js"]').length,0);
  const empty=await page('EmptyOriginal');
  assert.equal(empty('.article-body details, #reader-tools, #toggleAllDetailsBtn, a[href="#reader-tools"]').length,0);
  const variants=await page('Variants');
  assert.equal(variants('[data-original="en"]').length,2);
  assert.equal(variants('[data-original="und"]').length,1);
  assert.equal(variants('.original-chinese').text(),'中文内容');
  assert.equal(variants('summary').filter((_,el)=>variants(el).text().includes('Chinese')).length,0);
  assert.equal(reader('.article-outline ol ol a').text(),'Child');
  const short=await page('Short');
  assert.equal(short('#toc-container, .article-outline, #toggleAllDetailsBtn').length,0);
  const long=await page('Long');
  assert.equal(long('.article-outline').length,1);
  assert.equal(long('.article-outline[open]').length,0);
  assert.equal(long('#toc-container').length,1);
  assert.equal(long('#reader-tools').length,0);
  assert.equal(long('a[href="#reader-tools"]').length,0);
  const excluded=await page('Excluded');
  assert.equal(excluded('[data-pagefind-body], [data-pagefind-filter]').length,0);
  assert.equal(excluded('#content-body[data-pagefind-ignore]').length,1);
  const transcript = await page('Transcript');
  const transcriptParagraphs = transcript('[data-pagefind-body] .article-body > p').map((_, el) => transcript(el).text()).get();
  assert.deepEqual(transcriptParagraphs, [
    '[Speaker 0]: 中文句子一。',
    '[Speaker 0]: 中文句子二。',
    'A later [Speaker 0] mention.',
    'link',
  ]);
  assert.match(transcript('.article-body details').text(), /\[Speaker 0\]:  english words/);
  assert.equal(transcript('.article-body a[href^="%E"]').length, 0);
  assert.equal(transcript('.article-body a[href="https://example.com/"]').text(), 'link');
});
