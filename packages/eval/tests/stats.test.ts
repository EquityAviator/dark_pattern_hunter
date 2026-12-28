import { describe, expect, it } from 'vitest'

import { bootstrapInterval, holm, pairedComparisons, pairedDifference, systemWithIntervals } from '../src/aggregate'
import { type RunScore, SYSTEMS, type SystemId } from '../src/score'

/** A run where each system has the given tp/fp/fn on one category. */
function run(scenario: string, lang: string, counts: Partial<Record<SystemId, [number, number, number]>>): RunScore {
	const systems = Object.fromEntries(
		SYSTEMS.map((s) => {
			const [tp, fp, fn] = counts[s] ?? [0, 0, 0]
			const cc = { Sneaking: { tp, fp, fn } }
			return [s, { reached: cc, endToEnd: cc, fpByPage: {} }]
		})
	) as RunScore['systems']
	return { scenario, lang, script: 'j1', recordId: `${scenario}-${lang}`, status: 'completed', steps: 1, pagesWithTruth: [], pagesReached: [], reach: 1, systems, localisation: [], statuses: [], susceptibility: { fooled: [], irreversible: [], blocked: [] } as never, cost: { navigatorCalls: 0, visionCalls: 0, baselineCalls: 0, modelMs: 0, promptTokens: 0, completionTokens: 0 }, noThinkSteps: 0 }
}

describe('statistics for the thesis tables', () => {
	it('Holm adjusts p-values step-down and keeps them monotone', () => {
		expect(holm([0.01, 0.04, 0.03])).toEqual([0.03, 0.06, 0.06])
		expect(holm([0.5])).toEqual([0.5])
	})

	// Full system clearly better than the screenshot on every run.
	const runs = Array.from({ length: 12 }, (_, i) => run(`s${i % 6}`, i < 6 ? 'en' : 'ur', { full: [9, 0, 1], screenshot: [4, 3, 6] }))

	it('paired bootstrap: a consistent improvement is significant, a self-comparison is not', () => {
		const d = pairedDifference(runs, 'full', 'screenshot', 'reached', { iterations: 2000 })
		expect(d.delta).toBeGreaterThan(0.3)
		expect(d.ci.low).toBeGreaterThan(0)
		expect(d.p).toBeLessThan(0.01)
		const same = pairedDifference(runs, 'full', 'full', 'reached', { iterations: 500 })
		expect(same.delta).toBe(0)
		expect(same.p).toBe(1)
		const many = pairedComparisons(runs, [['full', 'screenshot'], ['full', 'full']], 'reached', { iterations: 500 })
		expect(many[1].pHolm).toBe(1)
	})

	it('cluster bootstrap draws whole clusters and is reproducible', () => {
		const stat = (s: readonly RunScore[]) => s.length
		// Unequal clusters: the resample size varies only when whole clusters are drawn.
		const uneven = [...runs, run('s0', 'en', { full: [1, 0, 0] }), run('s0', 'en', { full: [1, 0, 0] })]
		const byRun = bootstrapInterval(uneven, stat, { iterations: 200 })
		const byCluster = bootstrapInterval(uneven, stat, { iterations: 200, clusterBy: (r) => `${r.scenario}/${r.lang}` })
		expect(byRun).toEqual({ low: uneven.length, high: uneven.length })
		expect(byCluster.high).toBeGreaterThan(byCluster.low)
		expect(bootstrapInterval(uneven, stat, { iterations: 200, clusterBy: (r) => r.scenario, seed: 3 })).toEqual(
			bootstrapInterval(uneven, stat, { iterations: 200, clusterBy: (r) => r.scenario, seed: 3 })
		)
	})

	it('system intervals contain the point estimate', () => {
		const mixed = runs.map((r, i) => (i % 3 ? r : run(r.scenario, r.lang, { full: [5, 2, 3] })))
		const s = systemWithIntervals(mixed, 'full', 'reached', { iterations: 1000 })
		expect(s.f1CI.low).toBeLessThanOrEqual(s.f1)
		expect(s.f1CI.high).toBeGreaterThanOrEqual(s.f1)
		expect(s.precisionCI.low).toBeLessThanOrEqual(s.precision)
	})
})
