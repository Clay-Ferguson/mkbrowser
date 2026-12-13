/**
 * Unit tests for buildSystemPrompt and buildRewriteInstruction (src/shared/ai/aiPrompts.ts).
 *
 * Pure string composition — no LLM involved. Verifies that the user's selected
 * persona is appended to the base system prompt under its own heading, and that blank/absent personas
 * fall back to the base prompt unchanged. Also verifies that a rewrite instruction
 * explains `<ai>` interjections only when the text being rewritten contains one.
 */
import { describe, it, expect } from 'vitest';
import {
  AI_INTERJECTION_PROMPT,
  AI_REWRITE_PROMPT,
  AI_REWRITE_SELECTION_PROMPT,
  buildRewriteInstruction,
  buildSystemPrompt,
  MKBROWSER_SYSTEM_PROMPT,
  PERSONA_HEADING,
} from '../src/shared/ai/aiPrompts';

describe('buildSystemPrompt', () => {
  it('returns the base prompt unchanged when no persona is given', () => {
    expect(buildSystemPrompt()).toBe(MKBROWSER_SYSTEM_PROMPT);
    expect(buildSystemPrompt(undefined)).toBe(MKBROWSER_SYSTEM_PROMPT);
  });

  it('returns the base prompt unchanged for blank / whitespace-only personas', () => {
    expect(buildSystemPrompt('')).toBe(MKBROWSER_SYSTEM_PROMPT);
    expect(buildSystemPrompt('   \n\t  ')).toBe(MKBROWSER_SYSTEM_PROMPT);
  });

  it('appends a non-empty persona after the base prompt, under the persona heading', () => {
    const persona = 'You are a terse pirate.';
    const result = buildSystemPrompt(persona);
    expect(result).toBe(`${MKBROWSER_SYSTEM_PROMPT}\n\n${PERSONA_HEADING}\n${persona}`);
    expect(result.startsWith(MKBROWSER_SYSTEM_PROMPT)).toBe(true);
    expect(result.endsWith(persona)).toBe(true);
  });

  it('trims surrounding whitespace from the persona before appending', () => {
    const result = buildSystemPrompt('  Be concise.  ');
    expect(result).toBe(`${MKBROWSER_SYSTEM_PROMPT}\n\n${PERSONA_HEADING}\nBe concise.`);
  });
});

describe.each([
  ['whole-file', AI_REWRITE_PROMPT],
  ['selection', AI_REWRITE_SELECTION_PROMPT],
])('buildRewriteInstruction (%s)', (_label, instruction) => {
  it('omits the interjection instructions when the text has no <ai> tags', () => {
    expect(instruction).not.toContain('interjection');
    expect(buildRewriteInstruction(instruction, 'Plain prose about AI, with a <b>tag</b>.')).toBe(instruction);
    expect(buildRewriteInstruction(instruction, '')).toBe(instruction);
  });

  it.each([
    ['a complete block', 'Some prose.\n<ai>\nAdd an example.\n</ai>\n'],
    ['only an opening tag', 'Some prose. <ai> Add an example.'],
    ['only a closing tag', 'Add an example. </ai> Some prose.'],
    ['upper-case tags', '<AI>Add an example.</AI>'],
  ])('appends the interjection instructions for %s', (_case, content) => {
    expect(buildRewriteInstruction(instruction, content)).toBe(`${instruction}\n\n${AI_INTERJECTION_PROMPT}`);
  });
});
