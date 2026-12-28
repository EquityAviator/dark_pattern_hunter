/**
 * Ported from Alibaba page-agent v1.12.4 (MIT). Dark Pattern Hunter adds
 * evidence snapshots, element lookup and the capture handshake below.
 */
import type {
	BrowserState,
	EvidenceElement,
	EvidenceSnapshot,
} from '@darkpatternhunter/page-controller'

import type { TabsController } from './TabsController'

const PREFIX = '[RemotePageController]'

const debug = console.debug.bind(console, `\x1b[90m${PREFIX}\x1b[0m`)

function sendMessage(message: {
	type: 'PAGE_CONTROL'
	action: string
	targetTabId: number
	payload?: any
}): Promise<any> {
	return chrome.runtime.sendMessage(message).catch((error) => {
		console.error(PREFIX, message.action, error)
		return null
	})
}

/**
 * Agent side page controller.
 * - live in the agent env (extension page or content script)
 * - communicates with remote PageController via sw
 */
export class RemotePageController {
	tabsController: TabsController

	constructor(tabsController: TabsController) {
		this.tabsController = tabsController
	}

	get currentTabId(): number | null {
		return this.tabsController.currentTabId
	}

	private async getCurrentUrl(): Promise<string> {
		if (!this.currentTabId) return ''
		const { url } = await this.tabsController.getTabInfo(this.currentTabId)
		return url || ''
	}

	private async getCurrentTitle(): Promise<string> {
		if (!this.currentTabId) return ''
		const { title } = await this.tabsController.getTabInfo(this.currentTabId)
		return title || ''
	}

	async getLastUpdateTime(): Promise<number> {
		if (!this.currentTabId) throw new Error('tabsController not initialized.')
		return sendMessage({
			type: 'PAGE_CONTROL',
			action: 'get_last_update_time',
			targetTabId: this.currentTabId,
		})
	}

	async getBrowserState(): Promise<BrowserState> {
		let browserState: BrowserState
		debug('getBrowserState', this.currentTabId)

		const currentUrl = await this.getCurrentUrl()
		const currentTitle = await this.getCurrentTitle()

		if (!this.currentTabId || !isContentScriptAllowed(currentUrl)) {
			browserState = {
				url: currentUrl,
				title: currentTitle,
				header: '',
				content: '(empty page. either current page is not readable or not loaded yet.)',
				footer: '',
			}
		} else {
			// Right after a click opens a new page, the old page's script is gone and the
			// new one may not answer yet: the reply is then an error or nothing. Wait and
			// ask again instead of handing the agent a state without page content.
			let reply: any = null
			for (let attempt = 0; attempt < BROWSER_STATE_ATTEMPTS; attempt++) {
				if (attempt) await new Promise((resolve) => setTimeout(resolve, BROWSER_STATE_RETRY_MS))
				reply = await sendMessage({
					type: 'PAGE_CONTROL',
					action: 'get_browser_state',
					targetTabId: this.currentTabId,
				})
				if (reply && typeof reply.content === 'string') break
			}
			browserState =
				reply && typeof reply.content === 'string'
					? reply
					: {
							url: await this.getCurrentUrl(),
							title: await this.getCurrentTitle(),
							header: '',
							content: '(empty page. either current page is not readable or not loaded yet.)',
							footer: '',
						}
		}

		const sum = await this.tabsController.summarizeTabs()
		browserState.header = sum + '\n\n' + (browserState.header || '')

		debug('getBrowserState: success', this.currentTabId, browserState)

		return browserState
	}

	async updateTree(): Promise<void> {
		if (!this.currentTabId || !isContentScriptAllowed(await this.getCurrentUrl())) {
			return
		}

		await sendMessage({
			type: 'PAGE_CONTROL',
			action: 'update_tree',
			targetTabId: this.currentTabId,
		})
	}

	async cleanUpHighlights(): Promise<void> {
		if (!this.currentTabId || !isContentScriptAllowed(await this.getCurrentUrl())) {
			return
		}

		await sendMessage({
			type: 'PAGE_CONTROL',
			action: 'clean_up_highlights',
			targetTabId: this.currentTabId,
		})
	}

	// ======= Dark Pattern Hunter additions =======

	/** Structured evidence for the current tab (refreshes its DOM index). */
	async getEvidenceSnapshot(): Promise<EvidenceSnapshot | null> {
		if (!this.currentTabId || !isContentScriptAllowed(await this.getCurrentUrl())) return null
		const res = await sendMessage({
			type: 'PAGE_CONTROL',
			action: 'get_evidence_snapshot',
			targetTabId: this.currentTabId,
			payload: [],
		})
		return res && typeof res === 'object' && 'elements' in res ? (res as EvidenceSnapshot) : null
	}

	/** Describe an element by the index the agent last saw. */
	async describeElement(index: number): Promise<EvidenceElement | undefined> {
		if (!this.currentTabId || !isContentScriptAllowed(await this.getCurrentUrl())) return undefined
		const res = await sendMessage({
			type: 'PAGE_CONTROL',
			action: 'describe_element',
			targetTabId: this.currentTabId,
			payload: [index],
		})
		return res && typeof res === 'object' && 'index' in res ? (res as EvidenceElement) : undefined
	}

	/** Hide agent mask/cursor/highlights before a screenshot. */
	async prepareCapture(): Promise<void> {
		if (!this.currentTabId || !isContentScriptAllowed(await this.getCurrentUrl())) return
		await sendMessage({ type: 'PAGE_CONTROL', action: 'capture_prepare', targetTabId: this.currentTabId })
	}

	/** Let the agent mask come back after a screenshot. */
	async finishCapture(): Promise<void> {
		if (!this.currentTabId) return
		await sendMessage({ type: 'PAGE_CONTROL', action: 'capture_done', targetTabId: this.currentTabId })
	}

	async clickElement(...args: any[]): Promise<DomActionReturn> {
		const res = await this.remoteCallDomAction('click_element', args)
		// @note may cause page navigation, wait for 1 second to ensure the page loading started
		await new Promise((resolve) => setTimeout(resolve, 1000))
		return res
	}

	async inputText(...args: any[]): Promise<DomActionReturn> {
		return this.remoteCallDomAction('input_text', args)
	}

	async selectOption(...args: any[]): Promise<DomActionReturn> {
		return this.remoteCallDomAction('select_option', args)
	}

	async scroll(...args: any[]): Promise<DomActionReturn> {
		return this.remoteCallDomAction('scroll', args)
	}

	async scrollHorizontally(...args: any[]): Promise<DomActionReturn> {
		return this.remoteCallDomAction('scroll_horizontally', args)
	}

	// `execute_javascript` is intentionally not implemented: AbortSignal cannot cross context

	/** @note Managed by content script via storage polling. */
	async showMask(): Promise<void> {}
	/** @note Managed by content script via storage polling. */
	async hideMask(): Promise<void> {}
	/** @note Managed by content script via storage polling. */
	dispose(): void {}

	private async remoteCallDomAction(action: string, payload: any[]): Promise<DomActionReturn> {
		if (!this.currentTabId) {
			return { success: false, message: 'RemotePageController not initialized.' }
		}

		if (!isContentScriptAllowed(await this.getCurrentUrl())) {
			return {
				success: false,
				message:
					'Operation not allowed on this page. Use open_new_tab to navigate to a web page first.',
			}
		}

		const res = await sendMessage({
			type: 'PAGE_CONTROL',
			action: action,
			targetTabId: this.currentTabId!,
			payload,
		})
		if (res && typeof res === 'object' && typeof res.success === 'boolean')
			return { success: res.success, message: String(res.message ?? res.error ?? '') }
		// No reply: the page unloaded while the action ran (a click that opened a new page).
		return {
			success: true,
			message: 'The page changed or started loading while this action ran. Check the new page before acting again.',
		}
	}
}

// The page script is injected at document_idle, which heavy shop pages reach late: ~15 s.
const BROWSER_STATE_ATTEMPTS = 10
const BROWSER_STATE_RETRY_MS = 1500

interface DomActionReturn {
	success: boolean
	message: string
}

/**
 * Check if a URL can run content scripts.
 */
export function isContentScriptAllowed(url: string | undefined): boolean {
	if (!url) return false

	const restrictedPatterns = [
		/^chrome:\/\//,
		/^chrome-extension:\/\//,
		/^about:/,
		/^edge:\/\//,
		/^brave:\/\//,
		/^opera:\/\//,
		/^vivaldi:\/\//,
		/^file:\/\//,
		/^view-source:/,
		/^devtools:\/\//,
	]

	return !restrictedPatterns.some((pattern) => pattern.test(url))
}
