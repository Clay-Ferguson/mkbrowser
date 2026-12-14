/**
 * AI utility functions for MkBrowser.
 * This module runs in the main process only — never import from the renderer.
 *
 * The Ask AI, AI Chat turn creation, and AI Rewrite logic lives here.
 * See: (ai_chat.md#code-map)
 */

import path from 'node:path';
import fs from 'node:fs/promises';
import { HumanMessage, AIMessage, type BaseMessage } from '@langchain/core/messages';
import { getConfig } from '../configMgr';
import { recordUsage } from './usageTracker';
import { getActiveModel, AI_PROVIDER_KEY_VARS } from './aiModel';
import { AI_REWRITE_PROMPT, AI_REWRITE_SELECTION_PROMPT, AI_REWRITE_CONTEXT_NOTE, buildRewriteInstruction } from '../../shared/ai/aiPrompts';
import { preprocessPrompt, type PreprocessResult } from './promptPreprocess';
import { ALLOW_DEEP_AGENTS, invokeDeepAgent, streamDeepAgent } from './deepAgent';
import { readIndexYaml } from '../indexFile';
import { appendToIndexYaml, reconcileIndexedFiles, type IndexMutationResult } from '../indexUtil';
import { splitFrontMatter, assembleFrontMatter } from '../../shared/frontMatterUtil';
import { chatFileName, isLastPrompt, lastChatTurn, listChatTurns, nextChatOrdinal, type ChatFileRole } from '../../shared/ai/aiPatterns';
import type { ChatTurnMode } from '../../shared/shared';
import { invokeAI, streamAI, resolveActivePersona, hasScriptedAnswer, type AIUsageInfo, type AIInvokeResult, type StreamCallbacks } from './langGraph';
import { logger } from '../../shared/logUtil';

/**
 * Explain an authentication failure by naming the active model and the
 * environment variable its key comes from. Naming the model matters most when
 * the wrong one is selected (e.g. a cloud model instead of the local server).
 *
 * See: (USER_GUIDE.md#api-keys-for-cloud-providers)
 */
function authErrorMessage(): string {
  const model = getActiveModel();
  if (!model) return 'AI authentication failed — check the AI Model selected in AI Settings.';

  const keyVar = AI_PROVIDER_KEY_VARS[model.provider];
  const problem = process.env[keyVar]
    ? `the API key in ${keyVar} was rejected. Correct it`
    : `the ${keyVar} environment variable is not set. Set it`;
  return `AI authentication failed for "${model.name}" — ${problem} and restart MkBrowser, or choose a different AI Model in AI Settings.`;
}

/**
 * The explanation the AI service itself gave for an error, for showing to the user.
 * The OpenAI and Anthropic SDKs put the parsed response body on `error.error`
 * (Anthropic's has one more level of `error` inside); anything else falls back to
 * the message, without the long prefix some SDKs add.
 */
function errorDetail(error: unknown, raw: string): string {
  const body = (error as { error?: { message?: unknown; error?: { message?: unknown } } } | null | undefined)?.error;
  const reported = body?.error?.message ?? body?.message;
  const detail = typeof reported === 'string' && reported ? reported : raw.replace(/^\[\w+ Error\]:\s*/i, '');
  return detail.slice(0, 300);
}

/** Explain a connection failure, naming the address when the active model has its own Base URL. */
function connectionErrorMessage(): string {
  const baseUrl = getActiveModel()?.baseUrl;
  return baseUrl
    ? `Could not reach the AI service at ${baseUrl} — check that the server is running.`
    : 'Could not reach the AI service — check your network connection.';
}

/**
 * Convert a raw AI API error into a short, user-friendly message.
 * Falls back to the original message if no known pattern matches.
 */
export function friendlyAIError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);

  if (/429|quota|rate.?limit/i.test(raw))
    return 'AI rate limit exceeded — please wait a moment and try again.';
  if (/401|unauthorized|invalid.*key|api.?key/i.test(raw))
    return authErrorMessage();
  if (/403|forbidden|permission/i.test(raw))
    return 'AI access denied — your API key may lack the required permissions.';
  if (/404|model.*not found/i.test(raw))
    return 'AI model not found — check the model name in settings.';
  if (/5\d{2}|server.?error|internal.?error/i.test(raw))
    return `The AI service reported an error: ${errorDetail(error, raw)}`;
  if (/timeout|timed?.?out|ETIMEDOUT|ECONNABORTED/i.test(raw))
    return 'AI request timed out — please try again.';
  if (/ENOTFOUND|ECONNREFUSED|network|fetch failed|connection error/i.test(raw))
    return connectionErrorMessage();

  return errorDetail(error, raw) || 'An unknown AI error occurred.';
}

/**
 * Create the conversation's next file — `<ROLE>-<next number>.md` — holding
 * `content`, and return its name. The number is taken from the folder as it is
 * right now and the create is exclusive, so a file that turns up in between (the
 * agent's own tools can write here) moves this one to the next number instead of
 * being overwritten.
 *
 * See: (ai_chat.md#files-of-a-conversation)
 */
async function createNextChatFile(folderPath: string, role: ChatFileRole, content: string): Promise<string> {
  for (;;) {
    const name = chatFileName(role, nextChatOrdinal(await fs.readdir(folderPath)));
    try {
      await fs.writeFile(path.join(folderPath, name), content, { encoding: 'utf-8', flag: 'wx' });
      return name;
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code !== 'EEXIST') throw err;
    }
  }
}

/**
 * Gather the conversation's turns before the given prompt: every earlier
 * HUMAN / AI file in the same folder, in the order of the numbers in their names
 * (not the display order in .INDEX.yaml). THINK files are never included, and
 * neither are blank files, which some providers reject as empty messages.
 *
 * Returns messages in chronological order (oldest first), ready to pass as
 * the `history` parameter to `invokeAI` / `streamAI`. A turn that can't be read
 * rejects, rather than sending the model a conversation with a hole in it.
 *
 * @param humanFilePath  Absolute path of the prompt the user clicked "Ask AI" on.
 *                       It is NOT included — its content is the new prompt.
 *
 * See: (ai_chat.md#what-gets-sent-to-the-model)
 */
export async function gatherConversationHistory(humanFilePath: string): Promise<BaseMessage[]> {
  const folderPath = path.dirname(humanFilePath);
  const promptName = path.basename(humanFilePath);
  const turns = listChatTurns(await fs.readdir(folderPath));
  const promptIndex = turns.findIndex((t) => t.name === promptName);

  const history: BaseMessage[] = [];
  for (const turn of turns.slice(0, Math.max(promptIndex, 0))) {
    const content = await fs.readFile(path.join(folderPath, turn.name), 'utf-8');
    if (!content.trim()) continue;
    if (turn.role === 'ai') {
      history.push(new AIMessage(content));
    } else {
      // Historical turns: includeImages=false to avoid re-sending costly images
      const processed = await preprocessPrompt(content, folderPath, false);
      history.push(new HumanMessage(processed.text));
    }
  }
  return history;
}

/**
 * Result of handleAskAI — either a success with the AI file's path and usage, or an error.
 * `thinking` is the model's reasoning, if it returned any. It has not been saved: see
 * {@link saveThinking}.
 * `index` is the outcome of listing the new file in .INDEX.yaml, so the caller can
 * report a corrupt index; the answer itself is on disk either way.
 */
export type AskAIResult =
  | { outputPath: string; thinking?: string; usage?: AIUsageInfo; index: IndexMutationResult }
  | { error: string };

/**
 * Orchestrate an AI prompt: preprocess, validate, invoke (streaming or not),
 * record usage, and write the AI file to disk.
 *
 * The answer goes in the prompt's own folder, as the next number of the
 * conversation. Nothing is written until there is an answer, so a failed or
 * cancelled request leaves the folder as it was.
 *
 * Electron-specific concerns (cancel listener, webContents.send) are handled
 * by the caller via `streamCallbacks` and `signal`.
 *
 * @param prompt            Raw prompt text from the user
 * @param humanFilePath     The prompt's HUMAN file, which must be the conversation's last turn
 * @param streamCallbacks   If non-null, use streaming; null = non-streaming invoke
 * @param signal            Optional AbortSignal for cancellation
 * @param onStreamDone      Called when streaming finishes successfully
 *
 * See: (ai_chat.md#asking-the-ai)
 * See: (ai_chat.md#where-the-response-goes)
 * See: (USER_GUIDE.md#ai-chat)
 */
export async function handleAskAI(
  prompt: string,
  humanFilePath: string,
  streamCallbacks: StreamCallbacks | null,
  signal?: AbortSignal,
  onStreamDone?: () => void,
): Promise<AskAIResult> {
  logger.log("running handleAskAI()");
  const folderPath = path.dirname(humanFilePath);
  const promptName = path.basename(humanFilePath);

  // The button is only offered on the last prompt, but the listing it is based on
  // can be out of date, and an answer to an earlier prompt would land at the end.
  if (!isLastPrompt(await fs.readdir(folderPath), promptName)) {
    return { error: `"${promptName}" is not the last prompt in this conversation, so it can't be sent to the AI. To redo it, delete the chat files that come after it.` };
  }

  const processedPrompt = await preprocessPrompt(prompt, folderPath);

  // If the prompt contains images, verify the selected model supports vision.
  // Skip this check when a scripted answer is queued (Playwright tests): we
  // won't actually call the LLM, so the model's vision capability is irrelevant.
  if (processedPrompt.images.length > 0 && !hasScriptedAnswer()) {
    const activeModel = getActiveModel();
    if (activeModel && !activeModel.vision) {
      return {
        error: `The selected model "${activeModel.name}" does not support images. Please select a vision-capable model or remove image files from your prompt.`,
      };
    }
  }

  const history = await gatherConversationHistory(humanFilePath);

  let content: string;
  let thinking: string | undefined;
  let usage: AIUsageInfo | undefined;
  const config = getConfig();

  // Apply the user's selected persona so it stays operative in conversation,
  // exactly as it does for one-shot AI Rewrite calls.
  const persona = resolveActivePersona();

  if (streamCallbacks && !hasScriptedAnswer()) {
    // ── Streaming path ──
    logger.log("running streaming AI call");
    const result = (ALLOW_DEEP_AGENTS && config.agenticMode)
      ? await streamDeepAgent(processedPrompt, history, streamCallbacks, signal, persona)
      : await streamAI(processedPrompt, history, streamCallbacks, signal, persona);
    content = result.content;
    thinking = result.thinking;
    usage = result.usage;

    // Handle cancellation: mark partial content
    if (signal?.aborted && content.length > 0) {
      content += '\n\n---\n*[Response interrupted by user]*';
    }

    onStreamDone?.();

    if (signal?.aborted && content.length === 0) {
      return { error: 'Response cancelled by user' };
    }
  } else {
    // ── Non-streaming path ──
    logger.log("running non-streaming AI call");
    const result = (ALLOW_DEEP_AGENTS && config.agenticMode)
      ? await invokeDeepAgent(processedPrompt, history, persona)
      : await invokeAI(processedPrompt, history, persona);
    content = result.content;
    thinking = result.thinking;
    usage = result.usage;
  }

  // Record token usage if available
  if (usage) {
    await recordUsage(getActiveModel(), usage.input_tokens, usage.output_tokens);
  }

  // A prompt file created by hand may be in a folder that isn't a document yet.
  // Done before the new files exist, so everything already there is listed ahead of them.
  await reconcileIndexedFiles(folderPath, true);

  const name = await createNextChatFile(folderPath, 'ai', content);
  const index = await appendToIndexYaml(folderPath, [name]);

  return { outputPath: path.join(folderPath, name), thinking, usage, index };
}

/**
 * Save an answer's reasoning as the conversation's next file, `THINK-<number>.md`,
 * and list it in .INDEX.yaml. Returns the outcome of the index update.
 *
 * Separate from {@link handleAskAI} because the user can still choose whether to
 * keep the reasoning after the answer is complete, until the streaming dialog closes.
 *
 * @param aiFilePath  The answer's AI file, whose folder holds the conversation
 *
 * See: (ai_chat.md#saving-the-reasoning)
 */
export async function saveThinking(aiFilePath: string, thinking: string): Promise<IndexMutationResult> {
  const folderPath = path.dirname(aiFilePath);
  const name = await createNextChatFile(folderPath, 'think', thinking);
  return appendToIndexYaml(folderPath, [name]);
}

/**
 * Drop a leading YAML front-matter block. Front matter is metadata, not prose — it is kept
 * out of every part of a rewrite prompt (the text being rewritten, the rest of its file, and
 * sibling documents alike), since it only distracts the model and wastes tokens.
 *
 * Uses {@link splitFrontMatter} rather than `parseFrontMatter` deliberately: a block whose
 * YAML doesn't parse is still front matter and still shouldn't reach the model, and nothing
 * here needs the parsed values.
 */
function stripFrontMatter(text: string): string {
  return splitFrontMatter(text)?.body ?? text;
}

/**
 * Builds above/below document context from sibling md/txt files ordered by .INDEX.yaml.
 * Skips the current file and non-markdown/text files. Returns empty strings if the index
 * can't be read, fullDocContext is disabled, or no sibling yielded any text.
 *
 * Each half carries its own blank-line separator so callers can concatenate it directly
 * against the rest of the prompt. {@link runRewrite} is what wraps these in `<context>`,
 * since it also holds the other kind of surrounding material — the rest of the current
 * file, when only a selection is being rewritten.
 *
 * See: (document_mode.md#overview)
 * See: (USER_GUIDE.md#full-document-context)
 */
async function buildDocumentContext(
  filePath: string,
  hasIndexFile: boolean,
): Promise<{ aboveContent: string; belowContent: string }> {
  const empty = { aboveContent: '', belowContent: '' };
  if (!hasIndexFile) return empty;

  const config = getConfig();
  if (!config.fullDocContext) return empty;

  const folderPath = path.dirname(filePath);
  const currentFileName = path.basename(filePath);
  const indexYaml = await readIndexYaml(folderPath);
  if (!indexYaml?.files) return empty;

  const supportedExts = new Set(['.md', '.txt']);
  const currentIndex = indexYaml.files.findIndex((e) => e.name === currentFileName);

  const readFile = async (name: string): Promise<string> => {
    try {
      return stripFrontMatter(await fs.readFile(path.join(folderPath, name), 'utf8')).trim();
    } catch {
      return '';
    }
  };

  const aboveParts: string[] = [];
  const belowParts: string[] = [];

  for (let i = 0; i < indexYaml.files.length; i++) {
    const entry = indexYaml.files[i];
    if (entry!.name === currentFileName) continue;
    if (!supportedExts.has(path.extname(entry!.name).toLowerCase())) continue; 
    const text = await readFile(entry!.name); 
    if (!text) continue;
    if (i < currentIndex) aboveParts.push(text);
    else belowParts.push(text);
  }

  const aboveContent = aboveParts.length > 0 ? aboveParts.join('\n\n') + '\n\n' : '';
  const belowContent = belowParts.length > 0 ? '\n\n' + belowParts.join('\n\n') : '';
  return { aboveContent, belowContent };
}

/**
 * Run a rewrite prompt through the AI, streaming when callbacks are provided.
 *
 * Mirrors the streaming/non-streaming branching in {@link handleAskAI} so the
 * AI Rewrite buttons can drive the same StreamingDialog as Ask AI. Scripted
 * (test) answers always take the non-streaming path so no stream events fire.
 */
async function invokeRewrite(
  prompt: PreprocessResult,
  persona: string | undefined,
  streamCallbacks: StreamCallbacks | null,
  signal?: AbortSignal,
  onStreamDone?: () => void,
): Promise<AIInvokeResult> {
  const config = getConfig();
  const useDeepAgent = ALLOW_DEEP_AGENTS && config.agenticMode;

  if (streamCallbacks && !hasScriptedAnswer()) {
    const result = useDeepAgent
      ? await streamDeepAgent(prompt, [], streamCallbacks, signal, persona)
      : await streamAI(prompt, [], streamCallbacks, signal, persona);
    onStreamDone?.();
    return result;
  }

  return useDeepAgent ? await invokeDeepAgent(prompt, [], persona) : await invokeAI(prompt, [], persona);
}

/**
 * Shared core of the AI Rewrite handlers: ensures the local server is running,
 * resolves the persona, assembles the rewrite prompt (instruction + document
 * context + the content to rewrite), invokes the model, and records usage.
 *
 * Returns the raw rewritten text from the model — callers handle any splicing
 * — or a clean error when the user cancels before any content streams.
 *
 * @param promptInstruction  The leading instruction (e.g. {@link AI_REWRITE_PROMPT}).
 * @param innerContent       The text placed inside the `<content>` tags — i.e. exactly
 *                           the text to be rewritten, and nothing else.
 * @param localContext       For a selection rewrite, the rest of the current file split
 *                           around the selection. It joins the sibling documents inside
 *                           `<context>`, so `<content>` means the same thing on both
 *                           paths and no third level of tags is needed.
 */
async function runRewrite(
  promptInstruction: string,
  innerContent: string,
  filePath: string,
  hasIndexFile: boolean,
  streamCallbacks: StreamCallbacks | null,
  signal?: AbortSignal,
  onStreamDone?: () => void,
  localContext?: { before: string; after: string },
): Promise<{ content: string; usage?: AIUsageInfo } | { error: string }> {
  // Resolve the persona. It's woven into the system prompt by the invocation
  // layer (see resolveActivePersona/buildSystemPrompt), so it's no longer
  // prefixed to the prompt text here. Undefined when the user hasn't selected
  // one, which leaves the persona section out entirely, just as in AI Chat.
  const persona = resolveActivePersona();

  const { aboveContent, belowContent } = await buildDocumentContext(filePath, hasIndexFile);

  // Everything surrounding the text to rewrite, in document order: sibling documents on
  // the outside, the rest of the current file (selection rewrites only) on the inside.
  const before = aboveContent + (localContext?.before ?? '');
  const after = (localContext?.after ?? '') + belowContent;

  // A selection can begin or end mid-line, so its tags hug the text exactly rather than
  // introducing newlines the splice would have to account for.
  const contentBlock = localContext
    ? `<content>${innerContent}</content>`
    : `<content>\n${innerContent}\n</content>`;

  // Explains <ai> interjections too, but only if the text being rewritten has any.
  const instruction = buildRewriteInstruction(promptInstruction, innerContent);

  // Ordering matters as much as the tags here. When there is surrounding material the
  // context comes FIRST and the instructions come last, so the final thing the model
  // reads is "rewrite only <content>" rather than a wall of sibling prose — leading with
  // the instruction instead makes models rewrite the entire context. Without surrounding
  // material there is no <context> block (and no note explaining one), and the content is
  // short enough that the instruction can lead as before.
  const prompt: PreprocessResult = {
    text: before || after
      ? `<context>\n${before}${contentBlock}${after}\n</context>\n\n${AI_REWRITE_CONTEXT_NOTE}\n\n${instruction}`
      : `${instruction}\n\n${contentBlock}`,
    images: [],
  };

  const result = await invokeRewrite(prompt, persona, streamCallbacks, signal, onStreamDone);

  // If the user cancelled before any content streamed, surface a clean error.
  if (signal?.aborted && result.content.length === 0) {
    return { error: 'Rewrite cancelled by user' };
  }

  // Record token usage if available
  if (result.usage) {
    await recordUsage(getActiveModel(), result.usage.input_tokens, result.usage.output_tokens);
  }

  return { content: result.content, usage: result.usage };
}

/**
 * Rewrite content using the configured AI rewrite prompt.
 * Returns the rewritten text and optional usage info.
 *
 * When `streamCallbacks` is provided, tokens are streamed to the renderer so
 * the StreamingDialog can show live progress (see {@link invokeRewrite}).
 *
 * See: (USER_GUIDE.md#how-to-use-rewrite)
 */
export async function handleRewriteContent(
  content: string,
  filePath: string,
  hasIndexFile: boolean,
  streamCallbacks: StreamCallbacks | null = null,
  signal?: AbortSignal,
  onStreamDone?: () => void,
): Promise<{ rewrittenContent: string; usage?: AIUsageInfo } | { error: string }> {
  // Send only the body, then put the front matter back verbatim: the returned string
  // replaces the whole file, so dropping the block here would delete the file's
  // properties the moment the user accepts the rewrite.
  const frontMatter = splitFrontMatter(content);

  const result = await runRewrite(
    AI_REWRITE_PROMPT,
    frontMatter?.body ?? content,
    filePath,
    hasIndexFile,
    streamCallbacks,
    signal,
    onStreamDone,
  );
  if ('error' in result) return result;

  const rewrittenContent = frontMatter
    ? assembleFrontMatter(frontMatter.yamlStr, result.content)
    : result.content;

  return { rewrittenContent, usage: result.usage };
}

/**
 * Rewrite a selected region of content using the configured AI rewrite prompt.
 * Only the selection goes in `<content>`; the text on either side of it is sent as
 * surrounding context (see {@link runRewrite}). The AI returns only the rewritten
 * selection, which is spliced back in using the original character offsets.
 *
 * See: (USER_GUIDE.md#rewriting-a-selection)
 */
export async function handleRewriteContentSection(
  content: string,
  selectionFrom: number,
  selectionTo: number,
  filePath: string,
  hasIndexFile: boolean,
  streamCallbacks: StreamCallbacks | null = null,
  signal?: AbortSignal,
  onStreamDone?: () => void,
): Promise<{ rewrittenContent: string; usage?: AIUsageInfo } | { error: string }> {
  const result = await runRewrite(
    AI_REWRITE_SELECTION_PROMPT,
    content.slice(selectionFrom, selectionTo),
    filePath,
    hasIndexFile,
    streamCallbacks,
    signal,
    onStreamDone,
    // Splicing below uses offsets into the original `content`, so stripping front matter
    // from the context shown to the model can't disturb it.
    { before: stripFrontMatter(content.slice(0, selectionFrom)), after: content.slice(selectionTo) },
  );
  if ('error' in result) return result;

  // Splice the rewritten portion back into the original content using offsets
  const rewrittenContent =
    content.slice(0, selectionFrom) +
    result.content +
    content.slice(selectionTo);

  return { rewrittenContent, usage: result.usage };
}

/** Result of startChatTurn. `index` is set when .INDEX.yaml couldn't be created or updated. */
export type StartChatTurnResult =
  | { filePath: string }
  | { error: string; index?: IndexMutationResult };

/**
 * Create the empty HUMAN file for the conversation's next prompt, switching the
 * folder to Document Mode first when it isn't a document yet.
 *
 * - `new` starts a conversation, and refuses when the folder already holds one.
 * - `continue` adds to the folder's conversation. When its last turn is a prompt
 *   that hasn't been answered, that file is returned instead of a second one.
 *
 * See: (ai_chat.md#starting-a-conversation)
 * See: (ai_chat.md#continuing-a-conversation)
 * See: (USER_GUIDE.md#ai-chat)
 */
export async function startChatTurn(folderPath: string, mode: ChatTurnMode): Promise<StartChatTurnResult> {
  const last = lastChatTurn(await fs.readdir(folderPath));
  if (last && mode === 'new') {
    return { error: `This folder already contains an AI conversation (found a file named "${last.name}"). Use the "Continue AI Chat..." button to add to it, or navigate to a different folder to start a new chat.` };
  }
  if (last?.role === 'human') {
    return { filePath: path.join(folderPath, last.name) };
  }

  // Before the file is created: refuses (leaving the folder alone) when the index
  // is corrupt, and lists everything already there ahead of the new file.
  const ensured = await reconcileIndexedFiles(folderPath, true);
  if (!ensured.success) {
    return { error: ensured.error ?? 'Could not enable Document Mode for this folder', index: ensured };
  }

  const name = await createNextChatFile(folderPath, 'human', '');
  const index = await appendToIndexYaml(folderPath, [name]);
  if (!index.success) {
    return { error: index.error ?? 'Could not add the new file to the document', index };
  }
  return { filePath: path.join(folderPath, name) };
}
