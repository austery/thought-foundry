import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createXDiscovery} from '../src/x-discovery.js';
import type {Article} from '../src/model.js';
import type {XEntry} from '../src/x-reading.js';
function article(id:string,authorId='99',kind='POST',extra:Partial<XEntry>={},exclude=false):Article {
 const entry:XEntry={id,author:'Author',handle:'author',published:'2026-09-19T04:00:00Z',saved:'2026-09-20T00:00:00Z',source:`https://x.com/author/status/${id}`,status:'UNVERIFIED',media:'NOT_ARCHIVED',context:'PARTIAL',body:`Body ${id}`,gaps:'Missing context',related:[],...extra};
 return {id:`a${id}`,source:`content/clippings/x/${id}.md`,url:`/content/clippings/x/${id}/`,date:'2026-09-19',dateLabel:'2026-09-19',meta:{exclude},body:'',kind:'clippings',layout:'x-original',links:{tags:[],speakers:[],categories:[],projects:[],areas:[]},speakerLink:'',related:[],xReading:{authorId,author:entry.author,kind,date:'2026-09-19',entries:[entry]}};
}
function reply(id:string, parent:string, extra:Partial<XEntry>={}, author='99') {
 return article(id,author,'POST',{related:[{label:`REPLY_TO: x:post:${parent}`,url:`https://x.com/i/status/${parent}`}],...extra});
}

test('group before pagination and enter a cross-day thread at the selected reply',()=>{
 const first=reply('10','9',{published:'2026-09-17T14:00:00Z'});
 const middle=reply('11','10',{published:'2026-09-18T14:00:00Z',body:'文'.repeat(300)});
 const latest=reply('12','11',{published:'2026-09-20T14:00:00Z'});
 const rest=Array.from({length:19},(_,i)=>article(String(100+i)));
 const d=createXDiscovery([middle, latest, ...rest, first]);
 const feed=d.feeds[0]!;
 assert.equal(feed.cards.length,20);
 assert.equal(feed.next,'');
 assert.equal(feed.cards[0]!.id,'10');
 assert.equal(feed.cards[0]!.thread?.count,3);
 assert.equal(feed.cards[0]!.long,true);
 assert.equal(d.feeds.find(f=>f.url==='/x/long/')!.cards[0]!.id,'11');
 assert.deepEqual(d.redirects,[{from:'/x/page/2/',to:'/x/archive/'},{from:'/x/authors/99/page/2/',to:'/x/authors/99/'}]);
 assert.equal(d.authors[0]!.count,22);
 const thread=d.threads[0]!;
 assert.equal(thread.missingParent,true);
 assert.deepEqual(thread.cards.map(c=>c.id),['10','11','12']);
 assert.equal(d.days[0]!.cards[0]!.thread?.url,'/x/threads/10/#x-post-12');
 assert.equal(d.reading.a11!.cards[0]!.thread?.url,'/x/threads/10/#x-post-11');
 assert.equal(d.reading.a11!.cards[0]!.url,'/content/clippings/x/11/#x-post-11');
});

test('keep sibling branches separate and use visible daily evidence on duplicate originals',()=>{
 const daily=reply('2','1');
 daily.id='daily'; daily.url='/daily/'; daily.xReading!.kind='DAILY_COLLECTION';
 const duplicate=article('2');
 const sibling=reply('3','1',{related:[{label:'REPLIES_TO: x:post:1',url:'https://x.com/i/status/1'}]});
 const d=createXDiscovery([sibling,reply('4','2'),article('1'),daily,duplicate]);
 const cards=d.threads[0]!.cards;
 assert.deepEqual(cards.map(c=>c.id),['1','2','4','3']);
 assert.deepEqual(cards[0]!.replies,['2','3']);
 assert.equal(cards[1]!.branch,1);
 assert.equal(cards[3]!.branch,2);
 assert.equal(cards[3]!.parent,'1');
 assert.equal(cards[1]!.url,'/content/clippings/x/2/#x-post-2');
});

test('ignore quotes, hidden parents, other speakers, conflicting targets and cycles',()=>{
 const other=reply('3','1',{},'88');
 const hidden=article('2','99','POST',{},true);
 const conflict=reply('7','1',{related:['1','3'].map(id=>({label:`REPLY_TO: x:post:${id}`,url:'https://x.com/'}))});
 const quote=article('9','99','POST',{related:[{label:'QUOTES: x:post:1',url:'https://x.com/'}]});
 const d=createXDiscovery([article('1'),hidden,other,reply('4','2'),reply('5','6'),reply('6','5'),conflict,reply('8','7'),quote]);
 assert.deepEqual(d.threads,[]);
 assert.equal(d.feeds[0]!.cards.length,8);
 assert.equal(d.reading.a2!.cards[0]!.thread,undefined);
});

test('feeds paginate, isolate authors, retain unknown dates and exclude hidden material',()=>{
 const all=Array.from({length:22},(_,i)=>article(String(100+i)));
 all.push(article('900','88'),article('901','99','POST',{published:'unknown'}),article('902','99','POST',{},true));
 const d=createXDiscovery(all);assert.equal(d.feeds[0]!.cards.length,20);assert.equal(d.feeds[0]!.next,'/x/page/2/');
 const author=d.feeds.filter(f=>f.authorId==='99');assert.equal(author.flatMap(f=>f.cards).length,23);assert.equal(author.at(-1)!.cards.at(-1)!.id,'901');
 assert.equal(d.authors.find(a=>a.id==='99')!.count,23);assert.ok(!JSON.stringify(d.feeds).includes('902'));
 assert.equal(d.reading.a902!.cards[0]!.body,'Body 902');
});
test('duplicate locations select standalone; conflicts fail; renamed labels do not rewrite originals',()=>{
 const daily=article('1','99','DAILY_COLLECTION');daily.id='daily';daily.url='/daily/';
 const standalone=article('1','99','POST',{author:'New name',saved:'2026-09-21T00:00:00Z'});
 const d=createXDiscovery([daily,standalone]);assert.equal(d.feeds[0]!.cards.length,1);assert.equal(d.feeds[0]!.cards[0]!.url,'/content/clippings/x/1/#x-post-1');assert.equal(d.authors[0]!.name,'New name');assert.equal(d.reading.daily!.cards[0]!.author,'Author');
 assert.throws(()=>createXDiscovery([daily,article('1','99','POST',{body:'different'})]),/Conflicting X post/);
 assert.throws(()=>createXDiscovery([daily,article('1','88')]),/Conflicting X post/);
});
test('context uses eligible local identities, preserves external fallback, and previews Unicode',()=>{
 const source=article('1','99','POST',{body:'😀'.repeat(281),related:[{label:'QUOTES: x:post:2',url:'https://x.com/i/status/2'},{label:'REPLIES_TO: x:post:3',url:'/content/clippings/x/3/#x-post-3'}]});
 const d=createXDiscovery([source,article('2'),article('3','99','POST',{},true)]);const card=d.reading.a1!.cards[0]!;
 assert.equal(Array.from(card.preview).length,280);assert.equal(card.long,true);assert.equal(card.contextLinks[0]!.url,'/content/clippings/x/2/#x-post-2');assert.equal(card.contextLinks[1]!.url,'https://x.com/i/status/3');
 assert.match(card.timeLabel,/2026-09-19/);
 const hiddenAuthor=article('4','77','POST',{},true);
 source.xReading!.entries[0]!.related.push({label:'UNKNOWN',url:hiddenAuthor.url},{label:'UNKNOWN',url:'https://example.org/context'});
 const safe=createXDiscovery([source,hiddenAuthor]);
 assert.equal(safe.reading.a4!.cards[0]!.authorUrl,'');
 assert.ok(safe.reading.a1!.cards[0]!.contextLinks.every(link=>link.url!==hiddenAuthor.url));
 assert.ok(safe.reading.a1!.cards[0]!.contextLinks.some(link=>link.url==='https://example.org/context'));
 assert.equal(safe.days[0]!.cards[0]!.related.some(link=>link.url===hiddenAuthor.url),false);
 assert.equal(d.days[0]!.cards[0]!.related[1]!.url,'https://x.com/i/status/3');
});
test('daily navigation remains within eligible same-author collections',()=>{
 const older=article('1','99','DAILY_COLLECTION');older.xReading!.date='2026-09-18';
 const newer=article('2','99','DAILY_COLLECTION');const other=article('3','88','DAILY_COLLECTION');
 const d=createXDiscovery([newer,other,older]);assert.equal(d.reading.a1!.next,newer.url);assert.equal(d.reading.a2!.previous,older.url);assert.equal(d.reading.a3!.previous,'');
});

test('the daily reader uses one eligible hop, even with quotes, duplicates and conflicting reply links',()=>{
 const quote = (id:string)=>({label:`QUOTES: x:post:${id}`,url:`https://x.com/i/status/${id}`});
 const hidden = article('8','88','POST',{body:'Hidden quote'},true);
 const root = article('1','99','POST',{related:[quote('2'),quote('8')]});
 const cited = article('2','88','POST',{related:[quote('1')],body:'<literal> & text'});
 const daily = article('2','88','DAILY_COLLECTION',{body:'<literal> & text'});
 daily.id = 'duplicate';
 const conflict = reply('4','1',{related:['1','2'].map(id=>({label:`REPLY_TO: x:post:${id}`,url:'https://x.com/'}))});
 const d = createXDiscovery([root,cited,daily,reply('3','2'),conflict,hidden]);
 const cards=d.days[0]!.cards;
 assert.equal(cards.length,4);
 assert.equal(cards.find(c=>c.id==='1')!.contextLinks[0]!.kind,'quote');
 assert.equal(cards.find(c=>c.id==='1')!.contextLinks[0]!.targetId,'2');
 assert.equal(cards.find(c=>c.id==='1')!.contextLinks[1]!.targetId,undefined);
 assert.equal(cards.find(c=>c.id==='3')!.contextLinks[0]!.kind,'reply');
 assert.equal(cards.find(c=>c.id==='4')!.ambiguousReply,true);
 assert.equal(d.contexts['2']!.body,'<literal> & text');
 assert.ok(!('contextLinks' in d.contexts['2']!));
 assert.ok(!JSON.stringify(d.contexts).includes('Hidden quote'));
 assert.deepEqual(d.authorPosts['88'],[{id:'2', timeLabel:'2026-09-19 00:00',body:'<literal> & text'}]);
 assert.ok(!JSON.stringify(d.authorPosts['99']).includes('<literal>'));
 assert.ok(!JSON.stringify(d.authorPosts).includes('Hidden quote'));
 assert.equal(d.reading.a8!.cards[0]!.readerUrl,undefined);
 assert.equal(d.reading.a3!.cards[0]!.readerUrl,'/x/days/2026-09-19/?author=99#x-post-3');
 assert.equal(d.threads.length,0);
});

test('author dates and previews come from visible Toronto activity, not save time or other authors',()=>{
 const root = article('1','99','POST',{published:'2026-09-19T03:59:00Z'});
 const addition = reply('2','1',{published:'2026-09-20T04:00:00Z'});
 const d=createXDiscovery([root,addition,article('3','88'),article('4','99','POST',{},true),article('5','99','POST',{published:'unknown'})]);
 assert.deepEqual(d.calendars['99']!.map(day=>[day.date,day.preview]),[['2026-09-20','Body 2'],['2026-09-18','Body 1']]);
 assert.equal(d.reading.a5!.cards[0]!.readerUrl,undefined);
 assert.deepEqual(d.authorPosts['99']!.map(p=>p.id),['2','1']);
 assert.equal(d.reading.a1!.cards[0]!.readerUrl,'/x/days/2026-09-18/?author=99#x-post-1');
});

test('URL-only quote labels survive without inferring a local identity from a link',()=>{
 const url='https://x.com/author/status/1';
 const d=createXDiscovery([article('1'),article('2','99','POST',{related:[{label:'QUOTES: '+url,url}]})]);
 assert.deepEqual(d.reading.a2!.cards[0]!.contextLinks,[{kind:'quote',label:'引用原帖（查看来源）',targetId:undefined,url}]);
 assert.deepEqual(d.contexts,{});
 assert.deepEqual(d.threads,[]);
});
test('a saved legacy reply has a type but cannot create a parent or reveal an excluded path',()=>{
 const visible=article('1'), hidden=article('3','99','POST',{},true);
 const link={label:'REPLIES_TO: https://x.com/i/web/status/1',url:visible.url+'#x-post-1'};
 const source=article('2','99','POST',{related:[link,{label:'QUOTES: https://x.com/i/status/3',url:hidden.url}]});
 const d=createXDiscovery([visible,source,hidden]);
 const card=d.days[0]!.cards.find(c=>c.id==='2')!;
 assert.deepEqual(card.related,[link]);
 assert.deepEqual(card.contextLinks.map(l=>[l.kind,l.url,l.targetId,l.missing]),[['reply',link.url,undefined,undefined]]);
 assert.deepEqual(d.threads,[]);
 assert.deepEqual(d.contexts,{});
 assert.deepEqual(d.reading.a2!.cards[0]!.contextLinks,[]);
});
test('the daily reader collapses status aliases only for the matching explicit relation',()=>{
 const legacy=(url:string)=>({label:'QUOTES: '+url,url});
 const source=article('2','99','POST',{related:[
   legacy('https://x.com/i/web/status/1?s=20'),
   {label:'QUOTES: x:post:1',url:'https://x.com/i/status/1'},
   legacy('https://twitter.com/i/web/status/9'),
   legacy('https://example.com/i/web/status/1'),
 ]});
 const d=createXDiscovery([article('1'),source]);
 const card=d.days[0]!.cards.find(c=>c.id==='2')!;
 assert.deepEqual(card.contextLinks.map(l=>!!l.duplicate),[true,false,false,false]);
 assert.equal(card.related.length,4);
 assert.deepEqual(d.threads,[]);
});
test('disclosures retain verified paths without using local URLs as relationship evidence',()=>{
 const daily=article('1','99','DAILY_COLLECTION');
 daily.id='daily';daily.url='/daily/';
 const excluded=article('1','99','POST',{},true);
 excluded.id='excluded';excluded.url='/excluded/';
 const links=[
   {label:'LINKS_TO: original',url:'/daily/#x-post-1'},
   {label:'LINKS_TO: unknown',url:'/daily/#x-post-9'},
   {label:'QUOTES: x:post:1',url:'/excluded/#x-post-1'},
 ];
 const source=article('2','99','POST',{related:links});
 const d=createXDiscovery([daily,article('1'),excluded,source]);
 const card=d.days[0]!.cards.find(c=>c.id==='2')!;
 assert.deepEqual(card.related,[links[0],{label:'QUOTES: x:post:1',url:'/content/clippings/x/1/#x-post-1'}]);
 assert.deepEqual(card.contextLinks.map(l=>l.kind),['quote']);
 assert.deepEqual(d.threads,[]);
 assert.deepEqual(source.xReading!.entries[0]!.related,links);
 const overlap=article('3','99','POST',{related:[links[2]!,card.related[1]!]});
 const merged=createXDiscovery([article('1'),excluded,overlap]).days[0]!.cards.find(c=>c.id==='3')!;
 assert.deepEqual(merged.related,[card.related[1]]);
 assert.ok(!JSON.stringify(merged).includes('/excluded/'));
});
test('unavailable local sources keep public labels without adding links or reply edges',()=>{
 const hidden=article('3','99','POST',{},true);
 const url=hidden.url+'#x-post-3';
 const label='REPLY_TO: https://x.com/i/status/3';
 const original=article('2','99','POST',{related:[
   {label,url},{label,url:'/missing/'},{label:'LINKS_TO: x:post:19',url},
   {label:'LINKS_TO: '+url,url},{label:'LINKS_TO: private.md',url},
   {label:'LINKS_TO: https://austery.github.io'+url,url},
   {label:'LINKS_TO: https://example.org/?next='+url,url},
   {label:'LINKS_TO: https://example.org/?next='+encodeURIComponent(url),url},
   {label:'LINKS_TO: https://example.org/report?a=1&b=2',url},
 ]});
 const d=createXDiscovery([original,hidden]);
 const card=d.days[0]!.cards[0]!;
 assert.deepEqual(card.unlinkedLabels,[label,'LINKS_TO: x:post:19','LINKS_TO: https://example.org/report?a=1&b=2']);
 assert.deepEqual(card.related,[]);
 assert.deepEqual(card.contextLinks,[]);
 assert.deepEqual(d.threads,[]);
 assert.deepEqual(d.contexts,{});
 assert.ok(!JSON.stringify(d.days).includes(hidden.url));
 assert.equal(d.reading.a2!.cards[0]!.unlinkedLabels,undefined);
 const copy=article('2','99','DAILY_COLLECTION',{related:[{label,url:'https://x.com/i/status/3'}]});
 copy.id='copy'; copy.url='/copy/';
 const merged=createXDiscovery([copy,original,hidden]).days[0]!.cards[0]!;
 assert.deepEqual(merged.unlinkedLabels,['LINKS_TO: x:post:19','LINKS_TO: https://example.org/report?a=1&b=2']);
 assert.deepEqual(merged.related,copy.xReading!.entries[0]!.related);
});
test('archive references follow original labels across copies while disclosures keep every distinct source',()=>{
 const link=(name:string,handle:string)=>({label:name+': x:post:9',url:'https://x.com/'+handle+'/status/9'});
 const first=link('REPLY_TO','i'), alternate=link('REPLY_TO','alternate'), alias=link('REPLIES_TO','author');
 const original=article('1','99','POST',{related:[first]});
 const daily=article('1','99','DAILY_COLLECTION',{related:[alternate,alias]});
 daily.id='copy'; daily.url='/copy/';
 const d=createXDiscovery([daily,original]);
 const card=d.feeds[0]!.cards[0]!;
 assert.deepEqual(card.contextLinks.filter(l=>!l.readerOnly).map(l=>l.url),[first.url,alias.url]);
 assert.deepEqual(d.days[0]!.cards[0]!.related,[first,alternate,alias]);
 assert.deepEqual(d.reading.copy!.cards[0]!.contextLinks.map(l=>l.url),[alternate.url,alias.url]);
 assert.deepEqual(d.reading.a1!.cards[0]!.contextLinks.map(l=>l.url),[first.url]);
 assert.deepEqual(d.threads,[]);
});
test('missing observed names never replace known labels and equal names stay distinguishable',()=>{
 const known=article('1','99','POST',{author:'Same name',observedName:'Same name'});
 const unnamed=article('2','99','POST',{author:'99',observedName:'',saved:'2026-09-23T00:00:00Z'});
 const other=article('3','88','POST',{author:'Same name',observedName:'Same name'});
 const d=createXDiscovery([known,unnamed,other]);
 assert.deepEqual(new Set(d.authors.map(a=>a.name)),new Set(['Same name · 99','Same name · 88']));
 const fallback=createXDiscovery([unnamed]);assert.equal(fallback.authors[0]!.name,'99');
 assert.equal(fallback.feeds[0]!.cards[0]!.authorUrl,'/x/authors/99/');
});

test('day discovery uses Toronto dates, spans legacy pages, and keeps unknown dates reachable',()=>{
 const cards=Array.from({length:23},(_,i)=>article(String(i+1),'99','POST',{published:'2026-09-20T04:30:00Z',body:i===22?'😀'.repeat(281):'Short'}));
 cards.push(article('90','88','POST',{published:'2026-09-20T03:59:00Z'}));
 cards.push(article('91','88','POST',{published:'invalid'}));
 cards.push(article('92','88','POST',{published:'2026-09-21T04:00:00Z'},true));
 const discovery=createXDiscovery(cards);
 assert.deepEqual(discovery.days.map(day=>day.date),['2026-09-20','2026-09-19']);
 assert.equal(discovery.days[0]!.cards.length,23);
 assert.equal(discovery.days[0]!.cards.filter(card=>card.long).length,1);
 assert.equal(discovery.days[0]!.previous,'/x/days/2026-09-19/');
 assert.equal(discovery.days[1]!.next,'/x/days/2026-09-20/');
 assert.ok(discovery.feeds.some(feed=>feed.cards.some(card=>card.id==='91')));
 assert.ok(!discovery.days.some(day=>day.cards.some(card=>['91','92'].includes(card.id))));
 const dst=createXDiscovery([article('1','99','POST',{published:'2026-11-01T05:30:00Z'}),article('2','99','POST',{published:'2026-11-01T06:30:00Z'})]);
 assert.equal(dst.days.length,1);assert.equal(dst.days[0]!.cards.length,2);
});
