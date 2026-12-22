import type { Article } from './model.js';
import { ordinal } from './model.js';
import { groupThreads, type ThreadLink, type XThread } from './x-threads.js';
import type { XEntry } from './x-reading.js';

export interface XCard extends XEntry {
  authorId: string; url: string; authorUrl: string; timeLabel: string;
  instant: string; preview: string; long: boolean;
  thread?: ThreadLink;
  branch?: number;
  parent?: string;
  replies?: string[];
  readerUrl?: string;
  ambiguousReply?: boolean;
  unlinkedLabels?: string[];
  contextLinks: {
    kind: 'quote'|'reply'|'other'; targetId?: string; label: string; url: string;
    missing?: boolean; duplicate?: boolean; readerOnly?: boolean;
  }[];
}
export interface XAuthor { id: string; name: string; url: string; count: number; }
export interface XFeed {url: string; title: string; authorId: string; cards: XCard[]; previous: string; next: string;}
export interface XDay {date: string; url: string; cards: XCard[]; previous: string; next: string;}
export interface XDiscovery {
  contexts: Record<string, Pick<XCard,'author'|'authorId'|'body'|'source'|'timeLabel'|'status'|'media'|'context'>>;
  calendars: Record<string, {date:string; preview:string}[]>;
  authorPosts: Record<string, Pick<XCard,'id'|'timeLabel'|'body'>[]>;
  threads: XThread[];
  redirects: {from:string; to:string}[];
  days: XDay[];
  authors: XAuthor[]; feeds: XFeed[];
  reading: Record<string, {cards: XCard[]; previous: string; next: string}>;
}
const dateFormat = new Intl.DateTimeFormat('zh-CN', {timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
function instant(value: string): string { return value && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : ''; }
function relationLabel(label: string): string { return label.replace(/^REPLIES_TO:/, 'REPLY_TO:'); }
function hasSource(links: XEntry['related'], link: XEntry['related'][number]) {
  return links.some(item=>item.label===link.label && item.url===link.url);
}
// A legacy label can repeat the discarded local path. Only retain text or a public web URL.
function publicSourceLabel(label: string) {
  const value = label.replace(/^[A-Z_]+:\s*/, '');
  if (!/[/\\]|\.md\b|%2f|%5c/i.test(value)) return true;
  const web = /^https?:\/\/[^\s\\]+$/i.test(value) && URL.parse(value);
  if (!web || web.username || web.password) return false;
  // The discarded route may also be embedded in an external URL's query.
  try {
    return !/\/content\/clippings\/x\//i.test(decodeURIComponent(web.href));
  } catch {
    return false;
  }
}
// Only compare status URLs for display. They never supply a parent or a saved body.
function statusId(url: string) {
  return /^https?:\/\/(?:(?:www|mobile)\.)?(?:x|twitter)\.com\/(?:\w+|i\/web)\/status\/(\d+)\/?(?:[?#].*)?$/i.exec(url)?.[1];
}
export function createXDiscovery(articles: Article[]): XDiscovery {
  const all = articles.filter(a => a.xReading);
  const eligible = all.filter(a => !a.meta.exclude);
  const authorIds = new Set(eligible.map(a => a.xReading!.authorId));
  const locations = new Map<string, {article: Article; entry: XEntry; sources: XEntry['related']}>();
  // Source provenance can refer to any eligible copy, even when a standalone wins.
  const pages = new Map(eligible.map(article=>[article.url,article.xReading!.entries]));
  function verifiedSource(url: string, targetId?: string) {
    if (!url.startsWith('/')) return true;
    const [path,fragment] = url.split('#');
    return pages.get(path!)?.some(entry=>
      (!targetId || entry.id===targetId) && (!fragment || fragment===`x-post-${entry.id}`));
  }
  // Standalone originals win only in the derived browsing view; old pages remain.
  const priority = (a: Article) => a.xReading!.kind === 'DAILY_COLLECTION' ? 1 : 0;
  for (const article of [...eligible].sort((a,b) => priority(a)-priority(b) || ordinal(a.xReading!.date,b.xReading!.date) || ordinal(a.url,b.url))) {
    for (const entry of article.xReading!.entries) {
      const existing = locations.get(entry.id);
      if (existing && (existing.article.xReading!.authorId !== article.xReading!.authorId || existing.entry.body !== entry.body)) throw new Error(`Conflicting X post ${entry.id}: ${existing.article.source} and ${article.source}`);
      if (!existing) locations.set(entry.id,{article,entry,sources:[...entry.related]});
      else {
        // Archives keep the winning copy's links and fill gaps by the original label.
        // Disclosures also retain distinct URLs recorded by other eligible copies.
        const related = [...existing.entry.related];
        for (const link of entry.related) {
          if (!related.some(item => item.label === link.label)) related.push(link);
          if (!hasSource(existing.sources,link)) existing.sources.push(link);
        }
        existing.entry = {...existing.entry,related};
      }
    }
  }
  const labels = new Map<string, {name:string; saved:string; tie:string}>();
  for (const article of eligible) for (const e of article.xReading!.entries) {
    const id=article.xReading!.authorId, name=(e.observedName ?? (e.author || e.handle)).trim();
    if (!name) continue;
    const candidate={name,saved:instant(e.saved),tie:`${article.url}#${e.id}`}, old=labels.get(id);
    if (!old || ordinal(candidate.saved,old.saved)>0 || (candidate.saved===old.saved && ordinal(candidate.tie,old.tie)<0)) labels.set(id,candidate);
  }
  const authorUrl=(id:string)=>`/x/authors/${id}/`;
  const dayFormat = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit'});
  function card(article: Article, entry: XEntry, recorded?: XEntry['related']): XCard {
    const authorId=article.xReading!.authorId, time=instant(entry.published);
    const chars=Array.from(entry.body);
    const canonical = !article.meta.exclude && locations.get(entry.id);
    const published = canonical && instant(canonical.entry.published);
    const sources: XEntry['related'] = [];
    const unlinkedLabels = new Set<string>();
    const displayed = new Set<string>();
    const contextLinks = (recorded ?? entry.related).flatMap<XCard['contextLinks'][number]>(link=>{
      const normalized = relationLabel(link.label);
      const relation=/^(QUOTES|REPLY_TO): x:post:(\d+)$/.exec(normalized);
      const targetId=relation?.[2];
      const target=targetId ? locations.get(targetId) : undefined;
      const fallback = link.url.startsWith('/') && targetId && !target ? `https://x.com/i/status/${targetId}` : link.url;
      const url = target ? `${target.article.url}#x-post-${target.entry.id}` : fallback;
      if (recorded) {
        const source = verifiedSource(link.url,targetId) ? link : targetId ? {...link,url} : undefined;
        if (source && !hasSource(sources,source)) sources.push(source);
        if (!source && publicSourceLabel(link.label)) unlinkedLabels.add(link.label);
      }
      const legacy = /^(QUOTES|REPLY_TO): (https?:\/\/\S+)$/.exec(normalized);
      const legacyId = legacy ? statusId(legacy[2]!) : undefined;
      // A rewritten local link retains its relationship type in the daily reader.
      // Check the destination without treating it as an explicit relationship.
      const localLegacy = link.url.startsWith('/') && !targetId;
      if (localLegacy && (!recorded || !legacy || !verifiedSource(link.url,legacyId))) return [];
      const readerOnly = localLegacy || (recorded && !hasSource(entry.related,link));
      // Only the daily template skips duplicates. Archive links remain clickable.
      const duplicate = displayed.has(normalized) || (legacy && legacyId && (localLegacy || statusId(link.url) === legacyId) &&
        entry.related.some(other => relationLabel(other.label) === `${legacy[1]}: x:post:${legacyId}`));
      if (targetId) displayed.add(normalized);
      const kind = normalized.startsWith('QUOTES:') ? 'quote' : normalized.startsWith('REPLY_TO:') ? 'reply' : 'other';
      const label = kind === 'quote' ? '引用原帖' : kind === 'reply' ? '回复的原帖' : '相关来源';
      return [{kind, targetId:target?.entry.id, ...(targetId && !target ? {missing:true} : {}),
        ...(duplicate ? {duplicate:true} : {}), ...(readerOnly ? {readerOnly:true} : {}),
        label:label + (target ? '（已保存）' : '（查看来源）'), url}];
    });
    // Another eligible copy may already supply this label with a verified destination.
    for (const {label} of sources) unlinkedLabels.delete(label);
    return {...entry, related:recorded ? sources : entry.related, authorId, url:`${article.url}#x-post-${entry.id}`, authorUrl:authorIds.has(authorId) ? authorUrl(authorId) : '',
      ...(unlinkedLabels.size ? {unlinkedLabels:[...unlinkedLabels]} : {}),
      instant:time, timeLabel:time ? dateFormat.format(new Date(time)).replaceAll('/','-') : '原发日期未知',
      long:article.xReading!.kind==='ARTICLE' || chars.length>280, preview:chars.slice(0,280).join(''), contextLinks,
      readerUrl:published ? `/x/days/${dayFormat.format(new Date(published))}/?author=${authorId}#x-post-${entry.id}` : undefined,
    };
  }
  const cards=[...locations.values()].map(({article,entry,sources})=>card(article,entry,sources)).sort((a,b)=>-ordinal(a.instant,b.instant)||ordinal(a.id,b.id));
  const authorNames = [...authorIds].map(id => ({id, name:labels.get(id)?.name || id}));
  const authors=authorNames.map(({id,name})=>({id,name:authorNames.filter(a=>a.name===name).length>1 ? `${name} · ${id}` : name,url:authorUrl(id),count:cards.filter(c=>c.authorId===id).length})).sort((a,b)=>a.name.localeCompare(b.name,'zh')||ordinal(a.id,b.id));
  const {threads, links, collapse} = groupThreads(cards);
  // One hop only. Never traverse the unfiltered reading pages to resolve context.
  const targets = new Set(cards.flatMap(c=>c.contextLinks.map(link=>link.targetId)));
  const contexts: XDiscovery['contexts'] = {};
  for (const {id,author,authorId,body,source,timeLabel,status,media,context} of cards) {
    if (targets.has(id)) contexts[id] = {author,authorId,body,source,timeLabel,status,media,context};
  }
  const redirects:XDiscovery['redirects']=[];
  const feeds:XFeed[]=[];
  function addFeed(authorId:string, title:string, base:string, originals:XCard[], legacy:boolean) {
    const items=collapse(originals);
    const pages=Math.max(1,Math.ceil(items.length/20));
    const url=(i:number)=>i===0 ? base : `${base}page/${i+1}/`;
    for(let i=0;i<pages;i++)feeds.push({url:url(i),title,authorId,cards:items.slice(i*20,i*20+20),previous:i?url(i-1):'',next:i+1<pages?url(i+1):''});
    // Keep bookmarks for the former tail pages after grouping.
    if (legacy) for(let i=pages;i<Math.ceil(originals.length/20);i++) {
      redirects.push({from:url(i),to:pages===1 && base==='/x/' && cards.some(c=>c.instant) ? '/x/archive/' : url(pages-1)});
    }
  }
  addFeed('', 'X 阅读', '/x/', cards, true);
  for (const author of authors) {
    addFeed(author.id, `${author.name} · X 阅读`, author.url, cards.filter(c=>c.authorId===author.id), true);
  }
  addFeed('', 'X 长文', '/x/long/', cards.filter(c=>c.long), false);
  const reading:XDiscovery['reading']={};
  for (const article of all) reading[article.id]={cards:article.xReading!.entries.map(e=>({...card(article,e),thread:article.meta.exclude ? undefined : links.get(e.id)})),previous:'',next:''};
  for (const author of authors) {
    const daily=eligible.filter(a=>a.xReading!.authorId===author.id && a.xReading!.kind==='DAILY_COLLECTION').sort((a,b)=>ordinal(a.xReading!.date,b.xReading!.date)||ordinal(a.url,b.url));
    daily.forEach((a,i)=>{reading[a.id]!.previous=daily[i-1]?.url||'';reading[a.id]!.next=daily[i+1]?.url||'';});
  }
  const byDay = new Map<string,XCard[]>();
  const authorPosts: XDiscovery['authorPosts'] = {};
  for (const card of cards) {
    if (!card.instant) continue;
    const date = dayFormat.format(new Date(card.instant));
    byDay.set(date, [...byDay.get(date) ?? [], card]);
    // Author search uses the same visible, dated, deduplicated originals as the reader.
    const {id, authorId, timeLabel, body} = card;
    (authorPosts[authorId] ??= []).push({id,timeLabel,body});
  }
  const days: XDay[] = [...byDay].sort(([a],[b])=>ordinal(b,a)).map(([date,items])=>({date,url:`/x/days/${date}/`,cards:collapse(items),previous:'',next:''}));
  days.forEach((day,i)=>{day.previous=days[i+1]?.url || '';day.next=days[i-1]?.url || '';});
  const calendars: XDiscovery['calendars'] = {};
  for (const day of days) {
    for (const authorId of new Set(day.cards.map(c=>c.authorId))) {
      const posts = day.cards.filter(c=>c.authorId===authorId);
      const lead = posts.find(c=>c.thread || !c.contextLinks.some(link=>link.kind==='reply')) ?? posts[0]!;
      (calendars[authorId] ??= []).push({date:day.date, preview:Array.from(lead.preview).slice(0,24).join('')});
    }
  }
  return {authors,feeds,reading,days,threads,redirects,contexts,calendars,authorPosts};
}
