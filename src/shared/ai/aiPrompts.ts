/** System prompt shared by both the LangGraph and Deep Agents invocation paths. */
export const MKBROWSER_SYSTEM_PROMPT = //
`You are the MkBrowser AI assistant — a helpful, knowledgeable assistant \
embedded in a desktop Markdown browser application. You help users with \
writing, editing, research, analysis, and general questions.

When responding, use well-formatted Markdown. You can use headings, lists, \
code blocks, tables, and other Markdown constructs as appropriate.`;

/**
 * Example persona text, shown as the placeholder in the AI Personas tab's empty
 * instructions box. Never sent to the model: with no persona selected, the system
 * prompt simply has no persona section (see {@link buildSystemPrompt}).
 *
 * See: (USER_GUIDE.md#ai-personas)
 */
export const DEFAULT_AI_REWRITE_PERSONA = //
`You are a helpful agent.`;

/**
 * Name of the built-in persona shown first in the persona dropdowns (AI Settings
 * and the AI Chat header). Selecting it means "no custom persona"; it can't be
 * edited, isn't listed in the AI Personas tab, and is reserved as a name.
 *
 * See: (USER_GUIDE.md#selecting-the-active-persona)
 */
export const DEFAULT_PERSONA_NAME = '[Default Agent]';

/**
 * Heading placed above the user's persona text in the system prompt, so the model
 * reads what follows as its own role rather than as more general instructions.
 *
 * One wording serves both AI Chat and AI Rewrite: "everything you write" covers a
 * chat reply and rewritten document text alike, and what differs between the modes
 * (the task) is already spelled out in the user message.
 *
 * See: (USER_GUIDE.md#ai-personas)
 */
export const PERSONA_HEADING = '## Your Persona (adopt this role in everything you write)';

/**
 * Build the system prompt for an AI invocation, optionally appending the
 * user's selected persona under {@link PERSONA_HEADING}. The persona is woven
 * into the system prompt so it stays operative across every interaction — both
 * conversational "Ask AI" turns and one-shot "AI Rewrite" calls — and so it
 * works uniformly across providers via LangChain's SystemMessage.
 *
 * @param persona  The resolved persona prompt to apply, or undefined/empty to
 *                 use the base system prompt with no persona.
 *
 * See: (USER_GUIDE.md#ai-personas)
 */
export function buildSystemPrompt(persona?: string): string {
  const trimmed = persona?.trim();
  if (!trimmed) return MKBROWSER_SYSTEM_PROMPT;
  return `${MKBROWSER_SYSTEM_PROMPT}\n\n${PERSONA_HEADING}\n${trimmed}`;
}

/**
 * Explains the `<ai>` interjection convention: a block the user embeds in their own
 * text whose contents are instructions for the rewrite rather than prose to rewrite.
 *
 * The block is deliberately preserved verbatim in the output rather than consumed —
 * it is the user's standing note to the AI, which they keep in the document so they
 * can tweak it and re-run the rewrite.
 *
 * Two things this wording is load-bearing about, both learned by breaking them:
 *   - Acting on the interjection comes FIRST and gets the emphasis. Leading with the
 *     preservation rule (or padding it out) reads as "leave things alone" and the
 *     model returns the passage barely touched, request unfulfilled.
 *   - The worked example uses a throwaway subject and disclaims itself. The rewrite
 *     prompts both forbid returning anything "from outside <content>", so an example
 *     whose subject overlaps the user's actual text gets treated as off-limits
 *     material — the model then avoids exactly the detail the interjection asked for.
 *   - The literal line breaks are part of the content, not cosmetic. Unlike the other
 *     prompts here, this one teaches a shape — an <ai> block sitting on its own lines,
 *     the way it appears in the user's file. Ending these lines with the usual `\`
 *     continuation collapses the example into one inline run of tags that no longer
 *     resembles what the model will actually be handed.
 *
 * Sent only when the text being rewritten actually has an interjection, so the wording
 * can state that as fact. {@link buildRewriteInstruction} makes that decision, and does it
 * the same way for the whole-file and selection paths.
 *
 * See: (USER_GUIDE.md#ai-interjections)
 */
export const AI_INTERJECTION_PROMPT = //
`The text inside <content> contains one or more interjections: blocks wrapped in <ai> and </ai> tags. \
An interjection is a request the user is making of you, written in place. Do exactly what it asks.

CARRY OUT THE REQUEST. Write what it asks for into the prose around it, drawing on your own knowledge \
where the request calls for facts, names, examples, or detail the text does not already contain. This \
is the whole point of an interjection: it asks for something that is not there yet, so the passage it \
sits in MUST come back materially changed. Polishing that passage without doing what the interjection \
asked is a failed response.

THEN PUT THE BLOCK BACK. Copy each <ai> block into your output word for word, tags included, in the \
position it already occupies. It is the one piece of text you never rewrite, because the user keeps \
these requests in the document to edit and re-run later. Keeping the block does not soften the rule \
above — the surrounding prose still has to change.

For example, given this text:

The Smith Building has stood on Water Street since 1974.
<ai>
Describe the architectural style...
</ai>

your response would be this — the requested detail actually written in, and the block still intact:

The Smith Building, a squat brick-and-glass example of late Brutalism, has stood on Water Street \
since 1974.
<ai>
Describe the architectural style...
</ai>

The interjection in that example asked for the architectural style, so the response supplied it by \
mentioning Brutalism. The example is only an illustration of the ai-tag convention. Its subject \
matter has nothing to do with the text you are rewriting.`;

/** Matches either half of an `<ai>…</ai>` pair, in any letter case. */
const AI_TAG_REGEX = /<\/?ai>/i;

/**
 * Complete a rewrite instruction for the text it will be applied to, adding
 * {@link AI_INTERJECTION_PROMPT} only when that text contains an `<ai>` or `</ai>` tag.
 * Most rewrites have no interjections, and explaining them anyway just wastes tokens.
 *
 * @param instruction  {@link AI_REWRITE_PROMPT} or {@link AI_REWRITE_SELECTION_PROMPT}.
 * @param content      Only the text to be rewritten (what goes in `<content>`). Tags in the
 *                     surrounding `<context>` don't count: {@link AI_REWRITE_CONTEXT_NOTE}
 *                     tells the model not to rewrite anything there.
 *
 * See: (USER_GUIDE.md#ai-interjections)
 */
export function buildRewriteInstruction(instruction: string, content: string): string {
  return AI_TAG_REGEX.test(content) ? `${instruction}\n\n${AI_INTERJECTION_PROMPT}` : instruction;
}

// Instructions for a whole-file AI Rewrite. See: (USER_GUIDE.md#how-to-use-rewrite)
export const AI_REWRITE_PROMPT = //
`Rewrite and improve the text inside the <content> tag. \
Fix grammar, improve clarity, and enhance readability while preserving the original meaning and general structure. \
Return ONLY the rewritten text that replaces what was inside <content> — no preamble, no explanation, and nothing that came from outside <content>. \
Just the improved text.`;


/**
 * Sits between the `<context>` block and the rewrite instruction whenever surrounding
 * material is supplied — the rest of the current file on a selection rewrite, sibling
 * documents when full document context is enabled, or both. It explains the `<context>`
 * wrapper that `runRewrite` builds around them.
 *
 * Worded to read *after* the block it describes, since `runRewrite` puts the context
 * first and the instructions last (see the ordering comment there). Shared by both
 * rewrite prompts, which it can be because `<content>` marks the text to rewrite on
 * both paths.
 *
 * See: (USER_GUIDE.md#full-document-context)
 */
export const AI_REWRITE_CONTEXT_NOTE = //
`In the text above, the <content> tag holding the text to rewrite is nested inside a larger \
<context> tag holding the document around it — like this:

<context>...<content>rewrite this</content>...</context>

Everything inside <context> but outside <content> is there only so your rewrite stays \
coherent with the surrounding document. It is NOT part of what you are rewriting: never \
repeat, continue, or include any of it in your response. Your reply must contain nothing \
but the replacement for what was inside <content>.`;

// Instructions for AI Rewrite Selection: rewrite only the selected region. See: (USER_GUIDE.md#rewriting-a-selection)
export const AI_REWRITE_SELECTION_PROMPT = //
`Rewrite and improve the selected text (in the <content> tag). \
It is an excerpt from a larger document, so it may begin or end mid-sentence — rewrite it as the excerpt it is, without completing \
or trimming it to fit a sentence boundary. \
Fix grammar, improve clarity, and enhance readability while preserving the original meaning and general structure. \
Return ONLY the rewritten excerpt, which will replace the selection exactly as you return it — no preamble, no explanation, \
no markdown code fences, no <content> or <context> tags, and nothing that came from outside <content>. \
Just the improved text.`;
