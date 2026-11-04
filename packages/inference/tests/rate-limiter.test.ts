import { describe, it, expect } from 'vitest';
import {
  RateLimiter,
  resolveRateLimitConfig,
  pickRateLimitKey,
  getProviderDelayMs,
  executeWithRateLimit,
  PROVIDER_RATE_LIMIT_CONFIGS,
} from '../src/rate-limiter.js';
import type { DPHModelConfig } from '@darkpatternhunter/configuration';

function makeConfig(overrides: Partial<DPHModelConfig> = {}): DPHModelConfig {
  return {
    provider: 'openai',
    modelName: 'gpt-4o',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: 'test-key',
    maxTokens: 2048,
    temperature: 0.1,
    supportsImages: true,
    ...overrides,
  };
}

describe('rate-limiter', () => {
  describe('pickRateLimitKey', () => {
    it('returns "local" for lmstudio', () => {
      expect(pickRateLimitKey(makeConfig({ provider: 'lmstudio', baseUrl: 'http://localhost:1234/v1' }))).toBe('local');
    });

    it('returns "local" for any registry local server (Ollama)', () => {
      expect(pickRateLimitKey(makeConfig({ provider: 'ollama', baseUrl: 'http://localhost:11434/v1' }))).toBe('local');
    });

    it('returns "local" for vllm', () => {
      expect(pickRateLimitKey(makeConfig({ provider: 'vllm', baseUrl: 'http://localhost:8000/v1' }))).toBe('local');
    });

    it('returns "openrouter_free" for :free models', () => {
      expect(pickRateLimitKey(makeConfig({ provider: 'openrouter', modelName: 'google/gemma-3-27b-it:free' }))).toBe('openrouter_free');
    });

    it('returns "openrouter_paid" for paid models', () => {
      expect(pickRateLimitKey(makeConfig({ provider: 'openrouter', modelName: 'anthropic/claude-3.5-sonnet' }))).toBe('openrouter_paid');
    });

    it('returns the provider name for openai/anthropic/azure', () => {
      expect(pickRateLimitKey(makeConfig({ provider: 'openai' }))).toBe('openai');
      expect(pickRateLimitKey(makeConfig({ provider: 'anthropic' }))).toBe('anthropic');
      expect(pickRateLimitKey(makeConfig({ provider: 'azure' }))).toBe('azure');
    });
  });

  describe('resolveRateLimitConfig', () => {
    it('returns the per-provider defaults', () => {
      const cfg = resolveRateLimitConfig(makeConfig({ provider: 'openai' }));
      expect(cfg.delayMs).toBe(PROVIDER_RATE_LIMIT_CONFIGS.openai.delayMs);
      expect(cfg.maxRetries).toBe(PROVIDER_RATE_LIMIT_CONFIGS.openai.maxRetries);
    });

    it('uses openrouter_free config for :free models', () => {
      const cfg = resolveRateLimitConfig(makeConfig({
        provider: 'openrouter',
        modelName: 'google/gemma-3-27b-it:free',
      }));
      expect(cfg.delayMs).toBe(PROVIDER_RATE_LIMIT_CONFIGS.openrouter_free.delayMs);
    });

    it('allows extraConfig.rateLimitDelayMs to override delay', () => {
      const cfg = resolveRateLimitConfig(makeConfig({
        provider: 'openai',
        extraConfig: { rateLimitDelayMs: 1234 },
      }));
      expect(cfg.delayMs).toBe(1234);
      // maxRetries should still be the default.
      expect(cfg.maxRetries).toBe(PROVIDER_RATE_LIMIT_CONFIGS.openai.maxRetries);
    });
  });

  describe('getProviderDelayMs', () => {
    it('returns the provider delay without a model config instance', () => {
      expect(getProviderDelayMs('openai')).toBe(PROVIDER_RATE_LIMIT_CONFIGS.openai.delayMs);
      expect(getProviderDelayMs('lmstudio')).toBe(PROVIDER_RATE_LIMIT_CONFIGS.local.delayMs);
      expect(getProviderDelayMs('ollama')).toBe(PROVIDER_RATE_LIMIT_CONFIGS.local.delayMs);
    });

    it('returns free-tier delay for :free models', () => {
      expect(getProviderDelayMs('openrouter', 'google/gemma-3-27b-it:free')).toBe(
        PROVIDER_RATE_LIMIT_CONFIGS.openrouter_free.delayMs,
      );
    });
  });

  describe('RateLimiter', () => {
    it('executes a function and returns its result', async () => {
      const limiter = new RateLimiter(makeConfig(), {
        nowImpl: () => 0,
        sleepImpl: async () => {},
      });
      const result = await limiter.execute(async () => 42);
      expect(result).toBe(42);
    });

    it('retries on 429 errors with exponential backoff', async () => {
      let attempts = 0;
      const sleepLog: number[] = [];
      const limiter = new RateLimiter(makeConfig({ provider: 'openai' }), {
        nowImpl: () => 0,
        sleepImpl: async (ms) => { sleepLog.push(ms); },
      });
      const result = await limiter.execute(async () => {
        attempts++;
        if (attempts < 3) {
          throw new Error('HTTP 429: Too Many Requests');
        }
        return 'success';
      }, { label: 'test' });
      expect(result).toBe('success');
      expect(attempts).toBe(3);
      // First sleep is the initial rate-limit delay (500ms for openai).
      // Then exponential backoff: retryBaseMs * 2^(attempt-2) for attempt 2, 3, ...
      // For openai: retryBaseMs=2000. So attempt 2 → 2000*2^0 = 2000; attempt 3 → 2000*2^1 = 4000.
      expect(sleepLog).toHaveLength(3);
      expect(sleepLog[0]).toBe(500);  // initial rate-limit delay
      expect(sleepLog[1]).toBe(2000); // retry 1 backoff
      expect(sleepLog[2]).toBe(4000); // retry 2 backoff
    });

    it('does NOT retry on non-rate-limit errors', async () => {
      let attempts = 0;
      const limiter = new RateLimiter(makeConfig(), {
        nowImpl: () => 0,
        sleepImpl: async () => {},
      });
      await expect(
        limiter.execute(async () => {
          attempts++;
          throw new Error('Internal server error');
        }),
      ).rejects.toThrow('Internal server error');
      expect(attempts).toBe(1);
    });

    it('throws after maxRetries exhausted on 429', async () => {
      let attempts = 0;
      const limiter = new RateLimiter(makeConfig({ provider: 'openai' }), {
        nowImpl: () => 0,
        sleepImpl: async () => {},
      });
      await expect(
        limiter.execute(async () => {
          attempts++;
          throw new Error('429 Too Many Requests');
        }, { maxRetries: 2, label: 'test' }),
      ).rejects.toThrow(/Rate limit exceeded after 2 retries/);
      // maxRetries=2 means up to 3 total attempts (initial + 2 retries).
      expect(attempts).toBe(3);
    });

    it('detects "rate limit" in lowercase error messages', async () => {
      let attempts = 0;
      const limiter = new RateLimiter(makeConfig(), {
        nowImpl: () => 0,
        sleepImpl: async () => {},
      });
      const result = await limiter.execute(async () => {
        attempts++;
        if (attempts < 2) throw new Error('rate limit exceeded');
        return 'ok';
      });
      expect(result).toBe('ok');
      expect(attempts).toBe(2);
    });

    it('detects "too many requests" in error messages', async () => {
      let attempts = 0;
      const limiter = new RateLimiter(makeConfig(), {
        nowImpl: () => 0,
        sleepImpl: async () => {},
      });
      const result = await limiter.execute(async () => {
        attempts++;
        if (attempts < 2) throw new Error('Too many requests');
        return 'ok';
      });
      expect(result).toBe('ok');
      expect(attempts).toBe(2);
    });

    it('resets state on success', async () => {
      const limiter = new RateLimiter(makeConfig(), {
        nowImpl: () => 0,
        sleepImpl: async () => {},
      });
      await limiter.execute(async () => 'ok');
      const state = limiter.getState();
      expect(state.isProcessing).toBe(false);
      expect(state.retryCount).toBe(0);
    });

    it('reset() clears state', async () => {
      const limiter = new RateLimiter(makeConfig(), {
        nowImpl: () => 0,
        sleepImpl: async () => {},
      });
      // Cause some state changes.
      await limiter.execute(async () => 'ok');
      limiter.reset();
      const state = limiter.getState();
      expect(state.isProcessing).toBe(false);
      expect(state.lastRequestTime).toBe(0);
      expect(state.nextRequestTime).toBe(0);
    });

    it('enforces inter-request delay', async () => {
      let currentTime = 1000;
      const sleepCalls: number[] = [];
      const limiter = new RateLimiter(
        makeConfig({ provider: 'openai', extraConfig: { rateLimitDelayMs: 500 } }),
        {
          nowImpl: () => currentTime,
          sleepImpl: async (ms) => {
            sleepCalls.push(ms);
            currentTime += ms;
          },
        },
      );
      // First call: lastRequestTime=0, elapsed=1000 > 500 → no sleep.
      await limiter.execute(async () => 'first');
      // Second call: lastRequestTime=1000 (set by first call after sleep),
      // elapsed=0 → sleep 500ms.
      await limiter.execute(async () => 'second');
      expect(sleepCalls).toContain(500);
    });
  });

  describe('executeWithRateLimit (module-level)', () => {
    it('creates a fresh limiter and executes the function', async () => {
      const result = await executeWithRateLimit(
        async () => 42,
        makeConfig(),
        { label: 'test' },
      );
      expect(result).toBe(42);
    });
  });
});
