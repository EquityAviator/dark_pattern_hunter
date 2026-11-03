/**
 * content script for RemotePageController
 *
 * Ported from Alibaba page-agent v1.12.4 (MIT). Dark Pattern Hunter changes:
 * - capture handshake (`capture_prepare` / `capture_done`): hides the agent
 *   mask, cursor and element highlights while the journey runner screenshots
 *   the page, and keeps the mask poll from re-showing it meanwhile;
 * - `get_evidence_snapshot` / `describe_element` for instruments and policy;
 * - `execute_javascript` removed (never used by journeys).
 */
import { PageController } from '@darkpatternhunter/page-controller'

/** Safety valve: a capture hold never outlives this, even if `capture_done` is lost. */
const CAPTURE_HOLD_MAX_MS = 15_000

export function initPageController() {
	let pageController: PageController | null = null
	let intervalID: number | null = null
	let captureHoldUntil = 0

	const myTabIdPromise = chrome.runtime
		.sendMessage({ type: 'PAGE_CONTROL', action: 'get_my_tab_id' })
		.then((response) => {
			return (response as { tabId: number | null }).tabId
		})
		.catch((error) => {
			console.error('[RemotePageController.ContentScript]: Failed to get my tab id', error)
			return null
		})

	function getPC(): PageController {
		if (!pageController) {
			pageController = new PageController({
				enableMask: false,
				viewportExpansion: 400,
			})
		}
		return pageController
	}

	intervalID = window.setInterval(async () => {
		const agentHeartbeat = (await chrome.storage.local.get('agentHeartbeat')).agentHeartbeat
		const now = Date.now()
		const agentInTouch = typeof agentHeartbeat === 'number' && now - agentHeartbeat < 2_000

		const isAgentRunning = (await chrome.storage.local.get('isAgentRunning')).isAgentRunning
		const currentTabId = (await chrome.storage.local.get('currentTabId')).currentTabId

		const captureHold = Date.now() < captureHoldUntil
		const shouldShowMask =
			!captureHold && isAgentRunning && agentInTouch && currentTabId === (await myTabIdPromise)

		if (shouldShowMask) {
			const pc = getPC()
			pc.initMask()
			await pc.showMask()
		} else {
			// await getPC().hideMask()
			if (pageController) {
				pageController.hideMask()
				pageController.cleanUpHighlights()
			}
		}

		if (!isAgentRunning && agentInTouch) {
			if (pageController) {
				pageController.dispose()
				pageController = null
			}
		}
	}, 500)

	chrome.runtime.onMessage.addListener((message, sender, sendResponse): true | undefined => {
		if (message.type !== 'PAGE_CONTROL') {
			// sendResponse({
			// 	success: false,
			// 	error: `[RemotePageController.ContentScript]: Invalid message type: ${message.type}`,
			// })
			return
		}

		const { action, payload } = message
		const methodName = getMethodName(action)

		const pc = getPC() as any

		switch (action) {
			case 'get_last_update_time':
			case 'get_browser_state':
			case 'update_tree':
			case 'clean_up_highlights':
			case 'click_element':
			case 'input_text':
			case 'select_option':
			case 'scroll':
			case 'scroll_horizontally':
			case 'get_evidence_snapshot':
			case 'describe_element':
				pc[methodName](...(payload || []))
					.then((result: any) => sendResponse(result))
					.catch((error: any) =>
						sendResponse({
							success: false,
							error: error instanceof Error ? error.message : String(error),
						})
					)
				break

			case 'capture_prepare': {
				// Hide everything the agent draws so screenshots show the page only.
				captureHoldUntil = Date.now() + CAPTURE_HOLD_MAX_MS
				Promise.resolve(pageController?.hideMask())
					.then(() => pageController?.cleanUpHighlights())
					// Two frames so the browser has painted without the overlay.
					.then(
						() =>
							new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
					)
					.then(() => sendResponse({ success: true }))
					.catch((error: unknown) => sendResponse({ success: false, error: String(error) }))
				break
			}

			case 'capture_done':
				// The 500ms mask poll re-shows the mask on its next tick.
				captureHoldUntil = 0
				sendResponse({ success: true })
				break

			default:
				sendResponse({
					success: false,
					error: `Unknown PAGE_CONTROL action: ${action}`,
				})
		}

		return true
	})
}

function getMethodName(action: string): string {
	switch (action) {
		case 'get_last_update_time':
			return 'getLastUpdateTime' as const
		case 'get_browser_state':
			return 'getBrowserState' as const
		case 'update_tree':
			return 'updateTree' as const
		case 'clean_up_highlights':
			return 'cleanUpHighlights' as const

		// DOM actions

		case 'click_element':
			return 'clickElement' as const
		case 'input_text':
			return 'inputText' as const
		case 'select_option':
			return 'selectOption' as const
		case 'scroll':
			return 'scroll' as const
		case 'scroll_horizontally':
			return 'scrollHorizontally' as const

		// Dark Pattern Hunter additions

		case 'get_evidence_snapshot':
			return 'getEvidenceSnapshot' as const
		case 'describe_element':
			return 'describeElement' as const

		default:
			return action
	}
}
