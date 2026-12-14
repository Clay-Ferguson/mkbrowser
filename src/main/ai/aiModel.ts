import { ChatOpenAI } from "@langchain/openai";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { ChatAnthropic } from "@langchain/anthropic";
import { getConfig } from '../configMgr';
import type { AIModelConfig, AIProvider } from '../../shared/shared';
import { createDebugLog } from "./aiLog";
import { aiFileLogCallbacks } from "./aiFileLog";

const debugLog = createDebugLog('aiModel');

/** Shown (via the thrown error) when an AI request is made before any model is defined/selected. */
export const NO_MODEL_CONFIGURED_MESSAGE =
  'No AI model is configured. Open AI Settings → Configure Models to add one.';

/**
 * The environment variable each provider's API key is read from.
 *
 * See: (USER_GUIDE.md#api-keys-for-cloud-providers)
 */
export const AI_PROVIDER_KEY_VARS: Record<AIProvider, string> = {
  ANTHROPIC: 'ANTHROPIC_API_KEY',
  OPENAI: 'OPENAI_API_KEY',
  GOOGLE: 'GOOGLE_API_KEY',
};

/**
 * How many times a failed request is retried before the error reaches the user.
 * LangChain's default of 6 backs off for one to two minutes, and it retries every
 * 5xx and connection failure, including permanent ones: llama.cpp answers 500 when
 * sent an image without an mmproj loaded. Nothing reports the retries, so for all
 * that time the streaming dialog just looks hung.
 *
 * See: (ai_chat.md#when-a-request-fails)
 */
const MAX_RETRIES = 2;

/** Trim and lowercase a model name for case-insensitive lookups. */
function normalizeKey(name: string): string {
  return name.trim().toLowerCase();
}

// NOTE: Local inference is served by a llama.cpp `llama-server` (or LM Studio)
// the user runs themselves, configured as an OpenAI-compatible model with a
// localhost Base URL. MkBrowser never starts, stops, or otherwise manages that
// process — it only talks to whatever is listening at the model's Base URL.
// See: (USER_GUIDE.md#configuring-ai-models)

/**
 * Resolve the active model definition from config, or throw when none is
 * configured. There is no fallback model: the user must define one in the
 * AI Models tab before AI works.
 *
 * See: (USER_GUIDE.md#ai-model)
 */
export function getActiveModelConfig(): AIModelConfig {
  const model = getActiveModel();
  if (!model) {
    debugLog('getActiveModelConfig → no active model configured');
    throw new Error(NO_MODEL_CONFIGURED_MESSAGE);
  }
  debugLog('getActiveModelConfig → provider:', model.provider, 'model:', model.model, 'baseUrl:', model.baseUrl ?? '(default)');
  return model;
}

/**
 * Create the appropriate LangChain chat model based on the active config.
 *
 * `aiFileLogCallbacks` is attached here as a *constructor* callback, which
 * makes it apply to every invocation of the returned model — and it survives
 * both `.bindTools()` and being handed to `createDeepAgent({ model })`. Since
 * all four invocation paths (invokeAI/streamAI/invokeDeepAgent/streamDeepAgent)
 * build their model here, this one line is the entire wiring for the on-disk
 * prompt/response log. See aiFileLog.ts.
 *
 * See: (USER_GUIDE.md#ai-model)
 */
export function createChatModel() {
  const { provider, model, baseUrl } = getActiveModelConfig();
  debugLog('createChatModel → provider:', provider, 'model:', model);
  if (provider === 'OPENAI') {
    if (baseUrl) {
      // OpenAI-compatible endpoint (often a local llama.cpp / LM Studio server,
      // which ignores the key). ChatOpenAI throws "Missing credentials" without
      // one, so fall back to a placeholder when OPENAI_API_KEY isn't set.
      return new ChatOpenAI({
        model,
        apiKey: process.env[AI_PROVIDER_KEY_VARS.OPENAI] || 'no-key',
        configuration: { baseURL: baseUrl },
        maxRetries: MAX_RETRIES,
        callbacks: aiFileLogCallbacks,
      });
    }
    warnIfApiKeyMissing(AI_PROVIDER_KEY_VARS.OPENAI);
    return new ChatOpenAI({ model, maxRetries: MAX_RETRIES, callbacks: aiFileLogCallbacks });
  }
  if (provider === 'GOOGLE') {
    warnIfApiKeyMissing(AI_PROVIDER_KEY_VARS.GOOGLE);
    return new ChatGoogleGenerativeAI({ model, maxRetries: MAX_RETRIES, ...(baseUrl ? { baseUrl } : {}), callbacks: aiFileLogCallbacks });
  }
  warnIfApiKeyMissing(AI_PROVIDER_KEY_VARS.ANTHROPIC);
  return new ChatAnthropic({ model, maxRetries: MAX_RETRIES, ...(baseUrl ? { anthropicApiUrl: baseUrl } : {}), callbacks: aiFileLogCallbacks });
}

/**
 * Log whether a cloud provider's API-key env var is set. A missing key
 * typically surfaces later as a hang or auth error, so flagging it up front
 * makes that failure mode easier to diagnose.
 *
 * See: (USER_GUIDE.md#api-keys-for-cloud-providers)
 */
function warnIfApiKeyMissing(envVar: string): void {
  const key = process.env[envVar];
  debugLog(`createChatModel → ${envVar} is`,
    key ? `set (${key.length} chars)` : 'NOT SET — this will likely cause a hang or error');
}

/**
 * Resolve the user's currently-selected model entry from config, matched
 * case-insensitively by `config.aiModel` name. Returns undefined when nothing
 * matches (no models defined, no selection, or a stale name).
 */
export function getActiveModel(): AIModelConfig | undefined {
  const config = getConfig();
  const selectedKey = normalizeKey(config.aiModel ?? '');
  if (!selectedKey) return undefined;
  return config.aiModels?.find((m) => normalizeKey(m.name) === selectedKey);
}
