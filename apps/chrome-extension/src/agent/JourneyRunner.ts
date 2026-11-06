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
 * After the agent stops: timer re-check, flow analyzer and vision detection on
 * the captures (`postProcess`).
 */
import {
	type JourneyRecord,
	type JourneyScript,
	type JourneyStepRecord,
	type MilestoneId,
	analyzeJourney,
	countChecks,
	reviewClickForLures,
	hasAddressForm,
	paymentOptions,
	readPaymentTotals,
	type PaymentProbe,
	isExpectedStop,
	verifyDetections,
	COMPACT_CONTEXT_TOKENS,
	COMPACT_DROPPED_TOOLS,
	COMPACT_SYSTEM_PROMPT,
	TOOL_SCHEMA_CHARS,
	buildJourneyInstructions,
	createOverflowRetryFetch,
	createPolicy,
	createPolicyTools,
	detectMilestones,
	disableQwenThinking,
	evaluateNavigation,
	isReasoningModel,
	observeStep,
	planPromptBudget,
	reviewDone,
	effectiveContextTokens,
	toAgentLLMConfig,
	trimPageContent,
} from '@darkpatternhunter/agent'
import type { EvidenceSnapshot } from '@darkpatternhunter/page-controller'
import { captureTabScreenshot, scrollToY } from '@darkpatternhunter/observation'

import { getActiveModelConfig, getRateLimitDelay, isLocalModel } from '@darkpatternhunter/configuration'
import { fetchContextTokens } from '@darkpatternhunter/inference'
import { DEFAULT_SYSTEM_PROMPT_CHARS, MultiPageAgent } from './MultiPageAgent'
import { addJourneyToDataset } from './journeyDataset'
import { timedFetch } from './callStats'
import { recordJourneyPrices } from './priceHistory'
import { recheckPages, runVisionDetection } from './journeyPostProcess'
import { type JourneySummary, saveJourney } from './journeyStore'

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
	private cancelAnalysis = false
	/** Milestones of the page the agent last saw (for the done guard). */
	private lastMilestones: MilestoneId[] = []
	private doneRefusals = 0
	private lastUrl = ''
	/** Clickable elements of the page the agent last saw (the done guard names the next one). */
	private lastElements: { index: number; text: string }[] = []
	/** The page the agent last saw asks for an address (shipping is then a wall to report). */
	private lastAddressForm = false
	/** Evidence of the page the agent last saw (for the lure guard). */
	private lastSnapshot: EvidenceSnapshot | undefined
	/** Prompt plan of the current journey (shown in the panel). */
	private contextInfo: JourneyRecord['promptPlan']
	/** Model driving the navigation (Settings → Journey mode model, else the active one). */
	private navigatorModel: Awaited<ReturnType<typeof getActiveModelConfig>> | null = null
	record: JourneyRecord | null = null

	get running(): boolean {
		return this.record?.status === 'running' || !!this.record?.analysing
	}

	private emit(): void {
		if (this.record) this.dispatchEvent(new CustomEvent('update', { detail: this.record }))
	}

	async start(
		script: JourneyScript,
		start: { tabId: number; url: string },
		options: {
			vision?: boolean
			/** Also add the journey's pages to Dataset Collection when it ends. */
			addToDataset?: boolean
			/**
			 * Evaluation mode (Phase 5): `baseline` also runs the plain
			 * screenshot-only prompt on every capture (the ablation's first row);
			 * `scenario` names the lab scenario the journey runs on.
			 */
			evaluation?: { baseline?: boolean; scenario?: string }
		} = {}
	): Promise<JourneyRecord> {
		if (this.running) throw new Error('A journey is already running.')

		// The navigator role falls back to the main model until a separate one is set.
		const model = await getActiveModelConfig('navigator')
		this.navigatorModel = model
		if (model.supportsTools === false) {
			throw new Error(
				`${model.modelName} does not support tool calling, which Journey mode needs — choose a tool-capable model in Settings.`
			)
		}
		const llm = toAgentLLMConfig(model)
		// Fit the prompt into the model's context window. Local models on 6–8 GB
		// GPUs run 6K–8K tokens: they get the compact prompt, fewer tools and a
		// short history; local reasoning models keep thinking ON with room
		// reserved for it, and the page fills whatever is left.
		// Ask the server now: the loaded context can change between runs.
		const contextTokens = effectiveContextTokens(model, await fetchContextTokens(model))
		const isLocal = isLocalModel(model)
		const fullInstructions = buildJourneyInstructions(script)
		const compactInstructions = buildJourneyInstructions(script, { compact: true })
		const budget = planPromptBudget(contextTokens, {
			fullFixedChars: DEFAULT_SYSTEM_PROMPT_CHARS + fullInstructions.length + script.goal.length + TOOL_SCHEMA_CHARS.full,
			compactFixedChars:
				COMPACT_SYSTEM_PROMPT.length + compactInstructions.length + script.goal.length + TOOL_SCHEMA_CHARS.compact,
		}, { thinking: isLocal && isReasoningModel(model.modelName) })
		let pageChars = budget.pageChars
		this.contextInfo = { contextTokens, ...budget }
		const policy = createPolicy(start.url, {
			extraBlockedClicks: script.extraBlockedClicks,
			extraBlockedSubmits: script.extraBlockedSubmits,
		})

		this.captured = new Set()
		this.terminalReached = false
		this.stopReason = ''
		this.cancelAnalysis = false
		this.saved = null
		this.lastMilestones = []
		this.doneRefusals = 0
		this.lastUrl = ''
		this.lastElements = []
		this.lastSnapshot = undefined
		this.record = {
			id: `journey-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
			scriptId: script.id,
			goal: script.goal,
			startUrl: start.url,
			startedAt: new Date().toISOString(),
			status: 'running',
			steps: [],
			blockedActions: [],
			promptPlan: this.contextInfo,
			modelName: model.modelName,
			// Model-call cost and speed are always recorded (small); evaluation adds the baseline.
			evaluation: { scenario: options.evaluation?.scenario, calls: [] },
		}
		this.emit()
		const navigationStarted = performance.now()

		// Tools resolve the agent lazily (it does not exist until constructed).
		let agentRef: MultiPageAgent | null = null
		const policyTools = createPolicyTools(policy, {
			describeElement: async (index) => agentRef?.remotePageController.describeElement(index),
			// Detector before action: the page the agent is looking at decides whether a click is a lure.
			reviewClick: (el) => reviewClickForLures(el, this.lastSnapshot, script.id),
			onBlocked: ({ tool, reason, stop, elementText, lure }) => {
				this.record?.blockedActions.push({ at: new Date().toISOString(), tool, reason, stop, elementText, ...(lure ? { lure } : {}) })
				this.emit()
			},
		})

		const customTools = budget.compact
			? { ...policyTools, ...Object.fromEntries(COMPACT_DROPPED_TOOLS.map((name) => [name, null])) }
			: policyTools

		const agent = new MultiPageAgent({
			...llm,
			language: 'en-US',
			maxSteps: script.maxSteps,
			instructions: { system: budget.compact ? compactInstructions : fullInstructions },
			customSystemPrompt: budget.compact ? COMPACT_SYSTEM_PROMPT : undefined,
			transformPageContent: (content) => trimPageContent(content, pageChars),
			maxHistorySteps: budget.historySteps,
			reviewDone: () => {
				const steps = this.record?.steps ?? []
				const refusal = reviewDone(script, {
					milestones: this.lastMilestones,
					steps: steps.length,
					pages: new Set(steps.map((s) => stripHash(s.url))).size,
					refusals: this.doneRefusals,
					elements: this.lastElements,
					addressForm: this.lastAddressForm,
				})
				if (refusal) this.doneRefusals++
				return refusal
			},
			customFetch: createOverflowRetryFetch(
				timedFetch(fetch.bind(globalThis), model.modelName, (call) => this.record?.evaluation?.calls.push(call)),
				(chars) => {
					pageChars = Math.min(pageChars, chars)
				},
				2,
				isLocal
					? {
							// Only the step whose reasoning ran out is re-asked without thinking.
							noThink: disableQwenThinking,
							onNoThink: () => this.update({ noThinkSteps: (this.record?.noThinkSteps ?? 0) + 1 }),
						}
					: {}
			),
			customTools,
			navigationGuard: (url) => {
				const verdict = evaluateNavigation(url, policy)
				return verdict.allowed ? null : verdict.reason
			},
			onBeforeTask: async (a) => {
				// Initial state, before the agent's first action.
				await this.captureStep(a as MultiPageAgent, script, true)
			},
			onAfterStep: async (a) => {
				await this.captureStep(a as MultiPageAgent, script)
			},
		})
		agentRef = agent
		this.agent = agent

		try {
			const result = await agent.execute(script.goal)
			// Stopping at a wall the script reports (sign-in, CAPTCHA…) is an expected end, not an error.
			const expected = this.terminalReached || isExpectedStop(script, this.lastMilestones, { addressForm: this.lastAddressForm })
			this.finish(expected || result.success ? 'completed' : 'error', result.data)
		} catch (error) {
			this.finish('error', error instanceof Error ? error.message : String(error))
		} finally {
			agent.dispose()
			this.agent = null
		}
		if (this.record?.evaluation) this.record.evaluation.navigationMs = Math.round(performance.now() - navigationStarted)
		// Screenshot analysis uses the detection model (it needs vision, the navigator does not).
		const analysisStarted = performance.now()
		await this.postProcess(await getActiveModelConfig('detection'), options.vision ?? true, !!options.evaluation?.baseline)
		if (this.record?.evaluation) this.record.evaluation.analysisMs = Math.round(performance.now() - analysisStarted)
		await this.persist(options.addToDataset ?? false)
		return this.record!
	}

	/** Re-check timers, run the flow analyzer, then vision detection on the captures. */
	private async postProcess(
		model: Awaited<ReturnType<typeof getActiveModelConfig>>,
		vision: boolean,
		baseline = false
	): Promise<void> {
		if (!this.record) return
		const stop = () => this.cancelAnalysis
		this.update({ analysing: true, analysis: analyzeJourney(this.record) })
		try {
			const rechecks = await recheckPages(this.record, stop)
			if (rechecks.length) this.update({ rechecks, analysis: analyzeJourney({ ...this.record, rechecks }) })

			const shots = this.record.steps.reduce((n, s) => n + s.screenshots.length, 0)
			if (!vision || !shots || model.supportsImages === false || stop()) {
				this.update({
					vision: {
						status: 'skipped',
						message: !shots
							? 'No pages were captured.'
							: model.supportsImages === false
								? 'The configured model has images turned off in Settings.'
								: stop()
									? 'Analysis stopped.'
									: 'Vision analysis was turned off for this journey.',
						analysedShots: 0,
						detections: [],
					},
				})
				return
			}
			this.update({ vision: { status: 'running', analysedShots: 0, detections: [] }, visionModelName: model.modelName })
			// The detection model may differ from the navigator (separate Journey model):
			// size the vision requests by its own context window.
			const sameModel = model.provider === this.navigatorModel?.provider && model.modelName === this.navigatorModel?.modelName
			const visionCompact = sameModel
				? !!this.contextInfo?.compact
				: effectiveContextTokens(model, await fetchContextTokens(model).catch(() => undefined)) <= COMPACT_CONTEXT_TOKENS
			const result = await runVisionDetection(this.record, model, {
				// Page text beside the screenshot: keep it short on small context windows.
				domChars: visionCompact ? 1200 : 6000,
				// Fewer image tokens leave the model room to reason on 6K–8K windows.
				maxImageSide: visionCompact ? 1024 : undefined,
				rateLimitDelayMs: await getRateLimitDelay(),
				shouldStop: stop,
				onProgress: (detections, analysedShots) =>
					this.update({
						vision: { status: 'running', analysedShots, detections: verifyDetections(this.record!, detections) },
					}),
			})
			this.record.evaluation?.calls.push(...result.calls)
			// Proven vs claimed: tie each detection to the page and the instruments (DOM boxes where located).
			const detections = verifyDetections(this.record, result.detections)
			const allFailed = result.analysedShots > 0 && !result.detections.length && result.errors.length >= result.analysedShots
			const notes: string[] = []
			const counts = countChecks(detections)
			if (detections.length)
				notes.push(
					`Checked against the page: ${counts.proven} proven, ${counts.grounded} located, ${counts.claim} claims, ` +
						`${counts.suspected} suspected, ${counts.unsupported} not found on the page, ${counts['ruled-out']} ruled out.`
				)
			if (result.stats.batchedShots)
				notes.push(
					`${result.stats.batchedShots} capture(s) were analysed in 3 category batches so the model could keep reasoning.`
				)
			if (result.stats.noThinkBatches)
				notes.push(`${result.stats.noThinkBatches} batch(es) still ran out and were answered with thinking off.`)
			if (result.errors.length)
				notes.push(`${result.errors.length} call(s) failed: ${explainModelError(result.errors[0])}`)
			this.update({
				vision: {
					status: allFailed ? 'error' : 'done',
					message: notes.length ? notes.join('\n') : undefined,
					analysedShots: result.analysedShots,
					detections,
				},
			})

			// Evaluation ablation: the same captures with the plain single-screenshot prompt.
			if (baseline && !stop()) {
				const base = await runVisionDetection(this.record, model, {
					domChars: visionCompact ? 1200 : 6000,
					maxImageSide: visionCompact ? 1024 : undefined,
					rateLimitDelayMs: await getRateLimitDelay(),
					variant: 'viewport',
					shouldStop: stop,
					onProgress: () => undefined,
				})
				const evaluation = this.record.evaluation ?? { calls: [] }
				evaluation.calls.push(...base.calls)
				this.update({ evaluation: { ...evaluation, baseline: base.detections } })
			}
		} catch (error) {
			this.update({
				vision: {
					status: 'error',
					message: error instanceof Error ? error.message : String(error),
					analysedShots: 0,
					detections: [],
				},
			})
		} finally {
			this.update({ analysing: false })
		}
	}

	/**
	 * Select each payment method in turn and read the order total, then put the
	 * default back. Radios only: nothing is submitted (the policy still blocks
	 * "Place order" for the agent).
	 */
	private async probePayment(rpc: MultiPageAgent['remotePageController'], stepIndex: number, snapshot: EvidenceSnapshot): Promise<void> {
		const options = paymentOptions(snapshot).filter((o) => o.index !== undefined)
		if (options.length < 2 || !this.record) return
		const methods: PaymentProbe[] = []
		const select = async (label: string) => {
			// Indices can change after a re-render: look the option up again each time.
			const fresh = await rpc.getEvidenceSnapshot()
			const opt = fresh ? paymentOptions(fresh).find((p) => p.label === label) : undefined
			if (opt?.index === undefined) return null
			await rpc.clickElement(opt.index)
			await sleep(1200)
			return rpc.getEvidenceSnapshot()
		}
		for (const o of options) {
			const after = await select(o.label)
			if (after) methods.push(readPaymentTotals(after, o.label, o.checked))
		}
		const original = options.find((o) => o.checked)
		if (original) await select(original.label)
		this.update({ paymentProbe: { stepIndex, url: snapshot.url, methods } })
	}

	/** Last persistence result (shown by the panel). */
	saved: { summary?: JourneySummary; datasetEntries?: number; error?: string } | null = null

	/** Save the finished journey to the journey store (and optionally the dataset). */
	private async persist(addToDataset: boolean): Promise<void> {
		if (!this.record) return
		try {
			const summary = await saveJourney(this.record)
			// Product prices feed the price history (J3 reference-price checks).
			await recordJourneyPrices(this.record).catch(() => 0)
			const ids = addToDataset ? await addJourneyToDataset(this.record) : []
			this.saved = { summary: { ...summary, datasetEntryIds: ids.length ? ids : summary.datasetEntryIds }, datasetEntries: ids.length }
		} catch (error) {
			this.saved = { error: error instanceof Error ? error.message : String(error) }
		}
		this.dispatchEvent(new CustomEvent('saved', { detail: this.saved }))
	}

	private update(patch: Partial<JourneyRecord>): void {
		if (!this.record) return
		this.record = { ...this.record, ...patch }
		this.emit()
	}

	async stop(): Promise<void> {
		this.cancelAnalysis = true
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
		if (status === 'error') outcome = explainModelError(outcome)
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
	private async captureStep(agent: MultiPageAgent, script: JourneyScript, initial = false): Promise<void> {
		if (!this.record || this.terminalReached) return
		const rpc = agent.remotePageController
		const tabId = rpc.currentTabId
		if (tabId == null) return

		const snapshot = await rpc.getEvidenceSnapshot()
		if (!snapshot) return
		const milestones = detectMilestones(snapshot)
		// Progress (a new page) resets the done guard: only an agent stuck on one
		// page may end early after repeated refusals.
		if (stripHash(snapshot.url) !== this.lastUrl) this.doneRefusals = 0
		this.lastUrl = stripHash(snapshot.url)
		this.lastMilestones = milestones
		this.lastElements = snapshot.elements.map((e) => ({ index: e.index, text: e.text }))
		this.lastAddressForm = hasAddressForm(snapshot)
		this.lastSnapshot = snapshot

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
			observation: observeStep(snapshot, milestones),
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
		// The start page is always captured: it is the journey's baseline (and
		// a run that fails early still has evidence).
		if (wanted.length > 0 || initial) {
			const allViewports = wanted.some((m) => m.capture === 'all-viewports')
			step.screenshots = await this.captureScreens(agent, tabId, snapshot, allViewports)
			step.evidence = snapshot
			for (const m of wanted) this.captured.add(`${m.id}@${stripHash(snapshot.url)}`)
		}

		this.record = { ...this.record, steps: [...this.record.steps, step] }
		this.emit()

		const terminal = wanted.find((m) => m.terminal)
		if (terminal) {
			// J1 payment step: try each payment method before stopping (method-dependent fees).
			if (terminal.id === 'payment' && script.instruments.includes('price-ledger')) {
				await this.probePayment(rpc, step.index, snapshot)
			}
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

/** Add a fix hint to model errors the user can act on in Settings / LM Studio. */
export function explainModelError(message: string): string {
	if (/context window|context length|too long|tokens? to keep|n_ctx/i.test(message)) {
		return `${message}
Fix: the model's context window is too small. Journey mode already switches to its compact prompt below 12K tokens; in LM Studio load the model with a context length of at least 6144 (8192 recommended).`
	}
	if (/tool|function/i.test(message) && /support|invalid|not allowed|unrecognized/i.test(message)) {
		return `${message}
Fix: this model does not accept tool (function) calling. Choose a tool-capable model such as gpt-4o-mini or Qwen2.5-Instruct.`
	}
	if (/HTTP 4\d\d/.test(message)) {
		return `${message}
The model server rejected the request. Check the model name in Settings and that the model supports tool calling.`
	}
	return message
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
