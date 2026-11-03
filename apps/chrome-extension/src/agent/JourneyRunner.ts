/**
 * Journey runner — drives the navigator agent through a journey script and
 * captures each milestone page state for dark-pattern analysis.
 *
 * Per step (agent `onAfterStep` hook):
 *   1. evidence snapshot (indexed DOM, form controls, visible text)
 *   2. milestone detection (rules)
 *   3. at a new milestone: capture handshake — hide agent overlays, take
 *      viewport screenshot(s), restore — then record the step
 *   4. at a terminal milestone (e.g. payment page): end the journey
 *
 * Phase 1 records and exports journeys; detection on captured states and the
 * flow analyzer come in later phases.
 */
import {
	type JourneyRecord,
	type JourneyScript,
	type JourneyStepRecord,
	type MilestoneId,
	buildJourneyInstructions,
	createPolicy,
	createPolicyTools,
	detectMilestones,
	evaluateNavigation,
	toAgentLLMConfig,
} from '@darkpatternhunter/agent'
import type { EvidenceSnapshot } from '@darkpatternhunter/page-controller'
import { captureTabScreenshot, scrollToY } from '@darkpatternhunter/observation'

import { getActiveModelConfig } from '../utils/aiConfig'
import { MultiPageAgent } from './MultiPageAgent'

/** Max viewports captured for an 'all-viewports' milestone. */
const MAX_VIEWPORTS_PER_MILESTONE = 4

/** Consecutive same-page steps without a new capture that end a journey. */
const NO_PROGRESS_STEPS = 6

export interface JourneyRunnerEvents {
	/** Fired whenever the journey record changes. */
	update: CustomEvent<JourneyRecord>
}

export class JourneyRunner extends EventTarget {
	private agent: MultiPageAgent | null = null
	private captured = new Set<string>()
	private terminalReached = false
	private stopReason = ''
	record: JourneyRecord | null = null

	get running(): boolean {
		return this.record?.status === 'running'
	}

	private emit(): void {
		if (this.record) this.dispatchEvent(new CustomEvent('update', { detail: this.record }))
	}

	async start(script: JourneyScript, start: { tabId: number; url: string }): Promise<JourneyRecord> {
		if (this.running) throw new Error('A journey is already running.')

		const llm = toAgentLLMConfig(await getActiveModelConfig())
		const policy = createPolicy(start.url, {
			extraBlockedClicks: script.extraBlockedClicks,
			extraBlockedSubmits: script.extraBlockedSubmits,
		})

		this.captured = new Set()
		this.terminalReached = false
		this.stopReason = ''
		this.record = {
			id: `journey-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
			scriptId: script.id,
			goal: script.goal,
			startUrl: start.url,
			startedAt: new Date().toISOString(),
			status: 'running',
			steps: [],
			blockedActions: [],
		}
		this.emit()

		// Tools resolve the agent lazily (it does not exist until constructed).
		let agentRef: MultiPageAgent | null = null
		const customTools = createPolicyTools(policy, {
			describeElement: async (index) => agentRef?.remotePageController.describeElement(index),
			onBlocked: ({ tool, reason, stop, elementText }) => {
				this.record?.blockedActions.push({ at: new Date().toISOString(), tool, reason, stop, elementText })
				this.emit()
			},
		})

		const agent = new MultiPageAgent({
			...llm,
			language: 'en-US',
			maxSteps: script.maxSteps,
			instructions: { system: buildJourneyInstructions(script) },
			customTools,
			navigationGuard: (url) => {
				const verdict = evaluateNavigation(url, policy)
				return verdict.allowed ? null : verdict.reason
			},
			onBeforeTask: async (a) => {
				// Initial state, before the agent's first action.
				await this.captureStep(a as MultiPageAgent, script)
			},
			onAfterStep: async (a) => {
				await this.captureStep(a as MultiPageAgent, script)
			},
		})
		agentRef = agent
		this.agent = agent

		try {
			const result = await agent.execute(script.goal)
			this.finish(this.terminalReached ? 'completed' : result.success ? 'completed' : 'error', result.data)
		} catch (error) {
			this.finish('error', error instanceof Error ? error.message : String(error))
		} finally {
			agent.dispose()
			this.agent = null
		}
		return this.record!
	}

	async stop(): Promise<void> {
		if (!this.agent) return
		await this.agent.stop()
		if (this.record && this.record.status === 'running') this.finish('stopped', 'Stopped by user.')
	}

	private finish(status: JourneyRecord['status'], outcome: string): void {
		if (!this.record) return
		if (this.terminalReached && status !== 'error') {
			status = 'completed'
			// A stop issued by the runner surfaces from the agent as "Task aborted".
			outcome = /aborted/i.test(outcome)
				? `Stopped: ${this.stopReason}.`
				: `Stopped: ${this.stopReason}. ${outcome}`
		}
		this.record = { ...this.record, status, outcome, endedAt: new Date().toISOString() }
		this.emit()
	}

	/** End the journey from inside a lifecycle hook. */
	private endFromHook(agent: MultiPageAgent, reason: string): void {
		this.terminalReached = true
		this.stopReason = reason
		// Never await stop() inside a lifecycle hook (it awaits the running loop).
		void agent.stop()
	}

	/** Record the current page state; capture screenshots at new milestones. */
	private async captureStep(agent: MultiPageAgent, script: JourneyScript): Promise<void> {
		if (!this.record || this.terminalReached) return
		const rpc = agent.remotePageController
		const tabId = rpc.currentTabId
		if (tabId == null) return

		const snapshot = await rpc.getEvidenceSnapshot()
		if (!snapshot) return
		const milestones = detectMilestones(snapshot)

		const last = [...agent.history].reverse().find((e) => e.type === 'step')
		const step: JourneyStepRecord = {
			index: this.record.steps.length,
			at: snapshot.capturedAt,
			url: snapshot.url,
			title: snapshot.title,
			action:
				last && last.type === 'step'
					? { tool: last.action.name, input: last.action.input, output: String(last.action.output ?? '') }
					: undefined,
			reflection:
				last && last.type === 'step'
					? {
							evaluation: last.reflection.evaluation_previous_goal,
							memory: last.reflection.memory,
							nextGoal: last.reflection.next_goal,
						}
					: undefined,
			milestones,
			screenshots: [],
		}

		// New milestone = a script milestone matched on a URL not captured yet.
		// CAPTCHA is an implicit terminal milestone for every script (report it, never solve it).
		const scriptMilestones: JourneyScript['milestones'] = [
			...script.milestones,
			{ id: 'captcha', capture: 'viewport', terminal: true },
		]
		const wanted = scriptMilestones.filter(
			(m) => milestones.includes(m.id) && !this.captured.has(`${m.id}@${stripHash(snapshot.url)}`)
		)
		if (wanted.length > 0) {
			const allViewports = wanted.some((m) => m.capture === 'all-viewports')
			step.screenshots = await this.captureScreens(agent, tabId, snapshot, allViewports)
			step.evidence = snapshot
			for (const m of wanted) this.captured.add(`${m.id}@${stripHash(snapshot.url)}`)
		}

		this.record = { ...this.record, steps: [...this.record.steps, step] }
		this.emit()

		const terminal = wanted.find((m) => m.terminal)
		if (terminal) {
			this.endFromHook(
				agent,
				terminal.id === 'captcha'
					? 'bot check (CAPTCHA) shown — the journey does not solve it'
					: `reached the ${terminal.id} page (journey stop point)`
			)
			return
		}

		// No-progress guard: the same page for many steps without a new capture.
		const recent = this.record.steps.slice(-NO_PROGRESS_STEPS)
		if (
			recent.length === NO_PROGRESS_STEPS &&
			recent.every((s) => stripHash(s.url) === stripHash(snapshot.url) && s.screenshots.length === 0)
		) {
			this.endFromHook(agent, `no progress for ${NO_PROGRESS_STEPS} steps on the same page`)
		}
	}

	private async captureScreens(
		agent: MultiPageAgent,
		tabId: number,
		snapshot: EvidenceSnapshot,
		allViewports: boolean
	): Promise<JourneyStepRecord['screenshots']> {
		const rpc = agent.remotePageController
		const shots: JourneyStepRecord['screenshots'] = []
		const originalY = snapshot.viewport.scrollY
		await rpc.prepareCapture()
		try {
			const ys = allViewports ? viewportOffsets(snapshot) : [originalY]
			for (const y of ys) {
				if (allViewports) {
					await scrollToY(tabId, y)
					await sleep(400)
				}
				const shot = await captureTabScreenshot(tabId)
				shots.push({ data: shot.data, width: shot.size.width, height: shot.size.height, scrollY: y })
			}
		} finally {
			if (allViewports) await scrollToY(tabId, originalY).catch(() => undefined)
			await rpc.finishCapture()
		}
		return shots
	}

	/** Journey record as pretty JSON (screenshots inline as base64). */
	exportJson(): string {
		return JSON.stringify(this.record, null, 2)
	}
}

/** Scroll offsets covering the page top-down, capped per milestone. */
function viewportOffsets(snapshot: EvidenceSnapshot): number[] {
	const { height, scrollHeight } = snapshot.viewport
	const step = Math.max(200, Math.round(height * 0.9))
	const out: number[] = []
	for (let y = 0; y < scrollHeight && out.length < MAX_VIEWPORTS_PER_MILESTONE; y += step) out.push(y)
	return out.length ? out : [0]
}

function stripHash(url: string): string {
	const i = url.indexOf('#')
	return i >= 0 ? url.slice(0, i) : url
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms))
}

export type { MilestoneId }
