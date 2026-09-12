/**
 * @darkpatternhunter/inference — LM Studio /v1/models discovery.
 *
 * Behaviorally equivalent: legacy `packages/core/src/ai-model/service-caller/lm-studio-discovery.ts`.
 * Same interface, same defaults, same fetch behavior.
 */

/**
 * Interface for LM Studio model response (OpenAI-compatible /v1/models format).
 */
export interface LMStudioModel {
  readonly id: string;
  readonly object: string;
  readonly created: number;
  readonly owned_by: string;
}

/**
 * Interface for LM Studio models list response.
 */
export interface LMStudioModelsResponse {
  readonly object: string;
  readonly data: LMStudioModel[];
}

/**
 * Interface for model discovery result.
 */
export interface ModelDiscoveryResult {
  readonly success: boolean;
  readonly models: LMStudioModel[];
  readonly error?: string;
}

/** LM Studio default host. */
export const LM_STUDIO_DEFAULT_HOST = 'http://localhost:1234';

/** LM Studio /v1/models endpoint path. */
export const LM_STUDIO_MODELS_ENDPOINT = '/v1/models';

/**
 * Discover available models from an LM Studio (or any OpenAI-compatible) server.
 *
 * Behaviorally equivalent: legacy `discoverLMStudioModels()`.
 *
 * @param host - The server host (default: http://localhost:1234)
 * @param fetchImpl - Optional fetch override (for tests).
 */
export async function discoverLMStudioModels(
  host: string = LM_STUDIO_DEFAULT_HOST,
  fetchImpl: typeof fetch = fetch,
): Promise<ModelDiscoveryResult> {
  try {
    const url = `${host}${LM_STUDIO_MODELS_ENDPOINT}`;
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = (await response.json()) as LMStudioModelsResponse;
    return {
      success: true,
      models: data.data,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return {
      success: false,
      models: [],
      error: errorMessage,
    };
  }
}

/**
 * Check if the LM Studio server is running.
 *
 * Behaviorally equivalent: legacy `isLMStudioServerRunning()`.
 */
export async function isLMStudioServerRunning(
  host: string = LM_STUDIO_DEFAULT_HOST,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const result = await discoverLMStudioModels(host, fetchImpl);
    return result.success;
  } catch {
    return false;
  }
}

/**
 * Get the first available model from LM Studio.
 * Useful for auto-detection when only one model is loaded.
 *
 * Behaviorally equivalent: legacy `getFirstAvailableModel()`.
 */
export async function getFirstAvailableModel(
  host: string = LM_STUDIO_DEFAULT_HOST,
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  const result = await discoverLMStudioModels(host, fetchImpl);
  if (result.success && result.models.length > 0) {
    return result.models[0].id;
  }
  return null;
}

/**
 * Get model IDs as an array of strings.
 *
 * Behaviorally equivalent: legacy `getModelIds()`.
 */
export async function getModelIds(
  host: string = LM_STUDIO_DEFAULT_HOST,
  fetchImpl: typeof fetch = fetch,
): Promise<string[]> {
  const result = await discoverLMStudioModels(host, fetchImpl);
  if (result.success) {
    return result.models.map((model) => model.id);
  }
  return [];
}
