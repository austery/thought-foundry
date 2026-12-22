# X original reader integration

## Contract and scope

Recognize PureSubs `x_source: x` exports at the reader boundary. Preserve source
Markdown bytes and existing public paths. Daily collections (`daily-literal-v1`)
render one anchored card per post; standalone POST/ARTICLE
(`original-literal-v1`) render one original. This does not generate summaries,
change ingestion, publish content, or enable subscriptions.

Keep the site navigation entry, theme support and Pagefind coverage. Since
2026-12-18, all three X export kinds stay out of the homepage feed. The daily
reader keeps its own controls and aligns with the article layout. See the
[homepage and reader measurements](home-pagination.md#2026-12-18-x-reader-and-homepage).

If every post in a daily collection also has a standalone export, X discovery
can link only to those standalone copies. The collection itself remains
available by direct URL and through search when eligible.

Derive display titles from author and collection/original date, retaining unknown dates as
unknown. Display original text literally, not as executable HTML. Keep source,
original time, save time, checks, media/context status and known gaps visible.
Decode only the producer's escaped literal fields; YAML author metadata remains
unchanged. Convert relative saved Markdown links into public X reading routes;
external sources remain HTTP(S) links. Unsupported export contracts fail the
build rather than silently dropping into the generic article renderer.

Non-X layout, exclusion, URL, date and taxonomy behavior remain unchanged.
Explicit unsupported layouts remain errors, including for X documents.
Author-specific browsing and subscription configuration are separate work.

## Local acceptance — 2026-09-13

- Baseline site commit: `e90912f9f`.
- Fixed content submodule: `b1ad569c14c893e7d1d98f99ae4458131ac710a3`.
- Both builds include the same additional real TJ daily export in a private
  staged source tree, not in this code commit. Its SHA-256 is
  `c56db5456733de6086c9535eedc55b4919baec691c890087efc2f8922d776762`.
- Node 22.19.0, pinned pnpm dependencies and Hugo extended 0.165.0.
- Type check and 14 native tests pass, including real Hugo rendering, literal
  HTML safety, excluded pages, standalone attribution and relative links.
- Full Hugo/URL restoration: baseline and candidate each have 12,135 HTML
  routes; no added/removed routes. Exactly two HTML files differ: homepage and
  the TJ X page. All other HTML files are byte-identical.
- All four real saved originals match rendered body, source URL and original
  publication time exactly. No provider calls or production writes were made.
- Edge: actual author search finds the collection; desktop dark theme and
  390px light theme are readable, with no horizontal overflow. Existing source
  and quote links retain their targets. This is local browser acceptance,
  not public deployment acceptance.
- Independent standards/spec reviews found an author-name double-decoding issue
  and unsupported-layout bypass. Both were corrected; attribution regression
  passes. The X wrapper also uses a div inside the site's existing main landmark.

Private full-build evidence is under `/tmp/tf-x-acceptance/` on the execution
host. Source records stay in PureSubs' private verification directory. These
paths are local evidence, not durable CI artifacts.

## Release boundary

This site-code PR must be reviewed and merged before publishing the approved TJ
Markdown to the separate content repository. The site deployment already reads
that repository on its schedule. No content submodule, production database,
provider budget or deployment setting is changed here. After site merge and
content publication, verify the public page and search result independently.

## Copilot feedback follow-up

Reviewed all three inline comments and two suppressed comments on `669e24513`.
Accepted the fake unknown-date timestamp, misleading layout diagnostic, index
link normalization and impossible-day validation findings. Unknown X dates now
have an empty sort key (after known dates in descending lists), no datetime
attribute, and no invented page-context timestamp.

The producer already entity-escapes braces, so a failure from conforming current
exports was not established. Nevertheless, the reader accepted raw braces and
unnecessarily ran legacy template preprocessing on an unused body. X pages now
bypass both Liquid and shortcode preprocessing entirely. A real-Hugo regression
covers malformed raw Liquid syntax while preserving its literal output.

Type check and all 15 tests pass, covering the above boundaries. No production
capture, content publication or merge is included in this follow-up.
The fixed-content full Hugo/URL-restoration rebuild produced 12,135 HTML files,
all byte-identical to the pre-feedback candidate for this corpus. Pagefind was
not rerun because its rendered HTML input is unchanged; boundary changes are
covered by the expanded synthetic integration fixture.

## Daily reader appearance (2026-12-18)

The daily reader uses the same site brand, navigation, search form, theme
switcher, typography and palette as the homepage. Keep reading filters and
bookmarks within the reader. The sticky tabs sit below the site header on
desktop and at the top when the mobile header scrolls away.

Compared with f85259617 on content 7b1824612 using Hugo 0.170.1 and Pagefind
1.5.2. Of 19,415 HTML files, only /x/ and 660 dated reader pages changed.
The route manifest and discovery data matched. Both builds indexed 15,083
pages with identical fragment filenames.

Local Chromium checks covered widths from 320 to 1440 px (eight sizes).
Header heights matched home throughout. At 390 and 1440 px, switching all
four themes, saving and removing a bookmark, returning to daily reading
and submitting a search worked. The desktop tabs started at y=56 after
scrolling. The mobile tabs started at y=0. The browser checks loaded the
final CSS directly after a spacing adjustment for bookmarks and mobile posts.

The owner chose compact disclosure spacing with the shared header and colors.
Loading the shared metadata panel styles initially increased the first visible
post from 267 to 312 px. Chromium with the corrected reader stylesheet restored
the post to 267 px, its source disclosure to 21 px and the date picker to
37 px at desktop width. Compared with the original reader, date, source and
thread disclosures matched in top margin, left and bottom padding and left
border width, open and closed, at 390 and 1440 px.

## Author reading room (2026-12-21)

### Approved reading behavior

Use the existing daily X reader, site header, themes, search and author
archives. On desktop and mobile, select an author and date and read the full
saved text. Keep originals first, group older discussions with new replies
next, and put isolated replies last in the Reading tab. All retains activity
order. A date without activity for the chosen author offers their latest
dated entry. Author date navigation skips days without posts.

Keep the author's installments in a single column in both modes. “只看作者”
hides context in place. “带上下文” shows the directly quoted text or the
known question with its own attribution and source. Do not infer a reply
from a quote, a mention or the order of posts. Retain branches, identify
missing context and do not repeat a quoted body in one sequence. Keep
literal source text, times, original links and coverage caveats accessible.
Do not add summaries, inferred views, engagement totals or third-party
conversation captures.

Read and bookmark each installment independently. Marking a day read applies
only to visible groups and their posts dated that day in Toronto. Show an
unread addition when the root is read and a saved follow-up is unread.
Retain the existing browser storage format, legacy anchors and original
search destinations. Searching an author's words should reach the matching
post directly, including literal Chinese text spanning search tokens.

### Data and verification

Only the canonical, visible exports can supply daily posts, calendars,
context or author results. The site never reads a private report or receipt.
The same dated posts generate a disposable search file per author under
`/x/authors/<id>/posts.json`. Only string ID, Toronto time label and original
body are needed. Do not copy context text into the quoting author's index.
Fetch only on search input. Global search remains Pagefind, including its
author filter and original post fragments. Unknown dates stay in the archive.

For a fixed-content comparison run `pnpm check`, `pnpm test`, `pnpm build`
and `pnpm preview`. Compare route manifests, original text and source URLs,
Pagefind fragments and the exact eligible set in the author files. Verify:

- On the November 4, 2026 MacroMargin comment, switching modes hides and
  restores the November 3 quote without moving to another page.
- From either December 9 or 10, the dot-plot post and the next day's
  short-link reply occur once each. Mark the earlier day read, check that
  the later post stays unread, bookmark it, and return from saved items.
- Search for a literal Chinese substring and for the reply's short link.
  Check keyboard focus, direct entry, return position, an unavailable
  author index, and slow results after changing author. Clear the query
  before a request fails, then verify the next query retries immediately.
- Open a dated author link on a day with no posts from that author. Check
  the latest active date and mode. On a shared day, follow a parent link,
  change author and mode, then go back and forward. The URL, profile,
  visible posts, date links and search scope must agree.
- Check a legacy URL-only quote or reply. Keep a link without asserting
  that the original is missing. Check a reply with a relationship present
  only in a daily export. Its disclosure must retain the source URL.
- On a narrow phone and a desktop, check overflow, all four site themes,
  missing context, long literal text and the no-script reading path.
