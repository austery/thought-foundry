import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load} from 'cheerio';
import {finishReadingPage} from '../src/reading.js';
const tools = '<!-- reader-modes:start --><b>modes</b><!-- reader-modes:end --><!-- reader-original:start --><i>expand all</i><!-- reader-original:end -->';
const original = (text: string, language = 'en') => `<details data-original="${language}" open><summary>英文原文</summary>${text}</details>`;
const marks = (body: string) => {
 const html=load(finishReadingPage(page(body)+tools));
 return {html, modes:html('b').length, expandAll:html('i').length,
  zh:html('[data-translation="zh"]').map((_,el)=>html(el).text()).get(),
  originals:html('.article-body > details').map((_,el)=>html(el).attr('data-reading')??'plain').get()};
};
const page = (body: string) => `<!-- reader-toc:start --><aside>TOC</aside><!-- reader-toc:end --><!-- reader-outline --><div class="article-body"><!-- reader-body:start -->${body}<!-- reader-body:end --></div><footer>Tools</footer>`;

test('outline and enhanced TOC share real body headings, excluding disclosure content',()=>{
 const headings=Array.from({length:7},(_,i)=>`<h2 id="part-${i}">Section ${i}</h2>`).join('');
 const original='<details><summary>Original</summary>'+Array.from({length:6},(_,i)=>`<h3>Original ${i}</h3>`).join('')+'</details>';
 const html=load(finishReadingPage(page(headings+original)));
 assert.equal(html('.article-outline[open]').length,1);
 assert.equal(html('.article-outline a').length,7);
 assert.equal(html('[data-reading-heading]').length,7);
 assert.equal(html('details [data-reading-heading]').length,0);
 assert.equal(html('.article-outline summary').text(),'7 节');
});
test('raw headings get collision-free anchors; malformed source cannot swallow tools',()=>{
 const html=load(finishReadingPage(page('<span id="heading-0"></span><h2>Raw &amp; safe</h2><h3 id="kept">Child</h3><details><summary>Original</summary><h2>Hidden</h2>')));
 assert.equal(html('.article-body h2').first().attr('id'),'heading-0-section');
 assert.equal(html('.article-outline ol ol a').attr('href'),'#kept');
 assert.equal(html('.article-outline a').first().text(),'Raw & safe');
 assert.equal(html('details footer').length,0);
 assert.equal(html('footer').text(),'Tools');
 assert.equal(html('.article-body details').text(),'OriginalHidden');
});
test('no empty navigation; nine sections collapse; body whitespace remains literal',()=>{
 const html=load(finishReadingPage(page('<h2>One</h2><pre>  A\n B &amp; C</pre>')));
 assert.equal(html('.article-outline, aside').length,0);
 assert.equal(html('pre').text(),'  A\n B & C');
 const many=load(finishReadingPage(page('<h2>Section</h2>'.repeat(9))));
 assert.equal(many('.article-outline:not([open])').length,1);
});
test('each original claims the whole passage before it, up to a heading, rule or disclosure',()=>{
 const pair=marks(`<h2>标题</h2><p>没有原文的段落。</p><h3>小节</h3><p>第一段中文内容，这里写得比较长一些。</p><blockquote><p>第二段中文内容，也写得比较长一些。</p></blockquote>${original('The first and the second passage both belong to this one longer original.')}<p>第三段中文内容，同样写得比较长一些。</p>${original('The third passage has its own original here.')}`);
 assert.deepEqual([pair.modes,pair.expandAll],[1,0]);
 assert.deepEqual(pair.zh,['第一段中文内容，这里写得比较长一些。','第二段中文内容，也写得比较长一些。','第三段中文内容，同样写得比较长一些。']);
 assert.deepEqual(pair.originals,['paired','paired']);
 assert.equal(pair.html('h2[data-translation], h3[data-translation], .article-body [open], .article-body [hidden]').length,0);
});
test('English without a translation and Chinese under an English label are told apart',()=>{
 const mixed=marks(`<p>这是一段已经翻译好的中文内容，长度足够。</p>${original('Translated.')}${original('Never translated.')}<p>Okay.</p>${original('好的。')}`);
 assert.equal(mixed.modes,1);
 assert.deepEqual(mixed.originals,['paired','unpaired','plain']);
 assert.equal(mixed.zh.length,1);
});
test('articles whose pairs cannot be trusted keep the plain disclosures and expand-all',()=>{
 const good=`<p>一段中文。</p>${original('One.')}`;
 for (const body of [
  // An unclosed original swallows the next passage, with or without another original in it.
  `<p>一段中文。</p><details data-original="en"><summary>英文原文</summary>One.<p>第二段。</p>${original('Two.')}`,
  `${good}<p>第二段。</p><details data-original="en"><summary>英文原文</summary>Two.<p>第三段。</p>`,
  `<p>一段中文。</p><details data-original="en"><summary>英文原文</summary>One.<h3>下一节</h3></details>`,
  `${good}<p>第二段。</p>${original('Unknown.','und')}`,
  // Most of the article has no original.
  `<p>${'没有原文的内容。'.repeat(9)}</p><hr>${good}`,
  // Most passages have the languages the wrong way round.
  `${good}<p>Two.</p>${original('第二段中文内容写在折叠里。')}`,
  // Loose text cannot be marked.
  `没有段落标签的中文。${original('One.')}`,
 ]) {
  const result=marks(body);
  assert.deepEqual([result.modes,result.expandAll,result.zh.length],[0,1,0],body);
  assert.equal(result.html('[data-reading]').length,0,body);
 }
 // Published notes also carry an English label over other languages.
 for (const foreign of ['Og bak meg nå skulle dere egentlig sett et bilde av hele Norges sparegris. Det var et bilde av en sparegris.','Мы говорим о том, как это работает.']) {
  assert.equal(marks(`<p>我身后本来应该有一张图片。</p>${original(foreign)}`).modes,0,foreign);
 }
 const chinese=marks('<p>只有中文。</p>');
 assert.deepEqual([chinese.modes,chinese.expandAll],[0,0]);
});
test('only a real translation pairs with an original; labels, images and earlier Chinese do not',()=>{
 const good=`<p>这是一段已经翻译好的中文内容，写得足够长，这样整篇文章仍然提供切换。</p>${original('This passage was translated and it is long enough.')}`;
 for (const alone of ['<p>[Speaker 2]:</p>','<p>主持人：</p>','<p>Other English that nobody translated.</p>','<p>Jeyan: Kathleen.</p>','<p><img src="/a.png"></p>','<blockquote><blockquote></blockquote></blockquote>']) {
  const result=marks(good+alone+original('Jeyan: Never translated.'));
  assert.deepEqual([result.modes,...result.originals],[1,'paired','unpaired'],alone);
  assert.equal(result.zh.length,1,alone);
 }
 const names=marks(`${good}<p>Meet Emma.</p>${original('Meet Emma.')}`);
 assert.deepEqual(names.originals,['paired','paired']);
 const misheard=marks(`${good}<p>Amit: Wonderfy。</p>${original('Amit: Wonderfi.')}`);
 assert.deepEqual(misheard.originals,['paired','paired']);
 const number=marks(`${good}<p>[Speaker 2]: 2。</p>${original('[Speaker 2]: Never translated.')}`);
 assert.deepEqual(number.originals,['paired','unpaired']);
 const wrong=marks(`${good}<hr><p>这一段中文远远超过下面这句简短英文的长度，所以它不可能是这句英文的译文。它谈的是上一个问题，而且一直谈到这里，中间没有停下来，也没有提到这句英文。</p>${original('What about China?')}`.replace(good,good.repeat(15)));
 assert.equal(wrong.originals.at(-1),'unpaired');
 const diagram=marks(`${good}<p>译文在图的前面。</p><pre>cluster -> node</pre>${original('The text before the diagram.')}`);
 assert.deepEqual(diagram.originals,['paired','paired']);
 assert.equal(diagram.html('pre[data-translation]').length,0);
 // An English summary that explains one term in Chinese, as in a published note.
 assert.equal(marks(`<p>Net worth (真实净资产) is what remains after all debts are paid, and it is not income.</p>${original('A much longer English original. '.repeat(9))}`).modes,0);
 const doctor=marks(`<p>说得很有道理，非常感谢你。</p>${original('Dr. Kafaya Tawa Shafala: Perfect sense. Perfect sense. Thank you very much.')}`);
 assert.deepEqual([doctor.modes,...doctor.originals],[1,'paired']);
 // Chinese only in the speaker labels is not a Chinese article.
 assert.equal(marks(`<p>主持人: Welcome to the show.</p>${original('Host: Welcome to the show.')}`).modes,0);
 const longer='AMD. Now we have four more questions from the audience, and we will take them one by one today.';
 assert.deepEqual(marks(`${good}<p>Amit: AMD。</p>${original(`Amit: ${longer}`)}`).originals,['paired','unpaired']);
 // The name of the speaker does not make a short answer longer.
 const answer=marks(`${good.repeat(9)}<hr><p>${'这句话回答的是上一个问题而不是下面这个很短的回答'.repeat(2)}</p>${original('BOZOMA SAINT JOHN: Yes.')}`);
 assert.equal(answer.originals.at(-1),'unpaired');
 assert.equal(marks(`${good}<p>主持人: 是的。</p>${original('主持人: Yes.')}`).originals.at(-1),'paired');
 const laughter=marks(`${good}<p>[笑声]</p>${original('[laughter]')}`);
 assert.deepEqual(laughter.originals,['paired','paired']);
 const stray=marks(`${good}<p>八个汉字没有原文。</p><p>你好</p>${original('Hello.')}`);
 assert.equal(stray.zh.at(-1),'你好');
 assert.equal(stray.zh.length,2);
 // Counted honestly, most of this article has no original.
 assert.equal(marks(`<p>八个汉字没有原文。</p><p>你好</p>${original('Hello.')}`).modes,0);
});
test('English without a disclosure stays visible in every mode before a normal pair',()=>{
 const pair=`<p>这是一段已经翻译好的中文内容。</p>${original('This passage was translated.')}`;
 for (const single of ['<p>（未翻译）</p><p><strong>[Speaker 1]</strong>: The exact English passage.</p><p>It has two paragraphs.</p>','<p>（未翻译）</p><p><strong>主持人</strong>: I never said that.</p>','<p>Emma Stone.</p>']) {
  const result=marks(pair+single+pair);
  assert.equal(result.modes,1);
  assert.deepEqual(result.zh,Array(2).fill('这是一段已经翻译好的中文内容。'));
  assert.deepEqual(result.originals,['paired','paired']);
 }
});
test('a quotation that holds a heading or an original is never hidden as one translation',()=>{
 const long=`<p>${'这是一段已经翻译好的中文内容。'.repeat(4)}</p>${original('This passage was translated and it is long enough for the page. '.repeat(3))}`;
 const heading=marks(`${long}<h2>甲</h2><blockquote><h3>引用标题</h3></blockquote><p>译文。</p>${original('Text.')}`);
 assert.equal(heading.modes,1);
 assert.equal(heading.html('[data-translation] :is(h2,h3)').length,0);
 const nested=marks(`${long}<blockquote><p>引用。</p>${original('Quoted.')}</blockquote><p>译文。</p>${original('Text.')}`);
 assert.equal(nested.modes,1);
 assert.equal(nested.html('[data-translation] details').length,0);
});
test('a stray or damaged closing tag does not close an original',()=>{
 // Seen in a published note: the damaged summary tag takes the closing tag with it.
 const summary=marks(`<p>${'前面有很多正常的中文内容。'.repeat(9)}</p>${original('Plenty of normal text comes first. '.repeat(20))}<p>第二段。</p><details><summary>Original English</summary_tag_ Two.\n</details><p>第三段。</p>${original('Three.')}`);
 assert.deepEqual([summary.modes,summary.expandAll],[0,1]);
 const damaged=marks(`<p>一段中文。</p><details data-original="en"><summary>英文原文</summary>One.</details <p>第二段。</p>${original('Two.')}`);
 assert.deepEqual([damaged.modes,damaged.expandAll],[0,1]);
 const result=marks(`<p>一段中文。</p>${original('One.')}</details><p>第二段。</p><details data-original="en"><summary>英文原文</summary>Two with several more words.<p>第三段。</p>`);
 assert.deepEqual([result.modes,result.expandAll],[0,1]);
});
test('template markers quoted in an article stay content',()=>{
 const html=finishReadingPage(page('<p>before <!-- reader-modes:start --> after</p>')+tools);
 assert.match(html,/before <!-- reader-modes:start --> after<\/p>/);
 assert.match(html,/<footer>Tools<\/footer>/);
});

test('marks where the speaker changes and takes the caption sign out of the text',()=>{
 const body=(html: string): string=>load(finishReadingPage(page(html)))('.article-body').html()!.replace(/<!--.*?-->/g,'');
 assert.equal(body('<p>&gt;&gt; 甲 <em>x</em></p><p>乙</p>'),'<p data-turn="new">甲 <em>x</em></p><p>乙</p>');
 assert.equal(body('<p><strong>&gt;&gt;</strong>: 甲</p><p><strong>&gt;&gt; Tracy:</strong> Yes.</p><p><code>&gt;&gt;</code> 乙</p><p>&gt;&gt; <strong>[&gt;&gt;]</strong>: 丙</p>'),
  '<p data-turn="new">甲</p><p data-turn="new"><strong>Tracy:</strong> Yes.</p><p data-turn="new">乙</p><p data-turn="new">丙</p>');
 // Raw text has no paragraphs, so each line that starts a turn becomes a block.
 assert.equal(body('<details><summary>Original</summary>\n&gt;&gt; One <b>two</b>\nthree\n&gt;&gt; A &lt;i&gt; &amp; B\n</details>\n&gt;&gt; 丙'),
  '<details><summary>Original</summary>\n<span data-turn="new">One <b>two</b>\nthree\n</span><span data-turn="new">A &lt;i&gt; &amp; B\n</span></details>\n<span data-turn="new">丙</span>');
 assert.equal(body('<details><summary>Original</summary>Lead\n&gt;&gt; Reply</details>'),
  '<details><summary>Original</summary><span data-turn="same">Lead\n</span><span data-turn="new">Reply</span></details>');
 assert.equal(body('<blockquote><p>&gt;&gt; A\n&gt;&gt; B</p></blockquote><p>&gt;&gt;</p>'),
  '<blockquote><p><span data-turn="new">A\n</span><span data-turn="new">B</span></p></blockquote>');
 // Bold signs on consecutive lines, and the asterisks that raw HTML text keeps.
 assert.equal(body('<p><strong>&gt;&gt;</strong>: A\n<strong>&gt;&gt;</strong>: B</p>'),'<p><span data-turn="new">A\n</span><span data-turn="new">B</span></p>');
 assert.equal(body('<details><summary>Original</summary>\n**&gt;&gt;**: A\n**&gt;&gt; Tracy:** B</details>'),
  '<details><summary>Original</summary>\n<span data-turn="new">A\n</span><span data-turn="new">**Tracy:** B</span></details>');
 assert.equal(body('<blockquote><p>Intro\n&gt;&gt; A</p></blockquote>'),'<blockquote><p><span data-turn="same">Intro\n</span><span data-turn="new">A</span></p></blockquote>');
 assert.equal(load(body('<p>&gt;&gt; <!-- note --> Keep.</p><p>Keep <!-- note --> &gt;&gt;</p>')).text().includes('Keep.Keep'),true);
 // A line break also starts a line; a bold sign within a line does not.
 assert.equal(body('<details><summary>Original</summary><p>A?<br><br>&gt;&gt; B<br>c</p></details>'),
  '<details><summary>Original</summary><p><span data-turn="same">A?<br></span><span data-turn="new">B<br>c</span></p></details>');
 assert.equal(body('<details><summary>Original</summary>\n&gt;&gt; Host: <strong>&gt;&gt;</strong> A\n`&gt;&gt;` B</details>'),
  '<details><summary>Original</summary>\n<span data-turn="new">Host: <strong>&gt;&gt;</strong> A\n</span><span data-turn="new">B</span></details>');
 assert.equal(body('<p>&gt;&gt;</p>\n<p>A</p><p>B</p>'),'\n<p data-turn="new">A</p><p>B</p>');
 assert.equal(body('<p><strong>&gt;&gt; <img src="a.png"></strong> A</p>'),'<p data-turn="new"><strong><img src="a.png"></strong> A</p>');
 const unchanged='<p><strong><code>&gt;&gt; 2</code></strong> shifts</p><p><em><code>&gt;&gt;</code></em></p><p><code>&gt;&gt; 2</code> shifts</p><p><code>&gt;&gt;</code></p><p>return\n&gt;&gt; interest</p><p>a &gt;&gt; b</p><p>&gt;&gt;&gt; three</p><pre>&gt;&gt; code</pre><h2 id="h" data-reading-heading="">&gt;&gt; title</h2>';
 assert.equal(body(unchanged),unchanged);
 const shown=(chinese: string, english: string)=>load(finishReadingPage(page(chinese+original(english))))('[data-reading="paired"][data-turn-shown]').length;
 const zh='<p>&gt;&gt; 大家好，欢迎收看。</p>', en='<p>&gt;&gt; Hello, everyone, and welcome.</p>';
 assert.deepEqual([shown(zh,en),shown(zh+zh,en+en),shown(zh+'<pre>diagram</pre>',en),shown(zh,en+en),shown('<p>大家好，欢迎收看。</p>',en)],[1,1,1,0,0]);
});
