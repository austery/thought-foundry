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
  // Follow the tags in order: a stray closing tag must not balance a missing one.
  // The parsed page can still nest them, for example after a damaged summary tag.
  let open = false;
  for (const [tag] of body.matchAll(/<details\b|<\/details\s*>/gi)) {
    if (open !== tag.startsWith('</')) return true;
    open = !open;
  }
  return open || $('details details, details[data-original] :is(h1,h2,h3,h4,h5,h6)').length > 0;
}

const hanCount = (value: string): number => value.match(/\p{Script=Han}/gu)?.length ?? 0;
const wordCount = (value: string): number => value.match(/[A-Za-z]+/g)?.length ?? 0;
/** A speaker label ("[Speaker 1]:", "主持人：") is not part of what is said. */
const withoutLabel = (value: string): string => value.trim().replace(/\[speaker[^\]]*\]/gi,'')
  .replace(/^\s*(?:(?:\b(?:Dr|Mrs?|Ms|Prof|Jr|Sr|St|[A-Z])\.|[^:：，。,.?？!！\p{Script=Han}]){1,40}|[^:：，。,.?？!！]{1,12})?[:：]\s*/u,'');
const hanSaid = (value: string): number => hanCount(withoutLabel(value));
/** English that only explains a term in Chinese is not a translation; a Chinese sentence can hold names. */
const isChinese = (value: string): boolean => hanSaid(value) > 0 && hanSaid(value) * 2 >= wordCount(withoutLabel(value));
const letters = (value: string): string => value.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
/** Most letter pairs of a short text also occur in the other one: "Wonderfy" and "Wonderfi". */
const soundsLike = (text: string, other: string): boolean => {
  const said = letters(text), heard = letters(other);
  const pairs = Array.from({length:Math.max(0,said.length - 1)},(_,i)=>said.slice(i,i + 2));
  return pairs.length > 0 && pairs.filter(pair=>heard.includes(pair)).length > pairs.length / 2;
};
/** Text without Chinese is a translation only when it repeats most of the original, or is a name spelled another way. */
const translates = (passage: string, original: string): boolean => {
  const said = withoutLabel(passage), source = withoutLabel(original);
  if (letters(said) === '' || isChinese(passage)) return letters(said) !== '';
  const repeats = letters(source).includes(letters(said.replace(/\p{Script=Han}/gu,'')));
  // One name out of a longer original leaves the rest without a translation.
  return wordCount(source) <= 10 ? repeats || soundsLike(said,source) : repeats && letters(said).length * 2 >= letters(source).length;
};
const isOtherEnglish = (passage: string, original: string): boolean =>
  !isChinese(passage) && letters(withoutLabel(passage)) !== '' && !letters(original).includes(letters(withoutLabel(passage)));
const commonEnglish = new Set('a and are as be but can do from have if in is it just like my not of on or so that the there they this to was we what with you your'.split(' '));
/** Some published labels say English over Norwegian or Russian. A short text cannot show it by its common words. */
const isEnglish = (value: string): boolean => {
  const all = value.match(/\p{L}/gu)?.length ?? 0, latin = value.match(/\p{Script=Latin}/gu)?.length ?? 0;
  if (latin < all / 2) return false;
  const words = value.toLowerCase().match(/\p{L}+/gu) ?? [];
  return words.length < 12 || words.filter(word=>commonEnglish.has(word)).length > words.length * .1;
};
/** Published translations have about 1.4 Han characters per English word, and 98% have under 2.4. */
const canTranslate = (han: number, words: number): boolean => han <= words * 3 + 5;
/** One block can also explain a term in brackets, which the original does not have. */
const canExplain = (han: number, words: number): boolean => han <= words * 4 + 40;

/**
 * Mark which blocks are the Chinese translation and which originals are English,
 * so the page can show either language. An original belongs to the blocks between
 * it and the previous heading, rule or disclosure, except for earlier blocks that
 * make the passage too long to be its translation. Only attributes are added:
 * the text stays in the document for search and for readers without JavaScript.
 * Returns whether the article offers the reading modes.
 */
function markLanguages($: Document, body: string): boolean {
  if (!$('details[data-original="en"]').length || $('details[data-original="und"]').length || hasBrokenOriginals($,body)) return false;
  type Block = ReturnType<typeof $>;
  const translations: Block[] = [], paired: Block[] = [], unpaired: Block[] = [];
  let passage: Block[] = [], translated = 0, alone = 0, untranslated = false;
  const endPassage = (): void => {
    for (const block of passage) alone += hanSaid(block.text());
    passage = [];
  };
  $.root().contents().each((_,node)=>{
    const block = $(node), blockText = node.type === 'comment' ? '' : block.text().trim();
    // PureSubs writes this line above English that it could not translate.
    if (blockText === '（未翻译）') {endPassage(); untranslated = true; return;}
    if (untranslated && node.type === 'tag' && !block.is('details,h1,h2,h3,h4,h5,h6,hr') && !isChinese(blockText)) return;
    if (blockText) untranslated = false;
    if (node.type !== 'tag') {
      // Loose text cannot carry an attribute; keep it and its neighbours visible.
      if (blockText) {endPassage(); alone += hanCount(blockText);}
    } else if (block.is('details')) {
      const original = block.contents().not('summary').text();
      // Some published labels say English over a Chinese passage.
      const spoken = withoutLabel(original), words = wordCount(spoken);
      if (block.is('[data-original="en"]') && hanCount(spoken) <= words) {
        // English that appears only once, without a disclosure, is not part of this translation.
        while (passage.length > 1 && isOtherEnglish(passage[0]!.text(),original)) passage.shift();
        let han = passage.reduce((sum,part)=>sum + hanSaid(part.text()),0);
        while (passage.length && !(passage.length > 1 ? canTranslate : canExplain)(han,words)) {
          const earlier = hanSaid(passage.shift()!.text());
          han -= earlier; alone += earlier;
        }
        if (!passage.some(part=>translates(part.text().trim(),original))) endPassage();
        (passage.length ? paired : unpaired).push(block);
        const said = passage.reduce((sum,part)=>sum + hanSaid(part.text()),0);
        if (isEnglish(spoken)) translated += said; else alone += said;
        translations.push(...passage); passage = [];
      } else {endPassage(); alone += hanCount(original);}
    } else if (block.is('h1,h2,h3,h4,h5,h6,hr')) endPassage();
    else if (block.is('pre') && !hanCount(blockText)) return; // Code and diagrams belong to both languages.
    else if (block.find('h1,h2,h3,h4,h5,h6,details,img,video,audio,iframe,svg').length) {
      // Hiding this block would also hide a chapter, an original or a picture.
      endPassage(); alone += hanCount(blockText);
    } else if (blockText) passage.push(block);
  });
  endPassage();
  // With few pairs, "English only" would still be a mostly Chinese page.
  if (!translated || translated < (translated + alone) * .8) return false;
  for (const block of translations) block.attr('data-translation','zh');
  for (const block of paired) block.attr('data-reading','paired');
  for (const block of unpaired) block.attr('data-reading','unpaired');
  return true;
}

const inlineTags = new Set('a abbr b bdi bdo br cite code del dfn em font i img ins kbd mark q s samp small span strike strong sub sup time tt u var wbr'.split(' '));
// Raw HTML text keeps the Markdown of "**>>**: text", "**>> Name:** text" and "`>>` text".
const signForms = '(?:`>>`|\\*\\*(?:>>|\\[>>\\])\\*\\*|(\\*\\*)?(?:>>(?!>)|\\[>>\\]))';
const speakerSign = new RegExp('^\\s*' + signForms + '(?:\\s*[:：])?\\s*');
const turnLine = new RegExp('(?<=\\n)(?=[ \\t]*' + signForms.replace('(\\*\\*)?','(?:\\*\\*)?') + ')');

/**
 * Captions write ">>" where the speaker changes. Take the sign out of the text and
 * mark the turn instead, so the page can draw it. A paragraph with one turn carries
 * the mark itself; in raw text, where a line starts each turn, every turn is wrapped.
 */
function markSpeakerTurns($: Document): void {
  type Node = ReturnType<ReturnType<Document['root']>['contents']>[number];
  const isInline = (node: Node): boolean => node.type === 'text' || node.type === 'comment' || (node.type === 'tag' && inlineTags.has(node.name));
  const text = (nodes: Node[]): string => nodes.map(node=>$(node).text()).join('');
  const withoutSign = (value: string): string => value.replace(speakerSign,(_,open?: string)=>open ?? '');
  const firstSpoken = (nodes: Node[]): Node | undefined => {
    let first = nodes.find(node=>$(node).text().trim());
    while (first && first.type === 'tag') first = $(first).contents().get().find(node=>$(node).text().trim());
    return first;
  };
  const changesSpeaker = (nodes: Node[]): boolean => {
    if (!speakerSign.test(text(nodes))) return false;
    const code = $(firstSpoken(nodes)!).closest('code');
    // One published note writes the sign as "`>>` text"; other code is not a sign.
    return !code.length || (code.text().trim() === '>>' && text(nodes).trim() !== '>>');
  };
  /** Remove a leading sign, also from "**>>**: text", "**[>>]**: text" and "**>> Name:** text". */
  const removeSign = (nodes: Node[]): void => {
    let first = nodes.find(node=>$(node).text().trim());
    while (first && first.type === 'tag') {
      if (withoutSign($(first).text()) === '' && !$(first).find('img').length) {
        const next = nodes[nodes.indexOf(first) + 1];
        $(first).remove();
        if (next?.type === 'text') next.data = next.data.replace(/^\s*[:：]?\s*/,'');
        return;
      }
      first = $(first).contents().get().find(node=>$(node).text().trim());
    }
    if (first?.type === 'text') first.data = withoutSign(first.data);
  };
  const markRun = (parent: ReturnType<typeof $>, run: Node[], fillsParent: boolean): void => {
    // Elsewhere a line can start with ">>" in the middle of a sentence.
    if (!changesSpeaker(run) && !parent.closest('details,blockquote,li').length) return;
    const turns: Node[][] = [[]];
    let startsLine = false;
    run.forEach((node,index)=>{
      if (startsLine && $(node).text().trim() && changesSpeaker(run.slice(index))) turns.push([]);
      turns.at(-1)!.push(node);
      if (node.type === 'comment') return;
      if (node.type !== 'text') {startsLine = node.type === 'tag' && node.name === 'br'; return;}
      startsLine = /\n[ \t]*$/.test(node.data) || (startsLine && !node.data.trim());
      const [head = '', ...lines] = node.data.split(turnLine);
      node.data = head;
      let last: Node = node;
      for (const line of lines) {
        // cheerio's after() ignores a text node, and insertAfter() returns the inserted copy.
        const next: Node = $('<p></p>').text(line).contents().insertAfter($(last)).get(0)!;
        turns.push([next]); last = next;
      }
    });
    const spoken = turns.filter(turn=>text(turn).trim());
    if (!spoken.some(changesSpeaker)) return;
    const whole = fillsParent && parent.is('p') && spoken.length === 1;
    // An empty sign before this paragraph belongs to its first turn.
    const continued = !whole && parent.is('p[data-turn]');
    if (continued) parent.removeAttr('data-turn');
    for (const turn of spoken) {
      const changes = changesSpeaker(turn) || (continued && turn === spoken[0]);
      // The next turn is a block of its own, so one line break is enough here.
      while (turn !== spoken.at(-1) && $(turn.at(-1)!).is('br') && $(turn.at(-2)!).is('br')) $(turn.pop()!).remove();
      let kept = turn;
      // Some captions repeat the sign: ">> >> text".
      for (let before = ''; changesSpeaker(kept) && text(kept) !== before;) {
        before = text(kept); removeSign(kept); kept = kept.filter(node=>node.parent);
      }
      if (!text(kept).trim() && !$(kept).is('img') && !$(kept).find('img').length) {
        // The sign can stand alone in the paragraph before the text.
        if (whole) {parent.next('p').attr('data-turn','new'); parent.remove();} else $(kept).remove();
      } else if (whole) parent.attr('data-turn','new');
      else $('<span></span>').attr('data-turn',changes ? 'new' : 'same').insertBefore($(kept[0]!)).append($(kept));
    }
  };
  $('*').add($.root()).each((_,element)=>{
    const parent = $(element);
    if (element.type === 'tag' && (inlineTags.has(element.name) || parent.closest('pre,script,style,textarea,summary,h1,h2,h3,h4,h5,h6,table').length)) return;
    if (!parent.contents().get().some(isInline) || !parent.text().includes('>>')) return;
    let run: Node[] = [];
    const runs = [run];
    for (const node of parent.contents().get()) {
      if (isInline(node)) run.push(node);
      else runs.push(run = []);
    }
    for (const nodes of runs) if (text(nodes).includes('>>')) markRun(parent,nodes,runs.length === 1);
  });
  // Side by side, the lines of the translation are enough when it shows as many changes.
  $('details[data-reading="paired"]').each((_,element)=>{
    const original = $(element), translation = original.prevUntil(':not([data-translation],pre)'), mark = '[data-turn="new"]';
    if (translation.filter(mark).length + translation.find(mark).length >= original.find(mark).length) original.attr('data-turn-shown','');
  });
}

/** Derive both navigations from the rendered fragment, never from Markdown text. */
export function finishReadingPage(html: string): string {
  const start = '<!-- reader-body:start -->', end = '<!-- reader-body:end -->';
  const first = html.indexOf(start), last = html.lastIndexOf(end);
  if (first < 0 || last < first) return html;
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
  if (body.includes('&gt;&gt;') || body.includes('>>')) markSpeakerTurns($);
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
  const navigation = headings.length < 2 ? '' : `<details class="article-outline" data-pagefind-ignore${headings.length<=8?' open':''}><summary>${headings.length} 节</summary><nav aria-label="本文章节">${outline(headings)}</nav></details>`;
  // Resolve the template's own markers; the same text in an article is content.
  const finishTemplate = (template: string): string => template
    .replace('<!-- reader-outline -->',()=>navigation)
    .replace(/<!-- reader-toc:start -->([\s\S]*?)<!-- reader-toc:end -->/, (_,toc: string)=>headings.length<2?'':toc)
    .replace(/<!-- reader-original:start -->([\s\S]*?)<!-- reader-original:end -->/g, (_,tools: string)=>hasOriginal?tools:'')
    .replace(/<!-- reader-modes:start -->([\s\S]*?)<!-- reader-modes:end -->/g, (_,tools: string)=>hasModes?tools:'');
  return finishTemplate(html.slice(0,first)) + $.html() + finishTemplate(html.slice(last + end.length));
}
