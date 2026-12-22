import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { load } from 'cheerio';
import { prepare, restore } from '../src/prepare.js';

test('X originals render in the site shell with exact text, anchors, search metadata and exclusions',async t=>{
 const root=await mkdtemp(join(tmpdir(),'tf-x-render-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const site=join(root,'source');
 const content=join(site,'src/content/clippings/x/daily/99');await mkdir(content,{recursive:true});
 for(const folder of ['css','js'])await cp(resolve('../src',folder),join(site,'src',folder),{recursive:true});
 const body='literal <script>alert(1)</script> & {{ source }} {% invalid {{\n第二行';
 const doc=`---\nx_source: x\nx_kind: DAILY_COLLECTION\nx_author_id: '99'\nx_collection_date: '2026-09-13'\nx_export_policy: daily-literal-v1\n---\n<section id="x-post-123">\n## Fixture · 2026-09-13\nAuthor ID: 99; handle: fixture\nSource: <https://x.com/fixture/status/123>\nOriginal publication time: 2026-09-13T07:00:00.000Z\nSaved time: 2026-09-13T08:00:00.000Z\nText status: UNVERIFIED\nMedia status: NOT_ARCHIVED\nContext status: PARTIAL\n<pre>literal &lt;script&gt;alert(1)&lt;/script&gt; &amp; &#123;&#123; source &#125;&#125; {% invalid {{\n第二行</pre>\n<pre>Missing image</pre>\n</section>`;
 await writeFile(join(content,'2026-09-13.md'),doc);
 await writeFile(join(content,'excluded.md'),doc.replace('x_source: x','exclude: true\nx_source: x'));
 await writeFile(join(content,'unknown.md'),doc.replace('x_kind: DAILY_COLLECTION','x_kind: ARTICLE\nx_material_id: x:post:123\nx_source_url: https://x.com/fixture/status/123').replace('daily-literal-v1','original-literal-v1'));
 const stage=join(root,'stage'),output=join(root,'output');await prepare(site,stage);
 execFileSync('hugo',['--source',stage,'--destination',output],{stdio:'pipe'});await restore(stage,output);
 const html=load(await readFile(join(output,'content/clippings/x/daily/99/2026-09-13/index.html'),'utf8'));
 assert.equal(html('.site-header').length,1);assert.equal(html('[data-pagefind-body]').length,1);
 assert.equal(html('.x-original-text').text(),body);assert.equal(html('.x-entry script').length,0);
 assert.equal(html('#x-post-123').length,1);assert.match(html('h1').text(),/Fixture.*1 条帖子/);
 assert.equal(html('#x-post-heading-123').length,1);
 assert.equal(html('.x-entry h2').length,0);
 assert.equal(html('.x-entry .x-status').length,0);
 assert.equal(html('.x-reading > .x-status').length,1);
 assert.equal(html('[data-pagefind-filter="x_author"]').text(),'99');
 const feed=load(await readFile(join(output,'x/index.html'),'utf8'));
 assert.equal(feed('[data-pagefind-body]').length,0);
 assert.equal(feed('.x-entry').length,1);
 assert.equal(feed('h1').text(),'2026-09-13');
 assert.equal(feed('.x-expand').length,0);
 assert.equal(feed('#x-source-filter option[value="99"]').length,1);
 assert.equal(feed('.x-original-text').text(),body);
 assert.equal(feed('.x-entry script').length,0);
 assert.equal(feed('a[href="/content/clippings/x/daily/99/unknown/#x-post-123"]').length,1);
 assert.equal(feed('body[data-pagefind-ignore]').length,1);
 assert.equal(feed('#shell').attr('data-date'),'2026-09-13');
 assert.equal(feed('#x-card-123[data-reply=false] [data-save][hidden]').length,1);
 assert.equal(feed('#timeline article[hidden]').length,0);
 assert.equal(feed('script[type="module"][src="/js/x-day.js"]').length,1);
 const authors=JSON.parse(await readFile(join(output,'x-authors.json'),'utf8')) as {id:string;count:number}[];
 assert.deepEqual(authors.map(a=>[a.id,a.count]),[['99',1]]);
 assert.match(html('.x-status').text(),/尚未人工核对/);
 const home=load(await readFile(join(output,'index.html'),'utf8'));
 assert.match(home('.home-layout').text(),/暂无内容/);
 assert.equal(home('.home-layout li').length,0);
 assert.equal(feed('.site-header').html(),home('.site-header').html());
 assert.equal(feed('link[href="/css/main.css"]').length,1);
 assert.equal(feed('link[href="/css/x-day.css"]').length,1);
 assert.equal(feed('#shell nav[aria-label="阅读类型"] button').length,5);
 assert.equal(home('.main-nav a[href="/x/"]').length,1);
 assert.doesNotMatch(home.html(),/1970-01-01/);
 const reply=(id:string)=>doc.replace('x-post-123',`x-post-${id}`).replace('status/123',`status/${id}`).replace('</section>','<a href="https://x.com/i/status/123">REPLY_TO: x:post:123</a>\n</section>');
 await writeFile(join(content,'reply.md'),reply('124'));
 const duplicate=doc.replace('x-post-123','x-post-124').replace('status/123','status/124')
   .replace('x_kind: DAILY_COLLECTION','x_kind: POST\nx_material_id: x:post:124\nx_source_url: https://x.com/fixture/status/124')
   .replace('daily-literal-v1','original-literal-v1');
 await writeFile(join(content,'duplicate.md'),duplicate);
 await writeFile(join(content,'branch.md'),reply('125'));
 await writeFile(join(content,'standalone.md'),reply('126')
   .replace('Context status: PARTIAL','Context status: UNKNOWN')
   .replaceAll('x:post:123','x:post:999').replace('2026-09-13T07','2026-09-12T07'));
 await writeFile(join(content,'namesake.md'),doc.replaceAll('99','77').replaceAll('123','712')
   .replace('2026-09-13T07','2026-09-11T07'));
 await writeFile(join(content,'older.md'),reply('128').replace('2026-09-13T07','2026-09-10T07'));
 const quote=reply('129').replace('REPLY_TO:', 'QUOTES:').replace('2026-09-13T07','2026-09-09T07')
   .replace('literal &lt;script', 'long_token_'.repeat(200)+' &lt;script');
 await writeFile(join(content,'quote.md'),quote);
 await writeFile(join(content,'private.md'),doc.replaceAll('123','777').replace('x_source: x','exclude: true\nx_source: x').replace('literal &lt;script','excluded-only &lt;script'));
 const sourceLabels=['LINKS_TO: unknown','LINKS_TO: x:post:19','QUOTES: https://x.com/i/status/777'];
 await writeFile(join(content,'stale.md'),doc.replace('</section>',[
   `<a href="2026-09-13.md#x-post-9">${sourceLabels[0]}</a>`,
   `<a href="2026-09-13.md#x-post-19">${sourceLabels[1]}</a>`,
   `<a href="private.md#x-post-777">${sourceLabels[2]}</a>`,
   '<a href="private.md">LINKS_TO: ../99/private.md</a>',
   '</section>',
 ].join('\n')));
 await writeFile(join(content,'missing.md'),quote.replaceAll('129','130').replaceAll('123','777').replace('2026-09-09T07','2026-09-08T07'));
 const sameQuote = (id:string) => reply(id).replace('2026-09-13T07','2026-09-07T07')
   .replace('REPLY_TO: x:post:123','QUOTES: x:post:123');
 await writeFile(join(content,'repeat.md'),sameQuote('131'));
 await writeFile(join(content,'repeat-reply.md'),sameQuote('132')
   .replace('</section>','<a href="https://x.com/i/status/131">REPLY_TO: x:post:131</a>\n</section>'));
 const question = (id:string) => reply(id).replace('2026-09-13T07','2026-09-06T07')
   .replace('i/status/123','i/status/712').replace('REPLY_TO: x:post:123','REPLY_TO: x:post:712');
 await writeFile(join(content,'answer.md'),question('134'));
 await writeFile(join(content,'ambiguous.md'),question('135')
   .replace('</section>','<a href="https://x.com/i/status/123">REPLIES_TO: x:post:123</a>\n'+
     '<a href="https://x.com/i/status/999">QUOTES: x:post:999</a>\n</section>'));
 for (const [id,kind] of [['136','QUOTES'],['137','REPLY_TO']] as const) {
   await writeFile(join(content,id+'.md'),reply(id).replace('2026-09-13T07','2026-09-05T07')
     .replace('REPLY_TO: x:post:123',kind+': https://x.com/i/status/123'));
 }
 const paired=reply('138').replace('2026-09-13T07','2026-09-04T07')
   .replace('REPLY_TO: x:post:123','QUOTES: x:post:123')
   .replace('</section>','<a href="https://x.com/fixture/status/123">QUOTES: https://x.com/fixture/status/123</a>\n</section>');
 await writeFile(join(content,'paired.md'),paired);
 await writeFile(join(content,'paired-missing.md'),paired.replace('x-post-138','x-post-139').replace('status/138','status/139')
   .replaceAll('status/123','status/999').replace('QUOTES: x:post:123','REPLIES_TO: x:post:999').replace('QUOTES:', 'REPLY_TO:'));
 const local=reply('140').replace('2026-09-13T07','2026-09-03T07')
   .replace('REPLY_TO:', 'QUOTES:').replace('https://x.com/i/status/123','2026-09-13.md#x-post-123');
 await writeFile(join(content,'local.md'),local);
 await writeFile(join(content,'local-copy.md'),local.replace('2026-09-13.md#x-post-123','https://x.com/fixture/status/123'));
 const localReply=reply('141').replace('2026-09-13T07','2026-09-02T07')
   .replace('REPLY_TO: x:post:123','REPLY_TO: https://x.com/i/status/123')
   .replace('href="https://x.com/i/status/123"','href="2026-09-13.md#x-post-123"');
 await writeFile(join(content,'local-reply.md'),localReply);
 await writeFile(join(content,'web-quote.md'),paired.replaceAll('138','142')
   .replace('2026-09-04T07','2026-09-02T07').replaceAll('fixture/status/123','i/web/status/123'));
 const aliases=reply('143').replace('2026-09-13T07','2026-09-01T07')
   .replaceAll('status/123','status/991').replace('x:post:123','x:post:991')
   .replace('</section>','<a href="https://x.com/fixture/status/991">REPLIES_TO: x:post:991</a>\n</section>');
 await writeFile(join(content,'aliases.md'),aliases);
 await writeFile(join(content,'thread-start.md'),doc.replaceAll('123','145').replace('2026-09-13T07','2026-09-01T06'));
 await writeFile(join(content,'quoted-twice.md'),aliases.replaceAll('143','144')
   .replace('REPLIES_TO:', 'QUOTES:').replace('REPLY_TO:', 'QUOTES:')
   .replace('</section>','<a href="https://x.com/i/status/145">REPLY_TO: x:post:145</a>\n</section>'));
 const expanded=join(root,'expanded'),out=join(root,'thread-output');
 await prepare(site,expanded);
 execFileSync('hugo',['--source',expanded,'--destination',out],{stdio:'pipe'});
 await restore(expanded,out);
 const thread=load(await readFile(join(out,'x/threads/123/index.html'),'utf8'));
 for(const path of ['x','x/days/2026-09-13','x/archive','x/authors/99','x/long','x/threads/123']){
   const page=load(await readFile(join(out,path,'index.html'),'utf8'));
   const details=page('details').filter((_,el)=>page(el).text().includes('Post ID: 123'));
   const rows=details.find('p').slice(1);
   assert.deepEqual(rows.map((_,p)=>page(p).text()).get(),sourceLabels,path);
   assert.equal(rows.find('a').length,0,path);
   assert.doesNotMatch(page.html(),/private\.md|\/private\/|2026-09-13\/#x-post-(?:9|19)\b|excluded-only/,path);
 }
 const saved=load(await readFile(join(out,'content/clippings/x/daily/99/stale/index.html'),'utf8'));
 assert.match(saved('#x-post-123 details').text(),/2026-09-13\/#x-post-19/);
 assert.equal(thread('.x-thread[data-pagefind-ignore]').length,1);
 assert.equal(thread('[data-pagefind-body]').length,0);
 assert.equal(thread('.x-entry').length,4);
 assert.equal(thread('#x-post-124 .x-original-text').text(),body);
 assert.equal(thread('#x-post-124 script').length,0);
 assert.equal(thread('#x-post-123 a[href="#x-post-125"]').length,1);
 assert.match(thread('#x-post-125 .x-gap').text(),/分支 3/);
 const replyPage=load(await readFile(join(out,'content/clippings/x/daily/99/reply/index.html'),'utf8'));
 assert.equal(replyPage('#x-post-124 [data-pagefind-ignore] a[href="/x/threads/123/#x-post-124"]').length,1);
 assert.equal(replyPage('#x-post-124 a[data-pagefind-ignore][href="/x/days/2026-09-13/?author=99#x-post-124"]').length,1);
 const cited=load(await readFile(join(out,'x/days/2026-09-09/index.html'),'utf8'));
 assert.equal(cited('blockquote .text').text(),body);
 assert.equal(cited('blockquote script').length,0);
 assert.match(cited('blockquote').text(),/99 · 2026-09-13/);
 assert.equal(cited('#x-post-129 .x-original-text').text(),body.replace('literal','long_token_'.repeat(200)));
 assert.equal(cited('.thread').length,0);
 assert.equal(cited('[data-context-mode]').length,2);
 assert.equal(cited('[data-pagefind-body]').length,0);
 const missing=load(await readFile(join(out,'x/days/2026-09-08/index.html'),'utf8'));
 assert.equal(missing('blockquote').length,0);
 assert.doesNotMatch(missing.html(),/excluded-only/);
 assert.match(missing('.ref').text(),/未收录/);
 const repeated=load(await readFile(join(out,'x/days/2026-09-07/index.html'),'utf8'));
 assert.equal(repeated('blockquote').length,1);
 assert.equal(repeated('#part-132 a[href="#context-131-123"]').length,1);
 assert.equal(repeated('#context-131-123 .text').text(),body);
 const answers=load(await readFile(join(out,'x/days/2026-09-06/index.html'),'utf8'));
 assert.equal(answers('#x-source-filter option[value="77"]').attr('data-latest'),'2026-09-11');
 assert.equal(answers('#x-card-134[data-reply=true] blockquote').length,1);
 assert.match(answers('#part-134 blockquote').text(),/回复的上文/);
 assert.equal(answers('#part-135 blockquote').length,0);
 assert.match(answers('#part-135').text(),/上文关系不明确/);
 assert.match(answers('#part-135 .ref').text(),/被引原帖未收录/);
 assert.equal(answers('#part-135 .x-original-text').text(),body);
 assert.equal(answers('.thread').length,0);
 const legacy=load(await readFile(join(out,'x/days/2026-09-05/index.html'),'utf8'));
 assert.equal(legacy('.thread, blockquote').length,0);
 assert.equal(legacy('.ref.context[href="https://x.com/i/status/123"]').length,2);
 assert.doesNotMatch(legacy('.ref').text(),/未收录/);
 assert.match(legacy('#part-136 .ref').text(),/引用原帖/);
 assert.match(legacy('#part-137 .ref').text(),/回复的原帖/);
 const pairedDay=load(await readFile(join(out,'x/days/2026-09-04/index.html'),'utf8'));
 assert.equal(pairedDay('#part-138 blockquote').length,1);
 assert.equal(pairedDay('#part-138 .ref').length,0);
 assert.equal(pairedDay('#part-139 .ref').length,1);
 assert.match(pairedDay('#part-139 .ref').text(),/上文未收录/);
 assert.equal(pairedDay('#part-139 .source p a').length,2);
 const copies=load(await readFile(join(out,'x/days/2026-09-03/index.html'),'utf8'));
 assert.equal(copies('#part-140 blockquote a[href$="/unknown/#x-post-123"]').length,1);
 assert.equal(copies('#part-140 .ref').length,0);
 assert.equal(copies('#part-140 .source a[href$="/2026-09-13/#x-post-123"]').length,1);
 assert.equal(copies('#part-140 .source a[href="https://x.com/fixture/status/123"]').length,1);
 const variants=load(await readFile(join(out,'x/days/2026-09-02/index.html'),'utf8'));
 assert.equal(variants('#x-card-141[data-reply=true] .post-label strong').text(),'回复');
 assert.equal(variants('#part-141 .ref[href$="/2026-09-13/#x-post-123"]').length,1);
 assert.doesNotMatch(variants('#part-141 .ref').text(),/未收录|已保存/);
 assert.equal(variants('#part-141 blockquote, .thread').length,0);
 assert.equal(variants('#part-142 blockquote .text').text(),body);
 assert.equal(variants('#part-142 .ref').length,0);
 assert.equal(variants('#part-142 .source p a').length,2);
 assert.equal(variants('#part-142 .source a[href="https://x.com/i/web/status/123"]').length,1);
 const original=load(await readFile(join(out,'content/clippings/x/daily/99/web-quote/index.html'),'utf8'));
 assert.equal(original('.x-related a').length,2);
 const archive=load(await readFile(join(out,'x/archive/index.html'),'utf8'));
 assert.equal(archive('a[href$="/local-reply/#x-post-141"]').length,1);
 assert.equal(archive('a[href$="/local-reply/#x-post-141"]').closest('article').find('.x-related').length,0);
 const destinations=['https://x.com/i/status/991','https://x.com/fixture/status/991'];
 const aliasDay=load(await readFile(join(out,'x/days/2026-09-01/index.html'),'utf8'));
 for(const id of ['143','144']){
   assert.equal(aliasDay('#part-'+id+' .ref').length,1);
   assert.deepEqual(aliasDay('#part-'+id+' .source p a[href$="/991"]').map((_,a)=>aliasDay(a).attr('href')).get(),destinations);
 }
 for(const path of ['x/archive','x/authors/99','content/clippings/x/daily/99/aliases','x/threads/145']){
   const page=load(await readFile(join(out,path,'index.html'),'utf8'));
   assert.deepEqual(page('.x-related a[href$="/991"]').map((_,a)=>page(a).attr('href')).get(),destinations,path);
 }
 const index=JSON.parse(await readFile(join(out,'x/authors/99/posts.json'),'utf8')) as {id:string;body:string}[];
 assert.equal(index.filter(p=>p.id==='123').length,1);
 assert.equal(index.find(p=>p.id==='123')?.body,body);
 assert.equal(index.filter(p=>p.id==='777'||p.id==='712').length,0);
 assert.doesNotMatch(JSON.stringify(index),/excluded-only/);
 const earlier=load(await readFile(join(out,'x/days/2026-09-12/index.html'),'utf8'));
 assert.equal(earlier('#x-card-126[data-reply=true]').length,1);
 assert.equal(earlier('.thread').length,0);
 assert.match(earlier('#x-card-126').text(),/上文未收录/);
 assert.match(earlier('#x-card-126 .x-status').text(),/上下文状态：UNKNOWN/);
 assert.match(earlier('#x-card-126 .actions details').text(),/Post ID: 126/);
 assert.match(earlier('#x-source-filter option[value="99"]').text(),/Fixture · 99/);
 const crossDay=load(await readFile(join(out,'x/days/2026-09-10/index.html'),'utf8'));
 assert.equal(crossDay('#x-card-123').attr('data-post'),'128');
 assert.equal(crossDay('.thread #part-128').attr('data-day'),'2026-09-10');
 assert.equal(crossDay('.thread #part-123').attr('data-day'),'2026-09-13');
 const grouped=load(await readFile(join(out,'x/index.html'),'utf8'));
 assert.equal(grouped('.x-entry').length,1);
 assert.equal(grouped('#x-card-123 a[href="/x/threads/123/#x-post-123"]').length,1);
 assert.equal(grouped('#x-card-123[data-reply=false] .thread .text').length,4);
 assert.equal(grouped('#part-125 .text').text(),body);
 assert.equal(grouped('#part-125 a[href="#part-123"]').length,1);
 assert.equal(grouped('#part-124 .source a[href$="/duplicate/#x-post-124"]').length,1);
 assert.equal(grouped('#part-124 .source a[href="https://x.com/i/status/123"]').text(),'https://x.com/i/status/123');
 assert.equal(grouped('#x-card-123 .x-original-text').length,4);
 assert.equal(grouped('#x-card-123 [data-read]').length,4);
 assert.equal(grouped('#x-card-123 [data-save]').length,4);
 assert.equal(grouped('details.thread').length,0);
 assert.equal(grouped('#part-125 #x-post-125').length,1);
 assert.match(grouped('#part-125').text(),/分支 3/);
 assert.equal(grouped('.thread script').length,0);
 const long=load(await readFile(join(out,'x/long/index.html'),'utf8'));
 assert.equal(long('.x-entry').length,3);
 assert.equal(long('#x-card-123').length,1);
 assert.equal(long('.x-original-text').filter((_,el)=>long(el).text().startsWith('long_token_')).length,2);
 assert.equal(long('[data-pagefind-body]').length,0);
 await writeFile(join(content,'invalid.md'),doc.replace('x_source: x','x_source: x\nlayout: bogus'));
 await assert.rejects(prepare(site,join(root,'invalid-stage')),/Unsupported layout bogus/);
 const excluded=load(await readFile(join(output,'content/clippings/x/daily/99/excluded/index.html'),'utf8'));
 assert.equal(excluded('[data-pagefind-body]').length,0);assert.equal(excluded('.x-reading[data-pagefind-ignore]').length,1);
 assert.equal(excluded('[data-pagefind-filter]').length,0);
});
