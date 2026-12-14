/**
 * AI utility functions for MkBrowser.
 * This module runs in the main process only — never import from the renderer.
 *
 * The Ask AI, Reply, and AI Chat thread-gathering logic lives here.
 * See: (ai_chat.md#code-map)
 */

import path from 'node:path';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import { fdir } from 'fdir';
import { HumanMessage, AIMessage, type BaseMessage } from '@langchain/core/messages';
import { getConfig } from '../configMgr';
import { recordUsage } from './usageTracker';
import { getActiveModel, AI_PROVIDER_KEY_VARS } from './aiModel';
import { AI_REWRITE_PROMPT, AI_REWRITE_SELECTION_PROMPT, AI_REWRITE_CONTEXT_NOTE, buildRewriteInstruction } from '../../shared/ai/aiPrompts';
import { preprocessPrompt, type PreprocessResult } from './promptPreprocess';
import { ALLOW_DEEP_AGENTS, invokeDeepAgent, streamDeepAgent } from './deepAgent';
import { readIndexYaml } from '../indexFile';
import { splitFrontMatter, assembleFrontMatter } from '../../shared/frontMatterUtil';
import { HUMAN_FILENAME, AI_FILENAME, THINK_FILENAME } from '../../shared/specialFiles';
import { invokeAI, streamAI, resolveActivePersona, hasScriptedAnswer, type AIUsageInfo, type AIInvokeResult, type StreamCallbacks } from './langGraph';
import { logger } from '../../shared/logUtil';
import { readAiHint } from './aiHint';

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
    return 'AI service is temporarily unavailable — please try again later.';
  if (/timeout|timed?.?out|ETIMEDOUT|ECONNABORTED/i.test(raw))
    return 'AI request timed out — please try again.';
  if (/ENOTFOUND|ECONNREFUSED|network|fetch failed/i.test(raw))
    return 'Could not reach the AI service — check your network connection.';

  // Strip very long SDK error prefixes to keep the message readable
  const short = raw.replace(/^\[\w+ Error\]:\s*/i, '').slice(0, 200);
  return short || 'An unknown AI error occurred.';
}

/**
 * Find the first available folder name of the form `<baseName>`, `<baseName>1`,
 * `<baseName>2`, etc. inside `parentDir`. Probes successive candidate names with
 * existsSync until an unused one is found.
 *
 * @param parentDir  Directory to scan for existing numbered subfolders.
 * @param baseName   Base folder name, e.g. "A".
 * @returns          Full absolute path for the first available folder.
 *
 * See: (ai_chat.md#folder-layout-of-a-conversation)
 * See: (USER_GUIDE.md#7-branching-visibility-at-a-glance)
 */
export async function findNextNumberedFolder(parentDir: string, baseName: string): Promise<string> {
  // Try bare baseName first (e.g. "A"), then "A1", "A2", ...
  const bare = path.join(parentDir, baseName);
  if (!existsSync(bare)) {
    return bare;
  }
  for (let i = 1; ; i++) {
    const candidate = path.join(parentDir, `${baseName}${i}`);
    if (!existsSync(candidate)) {
      return candidate;
    }
  }
}

/**
 * Find the first available filename of the form `<baseName>.md`, `<baseName>1.md`,
 * `<baseName>2.md`, etc. inside `dir`. Uses fdir to scan existing filenames.
 *
 * @param dir       Directory to scan (must already exist).
 * @param baseName  Base name without extension, e.g. "AI".
 * @returns         Full absolute path for the first available file.
 */
export async function findNextNumberedFile(dir: string, baseName: string): Promise<string> {
  let existingFiles: string[] = [];
  try {
    existingFiles = await new fdir()
      .withFullPaths()
      .withMaxDepth(0)
      .crawl(dir)
      .withPromise();
  } catch {
    // Directory might be empty or just created — treat as no existing files
  }

  const existingNames = new Set(existingFiles.map((f) => path.basename(f)));

  // Try <baseName>.md first, then <baseName>1.md, <baseName>2.md, ...
  const primaryName = `${baseName}.md`;
  if (!existingNames.has(primaryName)) {
    return path.join(dir, primaryName);
  }

  let counter = 1;
  for (;;) {
    const candidate = `${baseName}${counter}.md`;
    if (!existingNames.has(candidate)) {
      return path.join(dir, candidate);
    }
    counter++;
  }
}

/**
 * Walk up the folder hierarchy from the current HUMAN.md's parent folder to
 * gather all prior conversation turns. Each turn folder is expected to contain
 * exactly one of AI.md or HUMAN.md; walking stops at the first folder that
 * contains neither, or when it would add two HUMAN.md turns in a row (the
 * conversation root was the previous folder, and this HUMAN.md belongs to some
 * other chat higher up the tree). `gatherThreadEntries` stops by the same rule,
 * so the model is sent the same turns the AI Chat tab shows. A folder
 * containing both files is an error.
 *
 * Returns messages in chronological order (oldest first), ready to pass as
 * the `history` parameter to `invokeAI` / `streamAI`.
 *
 * @param currentHumanFolder  Absolute path of the folder containing the
 *                            current HUMAN.md (the one the user clicked
 *                            "Ask AI" on). This folder itself is NOT included
 *                            in the history — its content is the new prompt.
 *
 * See: (ai_chat.md#what-gets-sent-to-the-model)
 */
export async function gatherConversationHistory(
  currentHumanFolder: string
): Promise<BaseMessage[]> {
  const history: BaseMessage[] = [];

  // Start walking from the parent of the current H-folder
  let walker = path.dirname(currentHumanFolder);

  // The turn just below `walker`; starts as 'human' because the current prompt is one.
  let lastAddedRole: 'ai' | 'human' = 'human';

  for (;;) {

    const aiFileExists = existsSync(path.join(walker, AI_FILENAME));
    const humanFileExists = existsSync(path.join(walker, HUMAN_FILENAME));

    if (aiFileExists && humanFileExists) {
      // throw error to user saying there cannot be both files
      throw new Error(`Folder "${walker}" contains BOTH AI.md and HUMAN.md, which is unexpected. Please ensure each conversation turn folder contains only one of these files.`);
    }

    if (aiFileExists) {
      // Agent folder — look for AI.md
      const aiFile = path.join(walker, AI_FILENAME);
      try {
        const content = await fs.readFile(aiFile, 'utf-8');
        history.unshift(new AIMessage(content));
        lastAddedRole = 'ai';
      } catch {
        // AI.md missing or unreadable — stop here
        break;
      }
    } else if (humanFileExists) {
      // Two consecutive HUMAN.md files means we've gone past the top of the conversation
      if (lastAddedRole === 'human') {
        break;
      }
      // Human folder — look for HUMAN.md
      const humanFile = path.join(walker, HUMAN_FILENAME);
      try {
        const rawContent = await fs.readFile(humanFile, 'utf-8');
        // Historical turns: includeImages=false to avoid re-sending costly images
        const processed = await preprocessPrompt(rawContent, walker, false);
        history.unshift(new HumanMessage(processed.text));
        lastAddedRole = 'human';
      } catch {
        // HUMAN.md missing or unreadable — stop here
        break;
      }
    } else {
      // Folder has neither AI.md nor HUMAN.md — we've reached the conversation root
      break;
    }

    // Move up one level
    walker = path.dirname(walker);
  }

  return history;
}

/** Result of handleAskAI — either a success with paths and usage, or an error. */
export type AskAIResult =
  | { outputPath: string; responseFolder: string; usage?: AIUsageInfo }
  | { error: string };

/**
 * Orchestrate an AI prompt: preprocess, validate, invoke (streaming or not),
 * record usage, and write AI.md / THINK.md to disk.
 *
 * Electron-specific concerns (cancel listener, webContents.send) are handled
 * by the caller via `streamCallbacks` and `signal`.
 *
 * @param prompt            Raw prompt text from the user
 * @param parentFolderPath  Folder containing the HUMAN.md (its own H folder, or
 *                          the chat's root folder for the first turn). The
 *                          response goes in a new A/ (A1/, …) folder inside it.
 * @param streamCallbacks   If non-null, use streaming; null = non-streaming invoke
 * @param signal            Optional AbortSignal for cancellation
 * @param onStreamDone      Called when streaming finishes successfully
 * @param onStreamError     Called when streaming throws (before re-throw)
 *
 * See: (ai_chat.md#asking-the-ai)
 * See: (ai_chat.md#where-the-response-goes)
 * See: (USER_GUIDE.md#ai-chat)
 */
export async function handleAskAI(
  prompt: string,
  parentFolderPath: string,
  streamCallbacks: StreamCallbacks | null,
  signal?: AbortSignal,
  onStreamDone?: () => void,
  onStreamError?: (err: unknown) => void,
): Promise<AskAIResult> {
  logger.log("running handleAskAI()");
  // Preprocess the prompt first (before creating folders) so we can
  // detect images and validate vision support before any side effects.
  const processedPrompt = await preprocessPrompt(prompt, parentFolderPath);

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

  // Find the next available response folder: A/, A1/, A2/, ...
  const responseFolder = await findNextNumberedFolder(parentFolderPath, 'A');

  // Create the response folder
  await fs.mkdir(responseFolder, { recursive: true });

  // Response always goes into AI.md inside the numbered folder
  const outputPath = path.join(responseFolder, AI_FILENAME);

  // Gather conversation history from the folder hierarchy
  const history = await gatherConversationHistory(parentFolderPath);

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
    try {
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
    } catch (streamErr) {
      onStreamError?.(streamErr);
      throw streamErr;
    }

    // If aborted with no content, clean up the empty response folder
    if (signal?.aborted && content.length === 0) {
      try { await fs.rm(responseFolder, { recursive: true }); } catch { /* ignore */ }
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

  // Write the response
  await fs.writeFile(outputPath, content, 'utf-8');

  // Write thinking content (if any) to THINK.md alongside AI.md
  if (thinking && thinking.length > 0) {
    const thinkingPath = path.join(responseFolder, THINK_FILENAME);
    await fs.writeFile(thinkingPath, thinking, 'utf-8');
  }

  return { outputPath, responseFolder, usage };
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
  onStreamError?: (err: unknown) => void,
): Promise<AIInvokeResult> {
  const config = getConfig();
  const useDeepAgent = ALLOW_DEEP_AGENTS && config.agenticMode;

  if (streamCallbacks && !hasScriptedAnswer()) {
    try {
      const result = useDeepAgent
        ? await streamDeepAgent(prompt, [], streamCallbacks, signal, persona)
        : await streamAI(prompt, [], streamCallbacks, signal, persona);
      onStreamDone?.();
      return result;
    } catch (streamErr) {
      onStreamError?.(streamErr);
      throw streamErr;
    }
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
  onStreamError?: (err: unknown) => void,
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

  const result = await invokeRewrite(prompt, persona, streamCallbacks, signal, onStreamDone, onStreamError);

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
  onStreamError?: (err: unknown) => void,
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
    onStreamError,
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
  onStreamError?: (err: unknown) => void,
): Promise<{ rewrittenContent: string; usage?: AIUsageInfo } | { error: string }> {
  const result = await runRewrite(
    AI_REWRITE_SELECTION_PROMPT,
    content.slice(selectionFrom, selectionTo),
    filePath,
    hasIndexFile,
    streamCallbacks,
    signal,
    onStreamDone,
    onStreamError,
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

/**
 * Create a reply-to-AI folder with an empty HUMAN.md.
 * If createSubFolder is true, finds the next numbered H/ folder;
 * otherwise creates HUMAN.md directly in parentFolderPath (how "New AI Chat"
 * starts a conversation).
 *
 * See: (ai_chat.md#replying-to-the-ai)
 * See: (ai_chat.md#starting-a-conversation)
 * See: (USER_GUIDE.md#replying-in-a-thread)
 */
export async function handleReplyToAI(
  parentFolderPath: string,
  createSubFolder: boolean,
): Promise<{ folderPath: string; filePath: string } | { error: string }> {
  if (createSubFolder) {
    // Find the next available human folder: H/, H1/, H2/, ...
    const humanFolder = await findNextNumberedFolder(parentFolderPath, 'H');

    // Create the folder
    await fs.mkdir(humanFolder, { recursive: true });

    // Create an empty HUMAN.md inside it
    const filePath = path.join(humanFolder, HUMAN_FILENAME);
    await fs.writeFile(filePath, '', 'utf-8');

    return { folderPath: humanFolder, filePath };
  } else {
    // Create HUMAN.md directly in the parent folder
    const filePath = path.join(parentFolderPath, HUMAN_FILENAME);

    // Check if HUMAN.md already exists
    try {
      await fs.access(filePath);
      return { error: 'HUMAN.md already exists in this folder' };
    } catch {
      // File doesn't exist — proceed
    }

    await fs.writeFile(filePath, '', 'utf-8');
    return { folderPath: parentFolderPath, filePath };
  }
}

/**
 * A single entry in an AI conversation thread.
 *
 * See: (ai_chat.md#how-the-thread-is-gathered)
 */
export interface ThreadEntry {
  role: 'human' | 'ai';
  folderPath: string;
  filePath: string;
  fileName: string;
  modifiedTime: number;
  createdTime: number;
}

/**
 * A conversation branch folder ("A*" (AI) / "H*" (Human)) where the gathered
 * thread stops: directly underneath its last turn, at a fork (several branch
 * folders) or at a single branch folder that holds no turn file. The ThreadView
 * lists these as clickable choices for which branch to follow.
 *
 * See: (ai_chat.md#how-the-thread-is-gathered)
 */
export interface ThreadChildFolder {
  /** Role implied by the folder name's first character (H=human, A=ai) */
  role: 'human' | 'ai';
  /** Folder name (e.g. "A", "A1", "H") */
  name: string;
  /** Absolute path to the folder */
  path: string;
  /** Short preview snippet from the folder's HUMAN.md / AI.md, if any */
  aiHint?: string;
}

/**
 * Matches conversation branch folder names: H, A, H1, A2, etc.
 *
 * See: (ai_chat.md#folder-layout-of-a-conversation)
 * See: (USER_GUIDE.md#11-minimal-path-depth-ha-convention)
 */
const THREAD_CHILD_FOLDER_RE = /^[AH]\d*$/;

/**
 * List the conversation branch folders ("A*" / "H*") directly underneath
 * folderPath, sorted naturally by name.
 *
 * See: (ai_chat.md#how-the-thread-is-gathered)
 */
async function gatherThreadChildFolders(folderPath: string): Promise<ThreadChildFolder[]> {
  const childFolders: ThreadChildFolder[] = [];
  try {
    const dirents = await fs.readdir(folderPath, { withFileTypes: true });
    for (const dirent of dirents) {
      if (dirent.isDirectory() && THREAD_CHILD_FOLDER_RE.test(dirent.name)) {
        const childPath = path.join(folderPath, dirent.name);
        childFolders.push({
          role: dirent.name.startsWith('H') ? 'human' : 'ai',
          name: dirent.name,
          path: childPath,
          aiHint: await readAiHint(childPath, dirent.name),
        });
      }
    }
  } catch {
    // Folder unreadable — treat as having no children
  }
  childFolders.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  return childFolders;
}

/**
 * Walk up the H/A folder hierarchy from folderPath, collecting
 * HUMAN.md / AI.md entries in chronological (top-down) order, then drill down
 * from folderPath through single branch folders to append the turns that
 * follow it.  Also returns the conversation branch folders ("A*" / "H*")
 * where the drill-down stopped (a fork, or a branch folder with no turn file)
 * so the caller can let the user choose which branch to follow.
 *
 * See: (ai_chat.md#how-the-thread-is-gathered)
 * See: (USER_GUIDE.md#chat-thread-view)
 */
export async function gatherThreadEntries(
  folderPath: string,
): Promise<{ isThread: boolean; entries: ThreadEntry[]; childFolders: ThreadChildFolder[] }> {
  // Check whether folderPath is part of a thread at all
  const humanFilePath = path.join(folderPath, HUMAN_FILENAME);
  const isHumanFolder = await fs.access(humanFilePath).then(() => true).catch(() => false);

  const aiFilePath = path.join(folderPath, AI_FILENAME);
  const isAIFolder = await fs.access(aiFilePath).then(() => true).catch(() => false);

  if (!isHumanFolder && !isAIFolder) {
    return { isThread: false, entries: [], childFolders: [] };
  }

  const entries: ThreadEntry[] = [];
  let walker = folderPath;
  let lastAddedRole: 'ai' | 'human' | null = null;

  for (;;) {
    const walkerHumanFile = path.join(walker, HUMAN_FILENAME);
    const walkerIsHuman = await fs.access(walkerHumanFile).then(() => true).catch(() => false);

    const walkerAiFile = path.join(walker, AI_FILENAME);
    const walkerIsAI = await fs.access(walkerAiFile).then(() => true).catch(() => false);

    if (walkerIsAI) {
      try {
        const stat = await fs.stat(walkerAiFile);
        entries.unshift({
          role: 'ai',
          folderPath: walker,
          filePath: walkerAiFile,
          fileName: AI_FILENAME,
          modifiedTime: stat.mtimeMs,
          createdTime: stat.birthtimeMs,
        });
        lastAddedRole = 'ai';
      } catch {
        break;
      }
    } else if (walkerIsHuman) {
      // Two consecutive HUMAN.md files means we've hit the top of the conversation
      if (lastAddedRole === 'human') {
        break;
      }
      try {
        const stat = await fs.stat(walkerHumanFile);
        entries.unshift({
          role: 'human',
          folderPath: walker,
          filePath: walkerHumanFile,
          fileName: HUMAN_FILENAME,
          modifiedTime: stat.mtimeMs,
          createdTime: stat.birthtimeMs,
        });
        lastAddedRole = 'human';
      } catch {
        break;
      }
    } else {
      break;
    }

    walker = path.dirname(walker);
  }

  // Drill downward from folderPath: as long as there is exactly one
  // conversation branch folder, follow it and append its turn so the thread
  // also shows the future of the conversation.  Stop at a fork (multiple
  // branch folders mean we can't know which path to follow) or at the tail,
  // returning whatever branch folders remain as clickable choices.
  let childFolders = await gatherThreadChildFolders(folderPath);
  while (childFolders.length === 1) {
    const childPath = childFolders[0]!.path; 

    const childAiFile = path.join(childPath, AI_FILENAME);
    const childIsAI = await fs.access(childAiFile).then(() => true).catch(() => false);

    const childHumanFile = path.join(childPath, HUMAN_FILENAME);
    const childIsHuman = await fs.access(childHumanFile).then(() => true).catch(() => false);

    let entry: ThreadEntry | null = null;
    try {
      if (childIsAI) {
        const stat = await fs.stat(childAiFile);
        entry = {
          role: 'ai',
          folderPath: childPath,
          filePath: childAiFile,
          fileName: AI_FILENAME,
          modifiedTime: stat.mtimeMs,
          createdTime: stat.birthtimeMs,
        };
      } else if (childIsHuman) {
        const stat = await fs.stat(childHumanFile);
        entry = {
          role: 'human',
          folderPath: childPath,
          filePath: childHumanFile,
          fileName: HUMAN_FILENAME,
          modifiedTime: stat.mtimeMs,
          createdTime: stat.birthtimeMs,
        };
      }
    } catch {
      // stat failed — treat as no turn file
    }

    // Folder has no turn file — leave it as a clickable child instead
    if (!entry) break;

    entries.push(entry);
    childFolders = await gatherThreadChildFolders(childPath);
  }

  return { isThread: true, entries, childFolders };
}
