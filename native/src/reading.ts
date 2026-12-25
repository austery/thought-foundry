import {load} from 'cheerio';

type Document = ReturnType<typeof load>;
interface Heading {id: string; title: string; level: number;}
const escape = (value: string): string => value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
function outline(headings: Heading[]): string {
  let html = '<ol>', section = false, nested = false;
  for (const heading of headings) {
    const link = `<a href="#${escape(encodeURIComponent(heading.id))}">${escape(heading.title)}</a>`;
    if (heading.level === 2) {
      if (nested) {html += '</ol>'; nested = false;}
      if (section) html += '</li>';
      html += `<li class="outline-h2">${link}`; section = true;
    } else {
      if (section && !nested) {html += '<ol>'; nested = true;}
      html += `<li class="outline-h3">${link}</li>`;
    }
  }
  if (nested) html += '</ol>';
  if (section) html += '</li>';
  return html + '</ol>';
}

/** An unclosed original swallows later passages, so its pairs cannot be trusted. */
function hasBrokenOriginals($: Document, body: string): boolean {
  const opened = body.match(/<details\b/gi)?.length ?? 0, closed = body.match(/<\/details\s*>/gi)?.length ?? 0;
  return opened !== closed || $('details details, details[data-original] :is(h1,h2,h3,h4,h5,h6)').length > 0;
}

const hanCount = (value: string): number => value.match(/\p{Script=Han}/gu)?.length ?? 0;

/**
 * Mark which blocks are the Chinese translation and which originals are English,
 * so the page can show either language. An original belongs to the blocks between
 * it and the previous heading, rule or disclosure. Only attributes are added:
 * the text stays in the document for search and for readers without JavaScript.
 * Returns whether the article offers the reading modes.
 */
function markLanguages($: Document, body: string): boolean {
  if (!$('details[data-original="en"]').length || $('details[data-original="und"]').length || hasBrokenOriginals($,body)) return false;
  type Block = ReturnType<typeof $>;
  const translations: Block[] = [], paired: Block[] = [], unpaired: Block[] = [];
  let passage: Block[] = [], translated = 0, alone = 0;
  const endPassage = (): void => {
    for (const block of passage) alone += hanCount(block.text());
    passage = [];
  };
  $.root().contents().each((_,node)=>{
    const block = $(node), blockText = node.type === 'comment' ? '' : block.text().trim();
    if (node.type !== 'tag') {
      // Loose text cannot carry an attribute; keep it and its neighbours visible.
      if (blockText) {endPassage(); alone += hanCount(blockText);}
    } else if (block.is('details')) {
      const original = block.contents().not('summary').text();
      // Some published labels say English over a Chinese passage.
      if (block.is('[data-original="en"]') && hanCount(original) <= (original.match(/[A-Za-z]+/g)?.length ?? 0)) {
        (passage.length ? paired : unpaired).push(block);
        for (const part of passage) translated += hanCount(part.text());
        translations.push(...passage); passage = [];
      } else endPassage();
    } else if (block.is('h1,h2,h3,h4,h5,h6,hr')) endPassage();
    else if (blockText || block.find('img,video,audio,iframe,svg').length) passage.push(block);
  });
  endPassage();
  // With few pairs, "English only" would still be a mostly Chinese page.
  if (!translated || translated < (translated + alone) * .8) return false;
  for (const block of translations) block.attr('data-translation','zh');
  for (const block of paired) block.attr('data-reading','paired');
  for (const block of unpaired) block.attr('data-reading','unpaired');
  return true;
}

/** Derive both navigations from the rendered fragment, never from Markdown text. */
export function finishReadingPage(html: string): string {
  const start = '<!-- reader-body:start -->', end = '<!-- reader-body:end -->';
  const first = html.indexOf(start), last = html.indexOf(end,first);
  if (first < 0 || last < 0) return html;
  const body = html.slice(first + start.length,last);
  // Parse a fragment separately so unclosed source disclosures cannot absorb
  // the reader tools or series navigation outside the body.
  const $ = load(body, {}, false);
  $('details[data-original]').each((_,el)=>{
    const detail = $(el);
    const content = detail.contents().not('summary');
    if (!content.text().trim() && !detail.find('img,video,audio,iframe,svg,table').length) detail.remove();
    else {
      detail.removeAttr('open');
      if (detail.attr('data-original') === 'en') detail.attr('lang','en');
    }
  });
  const hasModes = markLanguages($,body);
  const hasOriginal = !hasModes && $('details[data-original]').length > 0;
  const ids = new Set($('[id]').map((_,el)=>$(el).attr('id')!).get());
  const headings: Heading[] = [];
  $('h2,h3').filter((_,el)=>!$(el).closest('details').length).each((i,el)=>{
    let id = $(el).attr('id');
    if (!id) {
      id = `heading-${i}`;
      while (ids.has(id)) id += '-section';
      $(el).attr('id',id); ids.add(id);
    }
    $(el).attr('data-reading-heading','');
    headings.push({id,title:$(el).text(),level:el.tagName==='h2'?2:3});
  });
  const bodyHtml = $.html();
  let result = html.slice(0,first) + bodyHtml + html.slice(last + end.length);
  const navigation = headings.length < 2 ? '' : `<details class="article-outline" data-pagefind-ignore${headings.length<=8?' open':''}><summary>${headings.length} 节</summary><nav aria-label="本文章节">${outline(headings)}</nav></details>`;
  result = result.replace('<!-- reader-outline -->',navigation);
  result = result.replace(/<!-- reader-toc:start -->([\s\S]*?)<!-- reader-toc:end -->/, (_,toc: string)=>headings.length<2?'':toc);
  result = result.replace(/<!-- reader-original:start -->([\s\S]*?)<!-- reader-original:end -->/g, (_,tools: string)=>hasOriginal?tools:'');
  result = result.replace(/<!-- reader-modes:start -->([\s\S]*?)<!-- reader-modes:end -->/g, (_,tools: string)=>hasModes?tools:'');
  return result;
}
