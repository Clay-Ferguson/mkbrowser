import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkRehype from 'remark-rehype';
import rehypeKatex from 'rehype-katex';
import rehypeStringify from 'rehype-stringify';
import type { Root, Element, Nodes } from 'hast';
import { splitOnColumnBreaks } from './mkUtil';
import { rehypeCallouts } from './rehypeCallouts';
import { rehypeMapLinks } from './rehypeMapLinks';

// ---------------------------------------------------------------------------
// Rehype plugin: add target="_blank" to all <a> tags
// ---------------------------------------------------------------------------

function rehypeTargetBlank() {
  return (tree: Root) => {
    visitLinks(tree, node => {
      node.properties.target = '_blank';
      // Security best practice: add rel="noopener" (hast models rel as a token list)
      const rel = node.properties.rel ?? [];
      if (!rel.includes('noopener')) {
        node.properties.rel = [...rel, 'noopener'];
      }
    });
  };
}

function visitLinks(tree: Nodes, cb: (node: Element) => void) {
  if ('children' in tree && Array.isArray(tree.children)) {
    for (const child of tree.children) {
      visitLinks(child, cb);
    }
  }
  if (tree.type === 'element' && tree.tagName === 'a') {
    cb(tree);
  }
}

// ---------------------------------------------------------------------------
// Processor (shared instance — unified processors are stateless after build)
// ---------------------------------------------------------------------------

const processor = unified()
  .use(remarkParse)
  .use(remarkFrontmatter, ['yaml'])   // strip front-matter from the AST
  .use(remarkGfm)                     // GitHub-flavoured Markdown (tables, task lists, etc.)
  .use(remarkMath)                    // $...$ and $$...$$ blocks
  .use(remarkRehype)
  .use(rehypeKatex, { output: 'mathml' }) // fully self-contained — no CDN link required
  .use(rehypeMapLinks)                // `map:` links → map search URLs
  .use(rehypeTargetBlank)             // <-- add target="_blank" to all links
  .use(rehypeCallouts)                // GitHub-style `> [!NOTE]` alert boxes
  .use(rehypeStringify);

// ---------------------------------------------------------------------------
// GitHub-style callout styles (shared with the folder HTML export's style.css)
// ---------------------------------------------------------------------------

/** Styles for the `> [!NOTE]` … `> [!CAUTION]` alert boxes produced by `rehypeCallouts`. */
export const CALLOUT_CSS = `
/* GitHub-style callouts / alerts (> [!NOTE], [!TIP], [!WARNING], ...) */
blockquote.markdown-alert {
  color: #eaeaea;
  border-left: 4px solid var(--callout-accent);
  border-radius: 0 6px 6px 0;
  background: var(--callout-bg);
}
blockquote.markdown-alert > .markdown-alert-title {
  display: flex;
  align-items: center;
  gap: 0.45em;
  margin-bottom: 0.4em;
  font-weight: 600;
  color: var(--callout-accent);
}
blockquote.markdown-alert > .markdown-alert-title::before {
  content: var(--callout-icon);
}
blockquote.markdown-alert > p:last-child { margin-bottom: 0; }
blockquote.markdown-alert-note {
  --callout-accent: #4493f8; --callout-bg: rgba(56,139,253,0.1); --callout-icon: 'ℹ️';
}
blockquote.markdown-alert-tip {
  --callout-accent: #3fb950; --callout-bg: rgba(63,185,80,0.1); --callout-icon: '💡';
}
blockquote.markdown-alert-important {
  --callout-accent: #ab7df8; --callout-bg: rgba(163,113,247,0.1); --callout-icon: '❗';
}
blockquote.markdown-alert-warning {
  --callout-accent: #d29922; --callout-bg: rgba(187,128,9,0.1); --callout-icon: '⚠️';
}
blockquote.markdown-alert-caution {
  --callout-accent: #f85149; --callout-bg: rgba(248,81,73,0.1); --callout-icon: '🛑';
}
`.trim();

/**
 * GFM task lists (`- [ ] item` / `- [x] item`): remark-gfm's disabled checkbox, hand-drawn so it
 * doesn't look greyed out, in place of the bullet. Mirrors the app's rules in index.css.
 * See: (USER_GUIDE.md#task-lists)
 */
export const TASK_LIST_CSS = `
ul.contains-task-list { list-style: none; padding-left: 0.25em; }
li ul.contains-task-list { padding-left: 1.5em; }
li.task-list-item input[type="checkbox"] {
  appearance: none;
  -webkit-appearance: none;
  position: relative;
  width: 1.3em;
  height: 1.3em;
  margin: 0 0.55em 0 0;
  vertical-align: -0.3em;
  border: 2px solid #94a3b8;
  border-radius: 0.2em;
  background: transparent;
  opacity: 1;
}
li.task-list-item input[type="checkbox"]:checked { background: #238636; border-color: #238636; } /* = --md-task-checked */
li.task-list-item input[type="checkbox"]:checked::after {
  content: '';
  position: absolute;
  left: calc(0.34em + 1px);
  top: calc(0.08em + 1px);
  width: 0.37em;
  height: 0.68em;
  border: solid #fff;
  border-width: 0 0.16em 0.16em 0;
  transform: rotate(45deg);
}
`.trim();

// ---------------------------------------------------------------------------
// Embedded default stylesheet
// ---------------------------------------------------------------------------

const DEFAULT_CSS = `
  *, *::before, *::after { box-sizing: border-box; }


  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    font-size: 15px;
    line-height: 1.65;
    color: #eaeaea;
    background: #181c20;
    margin: 0 40px;
    min-height: 100vh;
    width: calc(100vw - 80px);
    padding: 0 0 2rem 0;
    box-sizing: border-box;
    overflow-x: hidden;
  }

  h1, h2, h3, h4, h5, h6 {
    margin-top: 1.2rem;
    margin-bottom: 0.4rem;
    line-height: 1.25;
    font-weight: 600;
  }
  h1 { font-size: 1.35rem; border-bottom: 2px solid #333a40; padding-bottom: 0.2rem; }
  h2 { font-size: 1.1rem; border-bottom: 1px solid #333a40; padding-bottom: 0.15rem; }
  h3 { font-size: 1.0rem; }
  h4, h5, h6 { font-size: 0.95rem; }

  p { margin: 0 0 1rem; }

  a {
    color: #4fc3f7;
    text-decoration: none;
    transition: color 0.2s;
  }
  a:hover {
    color: #80e1ff;
    text-decoration: underline;
  }

  img { max-width: 100%; height: auto; }

  pre { overflow-x: auto; }

  blockquote {
    margin: 1rem 0;
    padding: 0.5rem 1rem;
    color: #555;
    border-left: 4px solid #dfe2e5;
    background: #f6f8fa;
  }

  ${CALLOUT_CSS}


  p code, li code {
    background: #f0f0f0;
    border-radius: 3px;
    padding: 0.1em 0.35em;
    font-size: 0.9em;
  }

  table {
    border-collapse: collapse;
    width: 100%;
    margin: 1rem 0;
    font-size: 0.95rem;
  }
  th, td {
    border: 1px solid #dfe2e5;
    padding: 0.5rem 0.75rem;
    text-align: left;
  }
  th { background: #f6f8fa; font-weight: 600; }
  tr:nth-child(even) { background: #fafbfc; }

  ul, ol { margin: 0 0 1rem; padding-left: 1.75rem; }
  li { margin-bottom: 0.25rem; }

  ${TASK_LIST_CSS}

  hr { border: none; border-top: 1px solid #e1e4e8; margin: 2rem 0; }

  /* |||  column layout, a wrapping flex row like the app's MarkdownView: one per row on a phone
     in portrait, two per row from 640px (Tailwind's sm), and all in one row from 1024px (lg).
     A flex item never shrinks below its min-content width, so a word too long to wrap widens its
     column just enough to fit, and columns that can't all fit wrap onto the next row instead of
     running off the page. max-width caps that minimum at the row's width, so a word wider than
     the page (a long URL) breaks as a last resort; code blocks are contained so a long code line
     scrolls instead. */
  .columns {
    display: flex;
    flex-wrap: wrap;
    gap: 2rem;
    align-items: flex-start;
    margin: 1rem 0;
    min-height: 60vh;
  }
  .col {
    box-sizing: border-box;
    flex: 1 1 100%;
    max-width: 100%;
    overflow-wrap: break-word;
    display: flex;
    flex-direction: column;
  }
  .col pre { contain: inline-size; }
  @media (min-width: 640px) {
    .col { flex-basis: calc(50% - 1rem); }
  }
  @media (min-width: 1024px) {
    .col { flex-basis: 0; }
  }
`.trim();

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

async function renderChunk(md: string): Promise<string> {
  const file = await processor.process(md);
  return String(file);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Converts Markdown source to a fully self-contained HTML document string.
 *
 * - GFM (tables, task lists, strikethrough) is enabled.
 * - LaTeX math ($…$ and $$…$$) is rendered as MathML (no external CSS needed).
 * - Lines containing only `|||` split the content into equal-width CSS flex columns that
 *   wrap and stack on narrow screens (delimiters inside fenced code blocks are ignored, matching the
 *   in-app renderer).
 * - Front-matter YAML blocks are silently stripped.
 * - The returned string includes `<!DOCTYPE html>` and an embedded stylesheet;
 *   no external resources are referenced.
 *
 * See: (USER_GUIDE.md#automatic-markdown-to-html-export-front-matter-autogen)
 */
export async function convertMDtoHTML(content: string): Promise<string> {
  const chunks = splitOnColumnBreaks(content).map(c => c.text);

  let bodyHTML: string;

  if (chunks.length === 1) {
    const inner = await renderChunk(chunks[0]!);
    bodyHTML = `<main>\n${inner}\n</main>`;
  } else {
    const rendered = await Promise.all(chunks.map(renderChunk));
    const cols = rendered.map(html => `  <div class="col">\n${html}\n  </div>`).join('\n');
    bodyHTML = `<div class="columns">\n${cols}\n</div>`;
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
${DEFAULT_CSS}
</style>
</head>
<body>
${bodyHTML}
</body>
</html>
`;
}
