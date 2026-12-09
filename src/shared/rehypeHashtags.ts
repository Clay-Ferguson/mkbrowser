import type { Nodes } from 'hast';
import { HASHTAG_REGEX } from './regexPatterns';
import { wrapTextMatches, textSpan } from './rehypeTextMatches';

/**
 * Local rehype plugin: hashtag highlighting.
 *
 * Wraps every hashtag (`#mytag` — the same `HASHTAG_REGEX` the CodeMirror editor and Folder
 * Analysis use) in `<span class="md-hashtag">` so the rendered view styles hashtags like the
 * editor does. Styling lives in `src/index.css`.
 *
 * Text inside `code`, `pre`, and `a` is left alone (see rehypeTextMatches.ts). Run this before
 * rehype-katex so math is skipped too.
 */
export function rehypeHashtags() {
  return (tree: Nodes) => {
    wrapTextMatches(tree, { regex: HASHTAG_REGEX, mustContain: '#', wrap: (tag) => textSpan('md-hashtag', tag) });
  };
}
