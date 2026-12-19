import type { Nodes, Element, ElementContent } from 'hast';

/**
 * Shared engine for the local "highlight a text pattern" rehype plugins (rehypeDates,
 * rehypeHashtags): walks the tree and replaces every match of `regex` inside a text node with
 * the element `wrap` builds for it, leaving the text around each match in place.
 *
 * Text inside `code`, `pre`, and `a` is left alone. Plugins built on this must run before
 * rehype-katex: until then remark-math nodes are still `code.language-math` elements, so math
 * is skipped too.
 */
export interface TextMatchRule {
  /** The pattern to wrap. Only its `source` is used; a fresh `g` instance is built per text node. */
  regex: RegExp;
  /**
   * A string every match contains, or a list of strings of which every match contains at least
   * one. Text nodes without any of them skip the regex entirely (a cheap pre-check).
   */
  mustContain: string | readonly string[];
  /** Builds the element that replaces one matched token. */
  wrap: (token: string) => Element;
}

const SKIP_TAGS = new Set(['code', 'pre', 'a']);

/** Wraps every match of `rule` in the text of `tree`, in place. */
export function wrapTextMatches(tree: Nodes, rule: TextMatchRule): void {
  if (!('children' in tree)) return;
  if (tree.type === 'element' && SKIP_TAGS.has(tree.tagName)) return;

  // Rebuilt only when a text child actually contains a match, so match-free parents keep
  // their original children array.
  let next: ElementContent[] | null = null;
  tree.children.forEach((child, i) => {
    const pieces = child.type === 'text' ? splitMatches(child.value, rule) : null;
    if (pieces) {
      next ??= tree.children.slice(0, i) as ElementContent[];
      next.push(...pieces);
    } else {
      wrapTextMatches(child as Nodes, rule);
      next?.push(child as ElementContent);
    }
  });
  if (next) tree.children = next;
}

/** Splits `text` into text and wrapped-match nodes, or returns null when it holds no match. */
function splitMatches(text: string, rule: TextMatchRule): ElementContent[] | null {
  if (!containsAny(text, rule.mustContain)) return null;

  const regex = new RegExp(rule.regex.source, 'g');
  const pieces: ElementContent[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) pieces.push({ type: 'text', value: text.slice(last, match.index) });
    pieces.push(rule.wrap(match[0]));
    last = match.index + match[0].length;
  }
  if (pieces.length === 0) return null;
  if (last < text.length) pieces.push({ type: 'text', value: text.slice(last) });
  return pieces;
}

function containsAny(text: string, needles: string | readonly string[]): boolean {
  return typeof needles === 'string' ? text.includes(needles) : needles.some((n) => text.includes(n));
}

/** A `<span class={className}>` holding `token`, with any extra properties merged in. */
export function textSpan(className: string, token: string, extra?: Element['properties']): Element {
  return {
    type: 'element',
    tagName: 'span',
    properties: { className: [className], ...extra },
    children: [{ type: 'text', value: token }],
  };
}
