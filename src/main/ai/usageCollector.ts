/**
 * usageCollector.ts — totals token usage across one non-streaming AI request.
 *
 * A single request can make several model calls: the tool loop calls the model
 * again after each round of tools, and Deep Agents also spawns sub-agents and
 * summarizes long conversations. The final message only carries the usage of
 * the last call, and sub-agent calls never appear in the result's messages at
 * all, so we count at the callback layer instead of reading the result.
 *
 * Pass an instance in the `callbacks` of the graph's invoke config; LangChain
 * propagates it to every nested model call. The streaming paths don't need
 * this — StreamProcessor sees each call's `on_chat_model_end` event.
 *
 * This module runs in the main process only — never import from the renderer.
 *
 * See: (USER_GUIDE.md#ai-usage-statistics)
 */
import { BaseCallbackHandler } from '@langchain/core/callbacks/base';
import type { LLMResult } from '@langchain/core/outputs';
import { addUsage, type UsageTotals } from './messageUtil';

export class UsageCollector extends BaseCallbackHandler {
  name = 'mkbrowser_usage_collector';

  // LangChain may otherwise run handlers in the background, and the total has
  // to be complete by the time the graph's invoke() resolves.
  awaitHandlers = true;

  /** Running total, or undefined when no call has reported usage. */
  usage: UsageTotals | undefined;

  handleLLMEnd(output: LLMResult): void {
    const generation = output.generations?.[0]?.[0] as { message?: unknown } | undefined;
    this.usage = addUsage(this.usage, generation?.message);
  }
}
