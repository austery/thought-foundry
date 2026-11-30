import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeProseReferenceDefinitions } from '../src/markdown.js';

const speaker = '[Speaker 0]: 你每天都得醒来，你必须去赚钱。';
const escaped = '\\' + speaker;

test('escapes speaker definitions at the body start and at later block boundaries', () => {
  const before = [speaker, '', speaker, '## Heading', speaker, ' * * *', speaker].join('\n');
  const after = [escaped, '', escaped, '## Heading', escaped, ' * * *', escaped].join('\n');
  assert.equal(escapeProseReferenceDefinitions(before), after);
  assert.equal(escapeProseReferenceDefinitions(after), after);
});

test('recognizes consecutive definitions and checks labels and destinations', () => {
  const links = [
    '[ref]: https://example.com/x "Title"',
    '[local]: ./x',
    '[docs]: /docs/a',
    '[relative]: ../中文',
    '[angle]: <https://example.com/中文 路径>',
    '[custom]: web+name-1.2:中文',
    '[fragment]: #中文',
    '[query]: ?q=中文',
  ].join('\n');
  assert.equal(escapeProseReferenceDefinitions(links), links);
  assert.equal(escapeProseReferenceDefinitions(links + '\n' + speaker), links + '\n' + escaped);
  assert.equal(escapeProseReferenceDefinitions(speaker + '\n[sPeAkEr 1]: yes。'), escaped + '\n\\[sPeAkEr 1]: yes。');
  assert.equal(escapeProseReferenceDefinitions('  [Label\\]]: <中文 句子>'), '  \\[Label\\]]: <中文 句子>');
  assert.equal(escapeProseReferenceDefinitions('[label]: 中文(句子)'), '\\[label]: 中文(句子)');
  const multiline = '[ref]:\n  /docs/a "Title\n  continued"\n';
  assert.equal(escapeProseReferenceDefinitions(multiline + speaker), multiline + escaped);
  assert.equal(escapeProseReferenceDefinitions('[label]:\n中文句子'), '\\[label]:\n中文句子');
});

test('preserves footnotes, invalid labels and paragraph continuations', () => {
  const unchanged = [
    '[^1]: 中文脚注',
    '[]: 中文',
    '[ \t]: 中文',
    '[nested[label]]: 中文',
    '[missing\\]: 中文',
    '[' + 'a'.repeat(1000) + ']: 中文',
    '[not a definition]: first second\n' + speaker,
    'Some text\n' + speaker,
    'Some text\n    indented continuation\n' + speaker,
  ].join('\n\n');
  assert.equal(escapeProseReferenceDefinitions(unchanged), unchanged);
  const longLabel = '[' + '字'.repeat(999) + ']: 中文';
  assert.equal(escapeProseReferenceDefinitions(longLabel), '\\' + longLabel);
});

test('preserves code and resumes after a matching fence of sufficient length', () => {
  for (const [marker, other] of [['`', '~'], ['~', '`']] as const) {
    const code = [
      '   ' + marker.repeat(4) + 'markdown',
      speaker,
      other.repeat(5),
      speaker,
      marker.repeat(3),
      speaker,
      marker.repeat(4) + ' still open',
      speaker,
      '  ' + marker.repeat(5) + '\t',
    ].join('\n');
    assert.equal(escapeProseReferenceDefinitions(code), code);
    assert.equal(escapeProseReferenceDefinitions(code + '\n' + speaker), code + '\n' + escaped);
  }
  const indented = '    ' + speaker + '\n\n \t' + speaker;
  assert.equal(escapeProseReferenceDefinitions(indented), indented);
});

test('preserves HTML blocks with closing delimiters and resumes on the next line', () => {
  for (const [open, close] of [
    ['<PrE data-example="one">', 'before </PRE> after'],
    ['<script>', '</script>'],
    ['<style>', '</style>'],
    ['<textarea>', '</textarea>'],
    ['<!-- comment', ' end --> after'],
    ['<?instruction', '?>'],
    ['<!doctype', 'html>'],
    ['<![CDATA[', ']]>'],
  ]) {
    const html = [open, '', speaker, close].join('\n');
    assert.equal(escapeProseReferenceDefinitions(html + '\n' + speaker), html + '\n' + escaped);
  }
  const matching = ['<pre>', '</style>', '', speaker, '</pre>'].join('\n');
  assert.equal(escapeProseReferenceDefinitions(matching + '\n' + speaker), matching + '\n' + escaped);
  const inlineComment = '<!-- closed -->\n';
  assert.equal(escapeProseReferenceDefinitions(inlineComment + speaker), inlineComment + escaped);
});

test('ends block-tag and standalone-tag HTML at a blank line', () => {
  const details = '<details><summary>Original English</summary>\n[Speaker 0]:  yes。';
  assert.equal(escapeProseReferenceDefinitions(details), details);
  assert.equal(escapeProseReferenceDefinitions(details + '\n\n' + speaker), details + '\n\n' + escaped);

  for (const tag of ['<search', '</summary> more', '<custom-tag enabled a="x > y" b=ok />', '</custom-tag >']) {
    const html = [tag, speaker, ' \t'].join('\n');
    assert.equal(escapeProseReferenceDefinitions(html + '\n' + speaker), html + '\n' + escaped);
  }
  const fence = '```';
  const paragraph = ['Some text', '<custom-tag>', fence, 'code', fence].join('\n');
  assert.equal(escapeProseReferenceDefinitions(paragraph + '\n' + speaker), paragraph + '\n' + escaped);
});

test('tracks blocks nested in lists and block quotes', () => {
  const nested = ['- <pre>', '', '  ' + speaker, '  </pre>', '  ' + speaker, '', '> # Heading', '<custom>', speaker].join('\n');
  const expected = ['- <pre>', '', '  ' + speaker, '  </pre>', '  ' + escaped, '', '> # Heading', '<custom>', speaker].join('\n');
  assert.equal(escapeProseReferenceDefinitions(nested), expected);

  const fenced = ['- ~~~', '', '  ' + speaker, '  ~~~', speaker].join('\n');
  const closingLine = fenced.lastIndexOf('\n') + 1;
  assert.equal(escapeProseReferenceDefinitions(fenced), fenced.slice(0, closingLine) + escaped);

  const sibling = ['-    first item', '-', '', '  \t<pre>', '', '  ' + speaker, '  </pre>'].join('\n');
  assert.equal(escapeProseReferenceDefinitions(sibling), sibling);
});

test('preserves indentation, mixed line endings and the trailing newline state', () => {
  const before = '   ' + speaker + '\r\n\r\n' + speaker + '\r\r' + speaker;
  const after = '   ' + escaped + '\r\n\r\n' + escaped + '\r\r' + escaped;
  assert.equal(escapeProseReferenceDefinitions(before), after);
  assert.equal(escapeProseReferenceDefinitions(before + '\r\n'), after + '\r\n');
  assert.equal(escapeProseReferenceDefinitions(''), '');
});
