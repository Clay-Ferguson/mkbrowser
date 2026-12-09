import { describe, it, expect } from 'vitest';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import { rehypeDates } from '../src/shared/rehypeDates';
import { rehypeHashtags } from '../src/shared/rehypeHashtags';

// Same plugin order as MarkdownView (rehypeDates, rehypeHashtags, then rehype-katex, which isn't needed here).
const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMath, { singleDollarTextMath: true })
  .use(remarkRehype)
  .use(rehypeDates)
  .use(rehypeHashtags)
  .use(rehypeStringify);

function render(md: string): string {
  return String(processor.processSync(md));
}

const span = (t: string) => `<span class="md-hashtag">${t}</span>`;

describe('rehypeHashtags', () => {
  it('wraps hashtags in prose, keeping the surrounding text', () => {
    expect(render('#start then #my-tag and #a_1.'))
      .toBe(`<p>${span('#start')} then ${span('#my-tag')} and ${span('#a_1')}.</p>`);
  });

  it('wraps hashtags inside nested inline formatting, lists and tables', () => {
    expect(render('**see #todo**')).toContain(`<strong>see ${span('#todo')}</strong>`);
    expect(render('- item #p1')).toContain(`<li>item ${span('#p1')}</li>`);
    expect(render('| a |\n| - |\n| #x |')).toContain(`<td>${span('#x')}</td>`);
  });

  it('leaves code, math and link text alone', () => {
    for (const md of ['`#tag`', '```\n#tag\n```', '$a #tag$', '[#tag](x.md)']) {
      expect(render(md)).not.toContain('md-hashtag');
    }
  });

  it('ignores things HASHTAG_REGEX rejects', () => {
    // Digit after `#`, `#` not preceded by whitespace (URL fragment, mid-word).
    expect(render('issue #123, page/#frag, a#b')).not.toContain('md-hashtag');
  });

  it('does not treat a markdown heading marker as a hashtag', () => {
    expect(render('# Heading')).toBe('<h1>Heading</h1>');
  });

  it('coexists with date highlighting in the same text', () => {
    expect(render('#due 01/12/26')).toContain(`${span('#due')} <span class="md-date"`);
  });
});
