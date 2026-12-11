import { describe, it, expect } from 'vitest';
import {
  preprocessMathEscapes,
  stripHtmlComments,
  preprocessWikiLinks,
  WIKILINK_TITLE,
  splitOnColumnBreaks,
  trimTrailingBlankLines,
  trimLeadingBlankLines,
  trimBlankLines,
} from '../src/shared/mkUtil';

// ---------------------------------------------------------------------------
// preprocessMathEscapes
// ---------------------------------------------------------------------------

describe('preprocessMathEscapes', () => {
  it('replaces escaped dollar signs with HTML entity', () => {
    expect(preprocessMathEscapes('cost is \\$5')).toBe('cost is &#36;5');
  });

  it('replaces multiple escaped dollar signs', () => {
    expect(preprocessMathEscapes('\\$10 and \\$20')).toBe('&#36;10 and &#36;20');
  });

  it('leaves unescaped dollar signs untouched', () => {
    expect(preprocessMathEscapes('$5')).toBe('$5');
  });

  it('returns empty string unchanged', () => {
    expect(preprocessMathEscapes('')).toBe('');
  });
});

// ---------------------------------------------------------------------------
// stripHtmlComments
// ---------------------------------------------------------------------------

describe('stripHtmlComments', () => {
  it('removes a single inline comment', () => {
    expect(stripHtmlComments('hello <!-- world --> there')).toBe('hello  there');
  });

  it('removes multiple comments', () => {
    expect(stripHtmlComments('a <!-- 1 --> b <!-- 2 --> c')).toBe('a  b  c');
  });

  it('removes multiline comments', () => {
    const input = 'before\n<!-- line1\nline2 -->\nafter';
    expect(stripHtmlComments(input)).toBe('before\n\nafter');
  });

  it('leaves content without comments unchanged', () => {
    expect(stripHtmlComments('no comments here')).toBe('no comments here');
  });

  it('returns empty string unchanged', () => {
    expect(stripHtmlComments('')).toBe('');
  });

  it('keeps the TOC tags for remarkTocList, stripping other comments', () => {
    const input = '<!-- TOC -->\n- [A](#a)\n<!--/TOC-->\n<!-- note -->';
    expect(stripHtmlComments(input)).toBe('<!-- TOC -->\n- [A](#a)\n<!--/TOC-->\n');
  });
});

// ---------------------------------------------------------------------------
// preprocessWikiLinks
// ---------------------------------------------------------------------------

describe('preprocessWikiLinks', () => {
  it('converts [[file]] to [file](file)', () => {
    expect(preprocessWikiLinks('[[readme]]')).toBe('[readme](readme)');
  });

  it('converts [[file|alias]] to [alias](file)', () => {
    expect(preprocessWikiLinks('[[notes/index|Home]]')).toBe('[Home](notes/index)');
  });

  it('converts [[file#section]] to [file#section](file#section)', () => {
    expect(preprocessWikiLinks('[[guide#intro]]')).toBe('[guide#intro](guide.md#intro)');
  });

  it('converts [[file#section|desc]] to [desc](file#section)', () => {
    expect(preprocessWikiLinks('[[guide#intro|Introduction]]')).toBe('[Introduction](guide.md#intro)');
  });

  it('converts multiple wikilinks in one pass', () => {
    const input = '[[a]] and [[b|B]]';
    expect(preprocessWikiLinks(input)).toBe('[a](a) and [B](b)');
  });

  it('trims whitespace around target and alias', () => {
    expect(preprocessWikiLinks('[[ file | label ]]')).toBe('[label](file)');
  });

  it('wraps a target containing spaces in angle brackets', () => {
    expect(preprocessWikiLinks('[[my note]]')).toBe('[my note](<my note>)');
  });

  it('wraps an aliased target containing spaces in angle brackets', () => {
    expect(preprocessWikiLinks('[[sub dir/my note#intro|Read this]]')).toBe('[Read this](<sub dir/my note.md#intro>)');
  });

  it('slugs heading text the way rendered headings are slugged', () => {
    expect(preprocessWikiLinks('[[guide#Installation Steps]]')).toBe('[guide#Installation Steps](guide.md#installation-steps)');
  });

  it('keeps an existing .md extension before a heading', () => {
    expect(preprocessWikiLinks('[[guide.md#intro]]')).toBe('[guide.md#intro](guide.md#intro)');
  });

  it('links to the last heading of a nested heading path', () => {
    expect(preprocessWikiLinks('[[guide#Setup#Linux]]')).toBe('[guide#Setup#Linux](guide.md#linux)');
  });

  it('links a heading-only target to a heading in the same document', () => {
    expect(preprocessWikiLinks('[[#Getting Started|start]]')).toBe('[start](#getting-started)');
  });

  it('ignores an empty heading', () => {
    expect(preprocessWikiLinks('[[guide#]]')).toBe('[guide#](guide.md)');
  });

  it('marks each link with the wikilink title when asked', () => {
    expect(preprocessWikiLinks('[[a]] and [[my note|B]]', true))
      .toBe(`[a](a "${WIKILINK_TITLE}") and [B](<my note> "${WIKILINK_TITLE}")`);
  });

  it('trims whitespace around an unaliased target', () => {
    expect(preprocessWikiLinks('[[ my note ]]')).toBe('[my note](<my note>)');
  });

  it('does not pair a stray [[ with the ]] of a wikilink on a later line', () => {
    const input = 'This is not [[ a wikilink.\n\nThis is a [[wikilink]] on second line.';
    expect(preprocessWikiLinks(input)).toBe(
      'This is not [[ a wikilink.\n\nThis is a [wikilink](wikilink) on second line.',
    );
  });

  it('does not pair a stray [[ with the ]] of a later wikilink on the same line', () => {
    expect(preprocessWikiLinks('a [[ b [[c]]')).toBe('a [[ b [c](c)');
  });

  it('does not convert a wikilink split across lines', () => {
    expect(preprocessWikiLinks('[[foo\nbar]]')).toBe('[[foo\nbar]]');
  });

  it('leaves regular markdown links untouched', () => {
    expect(preprocessWikiLinks('[link](url)')).toBe('[link](url)');
  });

  it('returns empty string unchanged', () => {
    expect(preprocessWikiLinks('')).toBe('');
  });
});

// ---------------------------------------------------------------------------
// Fenced code blocks are literal: none of the preprocessing passes rewrite them
// ---------------------------------------------------------------------------

/** All three passes in the order MarkdownView applies them. */
function preprocessAll(content: string): string {
  return preprocessWikiLinks(preprocessMathEscapes(stripHtmlComments(content)));
}

describe('preprocessing leaves fenced code blocks untouched', () => {
  it('keeps a nested YAML list from being read as a wikilink', () => {
    const input = '```yaml\nmatrix: [[1, 2]]\n```';
    expect(preprocessWikiLinks(input)).toBe(input);
  });

  it('keeps a bash [[ ]] conditional intact', () => {
    const input = '```bash\nif [[ -f foo ]]; then echo hi; fi\n```';
    expect(preprocessWikiLinks(input)).toBe(input);
  });

  it('keeps an escaped dollar sign inside a fence', () => {
    const input = '```sh\necho \\$HOME\n```';
    expect(preprocessMathEscapes(input)).toBe(input);
  });

  it('keeps an HTML comment inside a fence', () => {
    const input = '```html\n<!-- note -->\n<p>hi</p>\n```';
    expect(stripHtmlComments(input)).toBe(input);
  });

  it('still rewrites text before and after a fence', () => {
    const input = '[[a]] \\$1 <!-- x -->\n```\n[[b]] \\$2 <!-- y -->\n```\n[[c]] \\$3 <!-- z -->';
    expect(preprocessAll(input)).toBe(
      '[a](a) &#36;1 \n```\n[[b]] \\$2 <!-- y -->\n```\n[c](c) &#36;3 ',
    );
  });

  it('handles several fences in one document', () => {
    const input = '```\n[[a]]\n```\n[[b]]\n```\n[[c]]\n```\n[[d]]';
    expect(preprocessWikiLinks(input)).toBe('```\n[[a]]\n```\n[b](b)\n```\n[[c]]\n```\n[d](d)');
  });

  it('recognizes tilde fences', () => {
    const input = '~~~\n[[a]]\n~~~\n[[b]]';
    expect(preprocessWikiLinks(input)).toBe('~~~\n[[a]]\n~~~\n[b](b)');
  });

  it('does not close a backtick fence on a tilde line (or vice versa)', () => {
    const input = '```\n~~~\n[[a]]\n```\n[[b]]';
    expect(preprocessWikiLinks(input)).toBe('```\n~~~\n[[a]]\n```\n[b](b)');
  });

  it('needs a closing fence at least as long as the opening one', () => {
    const input = '````\n```\n[[a]]\n````\n[[b]]';
    expect(preprocessWikiLinks(input)).toBe('````\n```\n[[a]]\n````\n[b](b)');
  });

  it('does not close a fence on a line with trailing text', () => {
    const input = '```\n[[a]]\n``` not a close\n[[b]]\n```\n[[c]]';
    expect(preprocessWikiLinks(input)).toBe('```\n[[a]]\n``` not a close\n[[b]]\n```\n[c](c)');
  });

  it('treats an unclosed fence as running to the end of the document', () => {
    const input = '[[a]]\n```\n[[b]]\n\n[[c]]';
    expect(preprocessWikiLinks(input)).toBe('[a](a)\n```\n[[b]]\n\n[[c]]');
  });

  it('recognizes fences indented inside a list item', () => {
    const input = '- item\n\n    ```\n    [[a]]\n    ```\n\n[[b]]';
    expect(preprocessWikiLinks(input)).toBe('- item\n\n    ```\n    [[a]]\n    ```\n\n[b](b)');
  });

  it('recognizes fences inside a blockquote', () => {
    const input = '> ```\n> [[a]]\n> ```\n\n[[b]]';
    expect(preprocessWikiLinks(input)).toBe('> ```\n> [[a]]\n> ```\n\n[b](b)');
  });

  it('does not treat inline triple-backtick code as a fence opening', () => {
    const input = '```x``` then [[a]]\n[[b]]';
    expect(preprocessWikiLinks(input)).toBe('```x``` then [a](a)\n[b](b)');
  });

  it('does not treat mid-line backticks as a fence', () => {
    const input = 'text ``` [[a]]\n[[b]]';
    expect(preprocessWikiLinks(input)).toBe('text ``` [a](a)\n[b](b)');
  });

  it('strips a comment that contains a fence marker, without opening a fence', () => {
    const input = 'before\n<!--\n```\n-->\n[[a]] <!-- b -->';
    expect(preprocessAll(input)).toBe('before\n\n[a](a) ');
  });

  it('keeps Windows line endings intact around a fence', () => {
    const input = '[[a]]\r\n```\r\n[[b]]\r\n```\r\n[[c]]';
    expect(preprocessWikiLinks(input)).toBe('[a](a)\r\n```\r\n[[b]]\r\n```\r\n[c](c)');
  });
});

// ---------------------------------------------------------------------------
// splitOnColumnBreaks
// ---------------------------------------------------------------------------

describe('splitOnColumnBreaks', () => {
  it('returns a single chunk when there are no ||| separators', () => {
    const result = splitOnColumnBreaks('hello\nworld');
    expect(result).toHaveLength(1);
    expect(result[0].text).toBe('hello\nworld');
  });

  it('splits content on ||| into multiple chunks', () => {
    const result = splitOnColumnBreaks('col1\n|||\ncol2');
    expect(result).toHaveLength(2);
    expect(result[0].text).toBe('col1');
    expect(result[1].text).toBe('col2');
  });

  it('trims leading/trailing blank lines from each chunk', () => {
    const result = splitOnColumnBreaks('\n\ncol1\n\n|||\n\ncol2\n\n');
    expect(result[0].text).toBe('col1');
    expect(result[1].text).toBe('col2');
  });

  it('sets lineOffset to reflect where trimmed content starts', () => {
    // Two blank lines before "col1" → lineOffset should be 2
    const result = splitOnColumnBreaks('\n\ncol1\n|||\ncol2');
    expect(result[0].lineOffset).toBe(2);
  });

  it('does not split on ||| inside a fenced code block', () => {
    const input = '```\n|||\n```\nafter';
    const result = splitOnColumnBreaks(input);
    expect(result).toHaveLength(1);
    expect(result[0].text).toContain('|||');
  });

  it('returns one chunk with empty text for empty input', () => {
    const result = splitOnColumnBreaks('');
    expect(result).toHaveLength(1);
    expect(result[0].text).toBe('');
  });

  it('handles three or more columns', () => {
    const result = splitOnColumnBreaks('a\n|||\nb\n|||\nc');
    expect(result).toHaveLength(3);
    expect(result.map(c => c.text)).toEqual(['a', 'b', 'c']);
  });
});

// ---------------------------------------------------------------------------
// trimTrailingBlankLines
// ---------------------------------------------------------------------------

describe('trimTrailingBlankLines', () => {
  it('collapses trailing blank lines to a single final newline', () => {
    expect(trimTrailingBlankLines('abc\n\n\n')).toBe('abc\n');
  });

  it('removes whitespace-only trailing lines', () => {
    expect(trimTrailingBlankLines('abc\n  \n\t\n   ')).toBe('abc\n');
  });

  it('leaves a single final newline alone', () => {
    expect(trimTrailingBlankLines('abc\n')).toBe('abc\n');
  });

  it('leaves content without a final newline alone', () => {
    expect(trimTrailingBlankLines('abc')).toBe('abc');
  });

  it('keeps trailing spaces on the last non-blank line', () => {
    expect(trimTrailingBlankLines('abc  \n\n')).toBe('abc  \n');
  });

  it('keeps interior blank lines', () => {
    expect(trimTrailingBlankLines('a\n\n\nb\n\n')).toBe('a\n\n\nb\n');
  });

  it('preserves CRLF line endings', () => {
    expect(trimTrailingBlankLines('abc\r\n\r\n\r\n')).toBe('abc\r\n');
  });

  it('reduces content that is only blank lines to empty', () => {
    expect(trimTrailingBlankLines('\n\n  \n')).toBe('');
    expect(trimTrailingBlankLines('')).toBe('');
  });
});

// ---------------------------------------------------------------------------
// trimLeadingBlankLines
// ---------------------------------------------------------------------------

describe('trimLeadingBlankLines', () => {
  it('removes leading empty lines', () => {
    expect(trimLeadingBlankLines('\n\n\nabc\n')).toBe('abc\n');
  });

  it('removes whitespace-only leading lines', () => {
    expect(trimLeadingBlankLines('  \n\t\n\nabc')).toBe('abc');
  });

  it('keeps indentation on the first non-blank line', () => {
    expect(trimLeadingBlankLines('\n\n    code\n')).toBe('    code\n');
  });

  it('handles CRLF line endings', () => {
    expect(trimLeadingBlankLines('\r\n \r\nabc\r\n')).toBe('abc\r\n');
  });

  it('leaves content without leading blank lines alone', () => {
    expect(trimLeadingBlankLines('abc\n\ndef')).toBe('abc\n\ndef');
    expect(trimLeadingBlankLines('  abc')).toBe('  abc');
  });
});

// ---------------------------------------------------------------------------
// trimBlankLines
// ---------------------------------------------------------------------------

describe('trimBlankLines', () => {
  it('trims blank lines from both ends, keeping interior ones', () => {
    expect(trimBlankLines('\n  \n# Title\n\nbody\n\n\n')).toBe('# Title\n\nbody\n');
  });

  it('keeps front matter at the start once blank lines are removed', () => {
    expect(trimBlankLines('\n\n---\ntags: [a]\n---\ntext\n')).toBe('---\ntags: [a]\n---\ntext\n');
  });

  it('reduces content that is only blank lines to empty', () => {
    expect(trimBlankLines('\n \n\t\n')).toBe('');
    expect(trimBlankLines('')).toBe('');
  });

  it('leaves already-trimmed content unchanged', () => {
    expect(trimBlankLines('abc\n')).toBe('abc\n');
    expect(trimBlankLines('abc')).toBe('abc');
  });
});
