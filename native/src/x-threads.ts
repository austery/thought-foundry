import { ordinal } from './model.js';
import type { XCard } from './x-discovery.js';

export interface ThreadLink {
  root: string;
  count: number;
  url: string;
  updated: string;
}
export interface XThread {
  url: string;
  cards: XCard[];
  missingParent: boolean;
}

function replyIds(card: XCard): string[] {
  const ids = card.related.flatMap(link => {
    const id = /^(?:REPLY_TO|REPLIES_TO): x:post:(\d+)$/.exec(link.label)?.[1];
    return id ? [id] : [];
  });
  return [...new Set(ids)];
}

// Input is canonical, visible and ordered by descending activity.
export function groupThreads(cards: XCard[]) {
  const byId = new Map(cards.map(card => [card.id, card]));
  const parents = new Map<string, string>();
  const children = new Map<string, XCard[]>();
  const ambiguous = new Set(cards.filter(card => replyIds(card).length > 1).map(card => card.id));
  for (const card of cards) {
    const [id] = replyIds(card);
    if (!id || ambiguous.has(card.id) || ambiguous.has(id)) continue;
    const parent = byId.get(id);
    if (!parent || parent.authorId !== card.authorId) continue;
    parents.set(card.id, id);
    const replies = children.get(id) ?? [];
    replies.push(card);
    children.set(id, replies);
  }

  const threads: XThread[] = [];
  const links = new Map<string, ThreadLink>();
  // A cycle has no root. Its whole component stays in the ordinary feed.
  for (const root of cards) {
    if (parents.has(root.id) || !children.has(root.id)) continue;
    const url = `/x/threads/${root.id}/`;
    const ordered: XCard[] = [];
    const stack: {card:XCard; branch?:number}[] = [{card:root}];
    let latest = root;
    while (stack.length) {
      const {card,branch} = stack.pop()!;
      if (card.instant > latest.instant) latest = card;
      const replies = children.get(card.id) ?? [];
      replies.sort((a,b) => ordinal(a.instant,b.instant) || ordinal(a.id,b.id));
      const parent = parents.get(card.id);
      ordered.push({...card, parent, branch, replies:replies.map(reply => reply.id)});
      for (let i = replies.length - 1; i >= 0; i--) stack.push({card:replies[i]!, branch:replies.length > 1 ? i+1 : undefined});
    }
    const missingParent = replyIds(root).some(id => !byId.has(id));
    threads.push({url, cards:ordered, missingParent});
    for (const card of ordered) links.set(card.id, {
      root:root.id, url:`${url}#x-post-${card.id}`, count:ordered.length, updated:latest.timeLabel,
    });
  }

  // The newest member sets list position. Keep the in-scope lead for dated activity.
  function collapse(items: XCard[]): XCard[] {
    const groups = new Map<string, XCard>();
    for (const card of items) {
      const link = links.get(card.id);
      if (!link) {
        groups.set(card.id, ambiguous.has(card.id) ? {...card, ambiguousReply:true} : card);
        continue;
      }
      const previous = groups.get(link.root);
      const lead = card.id === link.root ? card : previous ?? card;
      groups.set(link.root, {...lead, thread:links.get(lead.id), long:card.long || !!previous?.long});
    }
    return [...groups.values()];
  }
  return {threads, links, collapse};
}
