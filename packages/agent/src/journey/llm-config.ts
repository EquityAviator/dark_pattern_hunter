/**
 * Map Dark Pattern Hunter's model configuration onto the agent's LLM config.
 *
 * The navigator needs a model with tool (function) calling. The same provider
 * settings the user saved for detection are reused; vision is not required.
 */
import type { DPHModelConfig } from '@darkpatternhunter/configuration'

import type { LLMConfig } from '../llms'

const LOCAL_PROVIDERS = new Set(['lmstudio', 'ui-tars', 'vllm'])

function trimSlash(url: string): string {
	return url.replace(/\/+$/, '')
}

export function toAgentLLMConfig(model: DPHModelConfig): LLMConfig {
	if (model.provider === 'azure') {
		throw new Error('Journey mode does not support the Azure provider yet — choose another provider in Settings.')
	}
	if (!model.modelName) throw new Error('No model configured — open Settings to choose one.')

	if (model.provider === 'anthropic') {
		const base = trimSlash(model.baseUrl || 'https://api.anthropic.com')
		return {
			protocol: 'anthropic-messages',
			baseURL: /\/v\d+$/.test(base) ? base : `${base}/v1`,
			model: model.modelName,
			apiKey: model.apiKey,
			maxTokens: model.maxTokens,
		}
	}

	if (!model.baseUrl) throw new Error(`No base URL known for provider "${model.provider}".`)
	let baseURL = trimSlash(model.baseUrl)
	if (LOCAL_PROVIDERS.has(model.provider) && !/\/v\d+$/.test(baseURL)) baseURL = `${baseURL}/v1`

	return {
		protocol: 'openai-chat-completions',
		baseURL,
		model: model.modelName,
		apiKey: model.apiKey,
		maxTokens: model.maxTokens,
		// Many local OpenAI-compatible servers reject a *named* tool_choice.
		disableNamedToolChoice: LOCAL_PROVIDERS.has(model.provider),
	}
}
