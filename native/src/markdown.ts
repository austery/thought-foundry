const blank = /^[ \t]*$/;
const fenceOpening = /^ {0,3}(\x60{3,}(?=[^\x60]*$)|~{3,})/;
const fenceClosing = /^ {0,3}(\x60{3,}|~{3,})[ \t]*$/;
const heading = /^ {0,3}#{1,6}(?:[ \t]|$)/;
const thematicBreak = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;

const blockTags = new Set([
  'address article aside base basefont blockquote body caption center col colgroup dd details dialog dir div dl dt',
  'fieldset figcaption figure footer form frame frameset h1 h2 h3 h4 h5 h6 head header hr html iframe legend',
  'li link main menu menuitem nav noframes ol optgroup option p param search section summary table tbody td',
  'tfoot th thead title tr track ul',
].join(' ').split(' '));

const rawTags = 'pre|script|style|textarea';
const rawTag = new RegExp('^<(' + rawTags + ')(?=[ \\t>]|$)', 'i');
const tagName = '[A-Za-z][A-Za-z0-9-]*';
const attribute = /[ \t]+[A-Za-z_:][A-Za-z0-9_.:-]*(?:[ \t]*=[ \t]*(?:"[^"]*"|'[^']*'|[^ \t"'=`<>]+))?/.source;
const completeTag = new RegExp(
  '^(?:</' + tagName + '[ \\t]*>|<(?!(?:' + rawTags + ')(?=[ \\t/>]|$))'
  + tagName + '(?:' + attribute + ')*[ \\t]*/?>)[ \\t]*$', 'i',
);
const delimitedHtml: ReadonlyArray<readonly [RegExp, RegExp]> = [
  [/^<!--/, /-->/],
  [/^<\?/, /\?>/],
  [/^<![A-Za-z]/, />/],
  [/^<!\[CDATA\[/, /\]\]>/],
];

// CommonMark HTML block types 1–5 end at a delimiter. Types 6–7 end at a blank line.
function htmlBlockEnd(line: string, inParagraph: boolean): RegExp | null | undefined {
  const tag = rawTag.exec(line);
  if (tag) return new RegExp('</' + tag[1] + '>', 'i');
  for (const [opening, closing] of delimitedHtml) {
    if (opening.test(line)) return closing;
  }
  const blockTag = /^<\/?([A-Za-z][A-Za-z0-9-]*)(?=[ \t>]|\/>|$)/.exec(line);
  if (blockTag && blockTags.has(blockTag[1]!.toLowerCase())) return null;
  if (!inParagraph && completeTag.test(line)) return null;
  return undefined;
}

type Container = { kind: 'quote' } | { kind: 'list'; indent: number; marker: string };

function expandIndent(line: string, column: number): string {
  return line.replace(/^[ \t]*\t[ \t]*/, whitespace => {
    let end = column;
    for (const char of whitespace) end += char === '\t' ? 4 - end % 4 : 1;
    return ' '.repeat(end - column);
  });
}

const quoteMarker = /^ {0,3}>/;
// Captions write a change of speaker as ">>". A nested quotation has a space: "> >".
const speakerChange = /^ {0,3}>>(?!>)/;
const underline = /^ {0,3}(?:=+|-+)[ \t]*$/;
const listMarker = /^ {0,3}([*+-]|\d{1,9}[.)])(?=[ \t]|$)/;

function readQuote(line: string, column: number): { line: string; column: number } | undefined {
  const marker = quoteMarker.exec(line)?.[0];
  if (marker === undefined) return undefined;
  column += marker.length;
  line = expandIndent(line.slice(marker.length), column);
  return line.startsWith(' ') ? { line: line.slice(1), column: column + 1 } : { line, column };
}

const labelPrefix = /^ {0,3}\[((?:\\[\[\]\\]|\\(?![\[\]\\])|[^[\]\\])*)\]:[ \t]*/u;
const angleDestination = /^<((?:\\[<>\\]|\\(?![<>\\])|[^<>\\])*)>/u;
const bareDestination = /^[^<\x00-\x20\x7f][^\x00-\x20\x7f]*/u;
const linkPrefix = /^(?:[A-Za-z][A-Za-z0-9+.-]*:|\/|\.\.?\/|#|\?)/;

function readDestination(source: string): { destination: string; tail: string } | undefined {
  const angle = angleDestination.exec(source);
  const token = angle?.[0] ?? bareDestination.exec(source)?.[0];
  if (token === undefined) return undefined;
  const tail = source.slice(token.length);
  if (angle) return { destination: angle[1]!, tail };

  let depth = 0;
  for (const [symbol] of token.matchAll(/\\[\\()]|[()]/g)) {
    if (symbol === '(') depth++;
    if (symbol === ')' && --depth < 0) return undefined;
  }
  return depth === 0 ? { destination: token, tail } : undefined;
}

function paragraphContinuation(original: string | undefined, indent: number): string | undefined {
  if (original === undefined) return undefined;
  const expanded = expandIndent(original, 0);
  if (!expanded.startsWith(' '.repeat(indent))) return undefined;
  const line = expanded.slice(indent);
  if (blank.test(line) || heading.test(line) || thematicBreak.test(line)
    || fenceOpening.test(line) || quoteMarker.test(line) || listMarker.test(line)
    || (!line.startsWith('    ') && htmlBlockEnd(line.replace(/^ {0,3}/, ''), true) !== undefined)) return undefined;
  return line.replace(/^ */, '');
}

function titleEnd(line: string, start: number, peek: (index: number) => string | undefined): number | undefined {
  const opening = line[0];
  if (opening !== '"' && opening !== "'" && opening !== '(') return undefined;
  const closing = opening === '(' ? ')' : opening;
  let index = start;
  for (let text: string | undefined = line.slice(1); text !== undefined; text = peek(index += 2)) {
    for (const match of text.matchAll(/\\[\\'"()]|['"()]/g)) {
      if (match[0] === closing) return blank.test(text.slice(match.index + 1)) ? index : undefined;
      if (opening === '(' && match[0] === '(') return undefined;
    }
  }
  return undefined;
}

function readDefinition(source: string, index: number, peek: (index: number) => string | undefined) {
  const destinationLine = source ? index : index + 2;
  const value = readDestination(source || peek(destinationLine) || '');
  if (!value) return undefined;
  const { destination, tail } = value;
  if (blank.test(tail)) {
    const title = peek(destinationLine + 2);
    const end = title === undefined ? undefined : titleEnd(title, destinationLine + 2, peek);
    return { destination, end: end ?? destinationLine };
  }
  if (!/^[ \t]/.test(tail)) return undefined;
  const end = titleEnd(tail.replace(/^[ \t]+/, ''), destinationLine, peek);
  return end === undefined ? undefined : { destination, end };
}

/**
 * Keep prose that Markdown would read as something else. Goldmark drops a paragraph
 * that looks like a link reference definition, and nests a ">>" paragraph in two quotations.
 */
export function escapeProse(body: string): string {
  const lines = body.split(/(\r\n|[\r\n])/);
  const containers: Container[] = [];
  let fence: string | undefined;
  let htmlEnd: RegExp | null | undefined;
  let paragraph: 'references' | 'text' | undefined;
  let changed = false;

  for (let index = 0; index < lines.length; index += 2) {
    const original = lines[index]!;
    // Not inside ">>>", which is a quotation three levels deep.
    const changesSpeaker = (rest: string): boolean => speakerChange.test(rest)
      && !original.slice(0, original.length - rest.trimStart().length).endsWith('>');
    let line = expandIndent(original, 0);
    let column = 0;
    let depth = 0;
    const inBlock = fence !== undefined || htmlEnd !== undefined;
    for (const container of containers) {
      const quote = container.kind === 'quote' && (inBlock || !changesSpeaker(line)) ? readQuote(line, column) : undefined;
      if (quote) {
        ({ line, column } = quote);
      } else if (container.kind === 'list' && (blank.test(line) || line.startsWith(' '.repeat(container.indent)))) {
        column += container.indent;
        line = line.slice(container.indent);
      } else {
        // A line without its container prefix can continue a paragraph, but not a code or HTML block.
        fence = undefined;
        htmlEnd = undefined;
        break;
      }
      depth++;
    }

    if (fence !== undefined) {
      const closing = fenceClosing.exec(line)?.[1];
      if (closing?.startsWith(fence)) fence = undefined;
      continue;
    }
    if (htmlEnd !== undefined) {
      if (htmlEnd === null ? blank.test(line) : htmlEnd.test(line)) htmlEnd = undefined;
      continue;
    }

    while (!changesSpeaker(line)) {
      const quote = readQuote(line, column);
      const marker = thematicBreak.test(line) ? null : listMarker.exec(line);
      if (quote) {
        containers.length = depth++;
        containers.push({ kind: 'quote' });
        ({ line, column } = quote);
      } else if (marker) {
        const rest = expandIndent(line.slice(marker[0].length), column + marker[0].length);
        const markerType = marker[1]!.slice(-1);
        const previous = containers[depth];
        const sibling = previous?.kind === 'list' && previous.marker === markerType;
        if (paragraph && !sibling && (blank.test(rest) || (/^\d/.test(marker[1]!) && parseInt(marker[1]!, 10) !== 1))) break;
        const spaces = /^ */.exec(rest)![0].length;
        const padding = spaces >= 1 && spaces <= 4 && !blank.test(rest) ? spaces : 1;
        const indent = marker[0].length + padding;
        containers.length = depth++;
        containers.push({ kind: 'list', indent, marker: markerType });
        column += indent;
        line = rest.slice(padding);
      } else {
        break;
      }
      paragraph = undefined;
    }

    if (changesSpeaker(line)) {
      const start = original.length - line.trimStart().length;
      // Each speaker starts a paragraph, and an underline below stays a rule.
      const before = depth === 0 && paragraph ? '\n' : '';
      const after = depth === 0 && underline.test(lines[index + 2] ?? '') ? '\n' : '';
      lines[index] = before + original.slice(0, start) + '\\' + original.slice(start) + after;
      containers.length = depth;
      paragraph = after ? undefined : 'text';
      changed = true;
      continue;
    }
    if (blank.test(line) || heading.test(line) || thematicBreak.test(line)
      || (paragraph === 'text' && depth === containers.length && /^ {0,3}=+[ \t]*$/.test(line))) {
      containers.length = depth;
      paragraph = undefined;
      continue;
    }
    if (line.startsWith('    ')) {
      if (paragraph) paragraph = 'text';
      continue;
    }
    const opening = fenceOpening.exec(line)?.[1];
    if (opening) {
      containers.length = depth;
      fence = opening;
      paragraph = undefined;
      continue;
    }
    htmlEnd = htmlBlockEnd(line.replace(/^ {0,3}/, ''), paragraph !== undefined);
    if (htmlEnd !== undefined) {
      containers.length = depth;
      if (htmlEnd?.test(line)) htmlEnd = undefined;
      paragraph = undefined;
      continue;
    }
    if (paragraph === 'text') continue;

    const reference = labelPrefix.exec(line);
    const label = reference?.[1]?.trim();
    if (!reference || !label || label.startsWith('^') || [...reference[1]!].length > 999) {
      paragraph = 'text';
      continue;
    }
    const peek = (next: number) => column === 0 || !containers.some(container => container.kind === 'quote')
      ? paragraphContinuation(lines[next], column)
      : undefined;
    const definition = readDefinition(line.slice(reference[0].length), index, peek);
    if (!definition) {
      paragraph = 'text';
      continue;
    }
    paragraph = 'references';
    const { destination, end } = definition;
    if (/^ {0,3}\[/.test(original)
      && (/^Speaker \d+$/i.test(label) || (/[^\x00-\x7f]/.test(destination) && !linkPrefix.test(destination)))) {
      const bracket = original.indexOf('[');
      lines[index] = original.slice(0, bracket) + '\\' + original.slice(bracket);
      changed = true;
    }
    index = end;
  }
  return changed ? lines.join('') : body;
}
