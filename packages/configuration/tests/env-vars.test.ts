import { describe, it, expect } from 'vitest';
import {
  DPH_ENV_VARS,
  LEGACY_COMPAT_MAP,
  DPH_ENV_DEFAULTS,
  getEnvValue,
  getEnvNumber,
  getEnvBoolean,
} from '../src/env-vars.js';

describe('env-vars', () => {
  it('DPH_ENV_VARS has all expected keys', () => {
    expect(DPH_ENV_VARS.AI_PROVIDER).toBe('DPH_AI_PROVIDER');
    expect(DPH_ENV_VARS.DETECTION_MODEL).toBe('DPH_DETECTION_MODEL');
    expect(DPH_ENV_VARS.SCAN_MAX_VIEWPORTS).toBe('DPH_SCAN_MAX_VIEWPORTS');
    expect(DPH_ENV_VARS.USE_NEW_STACK).toBe('DPH_USE_NEW_STACK');
  });

  it('LEGACY_COMPAT_MAP maps legacy vars to DPH-native names', () => {
    expect(LEGACY_COMPAT_MAP.OPENAI_API_KEY).toBe(DPH_ENV_VARS.AI_API_KEY);
    expect(LEGACY_COMPAT_MAP.MIDSCENE_MODEL_NAME).toBe(DPH_ENV_VARS.DETECTION_MODEL);
    expect(LEGACY_COMPAT_MAP.DPH_MODEL_NAME).toBe(DPH_ENV_VARS.DETECTION_MODEL);
  });

  it('DPH_ENV_DEFAULTS provides sensible defaults', () => {
    expect(DPH_ENV_DEFAULTS[DPH_ENV_VARS.SCAN_MAX_VIEWPORTS]).toBe('6');
    expect(DPH_ENV_DEFAULTS[DPH_ENV_VARS.SCAN_MAX_INTERACTIONS]).toBe('5');
    expect(DPH_ENV_VARS.SCAN_VIEWPORT_WIDTH).toBe('DPH_SCAN_VIEWPORT_WIDTH');
    // The DPH-native stack is now the default (legacy Midscene stack removed).
    expect(DPH_ENV_DEFAULTS[DPH_ENV_VARS.USE_NEW_STACK]).toBe('true');
  });

  it('getEnvValue prefers DPH-native vars', () => {
    process.env.DPH_SCAN_MAX_VIEWPORTS = '8';
    expect(getEnvValue(DPH_ENV_VARS.SCAN_MAX_VIEWPORTS)).toBe('8');
    delete process.env.DPH_SCAN_MAX_VIEWPORTS;
  });

  it('getEnvValue falls back to legacy compat', () => {
    delete process.env.DPH_AI_API_KEY;
    process.env.OPENAI_API_KEY = 'sk-test-legacy';
    expect(getEnvValue(DPH_ENV_VARS.AI_API_KEY)).toBe('sk-test-legacy');
    delete process.env.OPENAI_API_KEY;
  });

  it('getEnvValue falls back to defaults', () => {
    delete process.env.DPH_SCAN_MAX_VIEWPORTS;
    delete process.env.MIDSCENE_RUN_DIR;
    expect(getEnvValue(DPH_ENV_VARS.SCAN_MAX_VIEWPORTS)).toBe('6');
  });

  it('getEnvNumber parses numeric values', () => {
    process.env.DPH_SCAN_MAX_VIEWPORTS = '12';
    expect(getEnvNumber(DPH_ENV_VARS.SCAN_MAX_VIEWPORTS, 6)).toBe(12);
    delete process.env.DPH_SCAN_MAX_VIEWPORTS;
  });

  it('getEnvNumber returns fallback for non-numeric', () => {
    process.env.DPH_SCAN_MAX_VIEWPORTS = 'not-a-number';
    expect(getEnvNumber(DPH_ENV_VARS.SCAN_MAX_VIEWPORTS, 6)).toBe(6);
    delete process.env.DPH_SCAN_MAX_VIEWPORTS;
  });

  it('getEnvBoolean parses boolean values', () => {
    process.env.DPH_USE_NEW_STACK = 'true';
    expect(getEnvBoolean(DPH_ENV_VARS.USE_NEW_STACK, false)).toBe(true);
    process.env.DPH_USE_NEW_STACK = 'false';
    expect(getEnvBoolean(DPH_ENV_VARS.USE_NEW_STACK, true)).toBe(false);
    delete process.env.DPH_USE_NEW_STACK;
  });
});
