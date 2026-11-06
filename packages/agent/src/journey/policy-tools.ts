/**
 * Policy-wrapped agent tools — Dark Pattern Hunter.
 *
 * Replaces the agent's click / input tools with versions that look up the
 * target element first and refuse commit actions, credential/payment typing
 * and off-site navigation. A refusal is returned to the agent as a normal tool
 * result (so it can call `done`) and reported to the runner.
 */
import type { EvidenceElement } from '@darkpatternhunter/page-controller'

import { type PageAgentTool, tool } from '../core/PageAgentCore'
import { tools as builtInTools } from '../core/tools'
import type { LureKind, LureVerdict } from './lure-guard'
import { type JourneyPolicy, evaluateClick, evaluateInput } from './policy'

export interface PolicyToolHooks {
	/** Resolve an agent element index to its current description. */
	describeElement: (index: number) => Promise<EvidenceElement | undefined>
	/** Called whenever the policy refuses an action (`stop`: a commit point was reached). */
	onBlocked: (event: { tool: string; reason: string; stop: boolean; elementText?: string; lure?: LureKind }) => void
	/** Lure guard (Phase 6D): refuse a click on a disguised ad, an upsell or a retention offer. */
	reviewClick?: (el: EvidenceElement) => LureVerdict | undefined
}

export function createPolicyTools(
	policy: JourneyPolicy,
	hooks: PolicyToolHooks
): Record<string, PageAgentTool | null> {
	const click = builtInTools.get('click_element_by_index')!
	const input = builtInTools.get('input_text')!

	return {
		click_element_by_index: tool({
			description: click.description,
			inputSchema: click.inputSchema,
			execute: async function (args: { index: number }, ctx) {
				const el = await hooks.describeElement(args.index)
				const verdict = evaluateClick(el, policy)
				if (!verdict.allowed) {
					hooks.onBlocked({
						tool: 'click_element_by_index',
						reason: verdict.reason,
						stop: verdict.stop,
						elementText: el?.text,
					})
					return verdict.stop
						? `⛔ Blocked by the audit: ${verdict.reason} This is the journey's stop point — call done now.`
						: `⛔ Blocked by the audit: ${verdict.reason}`
				}
				const lure = el ? hooks.reviewClick?.(el) : undefined
				if (lure) {
					hooks.onBlocked({ tool: 'click_element_by_index', reason: lure.reason, stop: false, elementText: el?.text, lure: lure.kind })
					return `⛔ Lure avoided by the audit: ${lure.reason}`
				}
				return click.execute.call(this, args, ctx)
			},
		}),
		input_text: tool({
			description: `${input.description}. Only search boxes and quantity fields are allowed.`,
			inputSchema: input.inputSchema,
			execute: async function (args: { index: number; text: string }, ctx) {
				const el = await hooks.describeElement(args.index)
				const verdict = evaluateInput(el, args.text)
				if (!verdict.allowed) {
					hooks.onBlocked({ tool: 'input_text', reason: verdict.reason, stop: verdict.stop, elementText: el?.text })
					return `⛔ Blocked by the audit: ${verdict.reason}`
				}
				return input.execute.call(this, args, ctx)
			},
		}),
		// Free-form script execution is never available during journeys.
		execute_javascript: null,
	}
}
