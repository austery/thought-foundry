# Reading experience acceptance

Date: 2026-09-26. Scope: the eight local tickets in
[the approved breakdown](../../.scratch/reading-experience/proposal.md), with
[the approval record](../../.scratch/reading-experience/approval.md).

## Decisions

- Keep the 993px desktop transition, a 700px article, a 56px gap and a 220px
  chapter column. Outer margins shrink between 993px and 1179px; the handoff's
  width arithmetic cannot simultaneously preserve its stated outer margins.
- Use 600-weight emphasis, Paper serif headings, Steel sans headings, and system
  CJK body fallbacks. Three-line X previews link to complete saved originals.
- Hugo remains the only Markdown renderer. The existing TypeScript restoration
  step derives navigation from the rendered article fragment. Hugo's Markdown
  heading tree does not describe raw HTML headings or headings inside source
  disclosures reliably: 55 real articles had different counts in the initial
  implementation. Both static and interactive navigation now share the same
  marked H2/H3 set outside disclosures. Cheerio, already pinned for tests, is a
  runtime dependency for this operation.
- Parse only the article fragment, preserving code-block whitespace and
  separating malformed source disclosures from reader tools and page chrome.
  No article content was edited. Existing source H1s remain source content.
- Markdown exports use SHA-256 of the source-relative path, so inserting another
  article cannot redirect an existing download to a different article.
- Source identity merging, search grouping, homepage redesign, and rewriting
  article headings remain outside this change.

## Ticket acceptance

| Ticket | Delivered behavior | Evidence |
| --- | --- | --- |
| 01 | Consolidated container/content/TOC style ownership, repaired metadata, scoped transitions, current-year footer | CSS ownership review; desktop/mobile screenshots; reduced-motion browser check |
| 02 | Four persisted themes, legacy preference migration, mixed typography and responsive reading measure | Eight widths; all four backgrounds; unavailable storage and system preference checks; 200% text; no-JS reading |
| 03 | Shared build-time and interactive outline, nested chapters, stable overlay geometry, focus and scroll behavior | `reading.test.ts`; real 7-section article; browser open/close, Escape, outside click, anchor, contained panel scroll and original expansion |
| 04 | Single header and metadata plate, header tags, sparse fields omitted, ISO display dates | `reading-experience.test.ts`; rendered screenshots; machine metadata retained |
| 05 | Full source Markdown copy/download, clipboard and fetch failure states, qualified original controls | Exact export-byte comparison for every post; stable-URL integration test; browser success and both failure modes |
| 06 | Dense X layout, non-heading times, shared status plus deviations, previews and canonical originals | `x-reader-render.test.ts`; all 40 saved X reading documents compared for literal text |
| 07 | Latest Toronto day at `/x/`, date/source/long filters, legacy archive and unknown dates retained | Toronto boundary/DST and 23-entry day fixture, including a long item beyond the former 20-item page; browser date/source/long checks |
| 08 | Unified source directory with separate X identities and counts, shared text filtering | Integration coverage, browser X links and text filtering; input-event fix includes pasted text |

The reported blank X preview was not reproduced as missing producer data.
Existing preview generation already passes its public-behavior tests. The final
rendering explicitly provides a three-line preview and a complete saved-original
link; no speculative producer repair was made.

## Validation

Toolchain: Node 22.19.0, pnpm 10.14.0, Hugo extended 0.165.0.
`pnpm check`, all 31 tests in `pnpm test`, and the full `pnpm build` passed.
The suite invokes real Hugo and covers preparation, rendering, search contracts,
release safety, source identity, navigation, and exports.

Fixed input: content commit `adf91fd2c9296d5d1d941291b96b55ee81d43a25`.
The content checkout remained clean; the root checkout's pre-existing gitlink
change was deliberately excluded from this task's commits.

Baseline site commit: `cd6fd629e`. After the fixed-corpus comparison, the
shared list filter was changed from the `keyup` event to `input`. The final build
and full test suite were rerun after that change.

- All 12,618 original routes remain. The candidate has 12,648 routes: 29 day
  views and the historical archive are additive.
- Preparation metadata for all 10,533 article records is deeply equal to the
  baseline, including sorting, taxonomy, visibility, and original metadata.
- All 10,486 post exports are byte-equal to their source Markdown.
- Compared normalized article body text excluding disclosure-control labels;
  all matched except the exact malformed-source correction below. All 40 X
  saved-original texts matched exactly.
- Pagefind body/meta/filter element counts remain equal per article. The full
  build indexes 10,526 pages and two filters, as before. Its unique-word count
  is 227,030 versus 227,031 in the baseline; rendered control labels changed,
  so index-byte equality is not asserted.
- A real browser search for `Harari` returned 23 matching articles; the first
  result resolved successfully. Saved-original and source navigation were also
  exercised. This is a search smoke check, not exhaustive ranking equivalence.

One deliberate rendering correction: `/content/notes/K59Kf7mjkiA/` ends with an
incomplete literal `</` in its source. The old document parser consumed these
characters at the next template boundary. Fragment isolation retains those two
characters and keeps subsequent entity metadata outside the original disclosure.
The source and downloadable Markdown are unchanged.

Chrome acceptance used 390, 768, 769, 820, 992, 993, 1180 and 1440px. There was
no horizontal overflow; article widths were respectively 350, 680, 680, 680,
680, 700, 700 and 700px. Headers measured 100.5px on mobile (two rows), 52px on
tablet, and 56px on desktop. Opening/closing the chapter panel preserved both
window scroll position and body geometry. Focus returned on close; scrolling
alone did not open the panel. No page script errors occurred in the main run.

Browser checks blocked external font requests deliberately to exercise local
fallbacks. Remote font availability and other browser engines were not tested.
200% text and reduced motion were exercised in Chrome. The native source
controls and in-article outline remained usable with JavaScript disabled.

Local logs, comparison scripts and screenshots are retained under
`.local-evidence/reading-experience/` (ignored, machine-local evidence).
Standards and specification reviewers independently cleared the implementation
and its final export/disclosure/date corrections. No merge or deployment is
part of this acceptance.

## PR #15 review follow-up

The review of `70a2d5a96` found behavior not established by the original
route-count and search-result-count checks. The following corrections preserve
the new design:

- Search resolves matched token locations against Pagefind's non-heading
  `article` anchors. Single-post matches expose a direct link; multiple matched
  posts are listed separately. A hit only in the collection header does not
  invent a post destination. Timestamp elements remain non-headings.
- Existing `#heading-N` URLs are resolved at runtime using the former complete
  H2/H3 ordering, including original disclosures and related-series headings.
  Ancestor disclosures open before positioning. Modern text IDs are unchanged.
  Compatibility runs independently of TOC availability and handles initial
  loading and subsequent hash changes. As in the former implementation, these
  generated legacy chapter links require JavaScript.
- Both `#x-post-ID` and `#x-post-heading-ID` now start at the same entry boundary.
  Shared header measurement accounts for enlarged text and wrapped navigation;
  compatibility scrolling also clears the header for former series-heading
  destinations outside the article body.
- Desktop chapter links now have the same 44px minimum as mobile links. This is
  an accepted usability suggestion; the ZIP's original explicit minimum was
  scoped to the mobile panel, while the ticket wording was broader.

Validation adds a real Pagefind index-and-query test (single post, multiple
posts, collection-only match, absent post anchors), bringing the suite to 32
passing tests. It runs the shipped search bundle with file-backed responses,
without mocking token locations or search results.

Chrome regression evidence includes the actual `Futu` query filtered to source
`858124064476479488`, whose result links to post `2100851823469088807`; the
Harari `#heading-1` bookmark and a subsequent hash change; a heading inside a
closed original; and an enlarged-text related-series bookmark. Both X anchor
formats clear the header at 390, 768, 769, 820, 992, 993, 1180, 1280 and 1440px,
at 100% and 200% text (36 combinations). Desktop minimum link height is 44px.

The fixed-corpus comparison against the original baseline was rerun after the
review fixes. All previous route, metadata, export-byte and
saved-X-text checks passed, with only the same documented malformed-source
correction. The subsequent change is confined to compatibility scrolling for
series headings. Logs and browser results use the `review-fix-*` prefix under
the existing local evidence directory.

Final follow-up output: `.native-build/run-1Q7U8G/public`. Type checks, all 32
tests, full build, the targeted regression browser script (including the series
heading), and the original general browser acceptance script passed on the
final production sources. Both standards and specification follow-up reviews
reported no verified remaining findings. Browser runs recorded no page errors.

## 2026-11-30 change

By owner decision, the site no longer generates the copy-full-text and
download-Markdown controls or the raw Markdown files at `/reader/*.md`. A local
full build on 2026-11-30 measured the exports at 504.6 MB (decimal) in 12,269
files, about 28% of the output.
The original-language toggle remains available on articles with original
disclosures.

## 2026-12-25 reading modes

An article with Chinese and English offers four modes: English folded (the
default, as before), Chinese only, both, English only. The buttons are above
the article; the chapter column, or the chapter bar on a phone, holds the same
choice while reading. Without a chapter column, the buttons themselves stay at the
top of the window. The browser remembers it (`reading-mode`).

- `finishReadingPage` marks the languages with attributes and hides nothing, so
  search and readers without JavaScript see the page as before.
- An original belongs to all blocks between it and the previous heading, rule or
  disclosure. Earlier blocks are left out while the passage has more than three
  Han characters per English word (plus five): published pairs have a median of
  1.4, and 98% are under 2.4. A single block may have four per word plus forty,
  because it can explain a term. Speaker labels do not count.
- A block that holds a heading, a disclosure or media, or a code block without
  Chinese, is never marked, so no mode hides a chapter target or a picture.
- English that appears only once, without a disclosure, stays visible in every
  mode. PureSubs writes `（未翻译）` alone in a paragraph above such a passage.
- An English original with no translation before it (none, only a speaker label,
  or English that repeats little of it, even with a term explained in Chinese) stays visible in every mode; "Chinese only" shows it folded.
- An article keeps the former folds and the expand-all button when its pairs
  are not reliable: an unclosed or nested original, a heading inside an
  original, an unstated language, or English originals for less than 80% of its
  Chinese text (counted in Han characters outside headings). An original is not
  English when most of its letters are not Latin, or when it has 12 or more words
  and at most 10% of them are common English words: some published labels say
  English over Norwegian, Spanish or Hindi.

Fixed input: content commit `75cecc7f`, site baseline `88b2228`. Of 4,511
articles with originals, 4,206 offer the modes and 305 keep the former control.
All 19,710 pages are equal to the baseline after removal of the new controls,
the new attributes and the former expand-all control. A short earlier Chinese
paragraph without an original can still count with the next pair, and "English
only" then hides it.

## 2026-12-28 speaker changes

Captions mark a change of speaker with `>>` at the start of a paragraph. Markdown
reads it as two nested quotations and drew two vertical lines. The owner chose one
thin line beside the paragraph and no sign in the text. `escapeProse` keeps
Markdown from reading the sign; `finishReadingPage` then removes it and marks the
turn with `data-turn`. Lines of raw HTML text become one block per turn. The forms
`**>>**:`, `**[>>]**:`, `` `>>` `` and `**>> Name:**` count as well. A sign
alone in its paragraph marks the next one, and `<br>` starts a line too. Side by
side, the English has no lines of its own when the Chinese above it shows at least
as many changes. `> quote`, `> > nested`, `>>>`, code, and `>>` inside a line do not change.

Fixed input: content commit `5693293c`, site baseline `e4e175ab`. Of 19,808
pages, 18,542 are byte-identical and 1,266 change; they hold 149,201 marked turns.
Headings and everything outside the article body are equal, and no article gains
or loses the reading modes. Apart from the signs, the text is equal in 1,253 of
them. In ten, a number that opened a turn (`>> 37. How long…`) was lost as a list
number and shows again. One note (`pZWPq_ZAmM4`) prefixes list items with `>>`;
they show as text lines. In two, only the `[>>]:` signs differ.

Known limits: two notes (`sC2GNDZbWq0`, `T626U7vTuso`) write `> >` with a space,
which is a real nested quotation and keeps two lines. In about 360 pages a `>>` in the
middle of a line (`Host: >> text`) stays visible, as before.
