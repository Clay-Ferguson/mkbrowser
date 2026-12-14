/**
 * The naming convention for AI conversation files, and pure helpers over it.
 * Importable from both the main process and the renderer.
 *
 * A conversation is one Document Mode folder holding numbered files —
 * `HUMAN-001.md`, `AI-002.md`, `THINK-003.md`, `HUMAN-004.md`, … — that share a
 * single number sequence. The number in the name is what orders the
 * conversation; the folder's .INDEX.yaml only decides how it is displayed.
 *
 * NOTE: This file must NOT import Node.js modules (e.g. 'node:fs') because
 * it is also bundled into the renderer (browser) process.
 *
 * See: (ai_chat.md#files-of-a-conversation)
 * See: (USER_GUIDE.md#ai-chat)
 */

/** Who a chat file belongs to. `think` is an AI turn's reasoning, not a turn of its own. */
export type ChatFileRole = 'human' | 'ai' | 'think';

/** A chat file's name, taken apart. */
export interface ChatFileName {
  role: ChatFileRole;
  ordinal: number;
}

const ROLE_PREFIX: Record<ChatFileRole, string> = { human: 'HUMAN', ai: 'AI', think: 'THINK' };

const PREFIX_ROLE: Record<string, ChatFileRole> = { HUMAN: 'human', AI: 'ai', THINK: 'think' };

/** Numbers are zero-padded to this width; past 999 they simply get longer. */
const ORDINAL_WIDTH = 3;

/** Matches `HUMAN-001.md`, `AI-002.md`, `THINK-003.md` (case-sensitive). */
const CHAT_FILE_REGEX = /^(HUMAN|AI|THINK)-(\d{3,})\.md$/;

/** Parses a chat file name (not a path), or returns null when `name` isn't one. */
export function parseChatFileName(name: string): ChatFileName | null {
  const match = CHAT_FILE_REGEX.exec(name);
  const role = PREFIX_ROLE[match?.[1] ?? ''];
  return match && role ? { role, ordinal: Number(match[2]) } : null;
}

/** Builds a chat file name, e.g. `('human', 1)` → `HUMAN-001.md`. */
export function chatFileName(role: ChatFileRole, ordinal: number): string {
  return `${ROLE_PREFIX[role]}-${String(ordinal).padStart(ORDINAL_WIDTH, '0')}.md`;
}

/** The number for the next file of the conversation among `names`: one past the highest in use. */
export function nextChatOrdinal(names: readonly string[]): number {
  return names.reduce((max, name) => Math.max(max, parseChatFileName(name)?.ordinal ?? 0), 0) + 1;
}

/** A turn of the conversation: a human prompt or an AI answer. */
export interface ChatTurn {
  name: string;
  role: 'human' | 'ai';
  ordinal: number;
}

/**
 * The human and AI turns among `names`, in conversation order. THINK files are
 * left out: they accompany an AI turn and are never part of the exchange.
 */
export function listChatTurns(names: readonly string[]): ChatTurn[] {
  const turns: ChatTurn[] = [];
  for (const name of names) {
    const parsed = parseChatFileName(name);
    if (parsed && parsed.role !== 'think') turns.push({ name, role: parsed.role, ordinal: parsed.ordinal });
  }
  return turns.sort((a, b) => a.ordinal - b.ordinal);
}

/** The most recent human or AI turn among `names`, or null when there is no conversation. */
export function lastChatTurn(names: readonly string[]): ChatTurn | null {
  return listChatTurns(names).at(-1) ?? null;
}

/**
 * True when `name` is a human prompt with no later turn after it — the only
 * prompt that can be sent to the AI, since an answer is always appended to the
 * end of the conversation.
 *
 * See: (ai_chat.md#asking-the-ai)
 */
export function isLastPrompt(names: readonly string[], name: string): boolean {
  const last = lastChatTurn(names);
  return last !== null && last.role === 'human' && last.name === name;
}

/**
 * True for a human prompt (`HUMAN-001.md`), answered or not. Prompts are always
 * edited inline in the folder listing, so that writing one looks like a chat.
 *
 * See: (ai_chat.md#editing-a-prompt)
 */
export function isHumanFile(name: string): boolean {
  return parseChatFileName(name)?.role === 'human';
}

/**
 * True for an AI turn's reasoning (`THINK-003.md`), which starts out collapsed so
 * it doesn't push the next prompt away from the answer it follows.
 *
 * See: (ai_chat.md#where-the-response-goes)
 */
export function isThinkFile(name: string): boolean {
  return parseChatFileName(name)?.role === 'think';
}
