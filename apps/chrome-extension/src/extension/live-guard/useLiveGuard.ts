/**
 * Live Guard — React state hook.
 *
 * Wraps `LiveGuardController` and exposes scan state to the view.
 * Replaces the state management previously embedded in live-guard/index.tsx.
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import type { DarkPatternDetection, ScanSession } from '@darkpatternhunter/domain';
import type { LiveGuardController } from './LiveGuardController';

export interface LiveGuardState {
  readonly isScanning: boolean;
  readonly progressLog: readonly string[];
  readonly detections: readonly DarkPatternDetection[];
  readonly error: string | null;
  readonly currentSession: ScanSession | null;
}

export interface UseLiveGuardResult extends LiveGuardState {
  readonly scan: (tabId: number, url: string) => Promise<void>;
  readonly clear: () => void;
  readonly focusPattern: (index: number) => void;
  readonly restore: (tabId: number, url: string) => Promise<void>;
}

const INITIAL_STATE: LiveGuardState = {
  isScanning: false,
  progressLog: [],
  detections: [],
  error: null,
  currentSession: null,
};

export function useLiveGuard(controller: LiveGuardController): UseLiveGuardResult {
  const [state, setState] = useState<LiveGuardState>(INITIAL_STATE);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Stream coordinator progress into the log (functional updates — no stale closures).
  useEffect(() => {
    controller.progressListener = (message) => {
      if (!mountedRef.current) return;
      setState((prev) => ({ ...prev, progressLog: [...prev.progressLog, message] }));
    };
    return () => {
      controller.progressListener = null;
    };
  }, [controller]);

  const scan = useCallback(
    async (tabId: number, url: string) => {
      setState((prev) => ({
        ...prev,
        isScanning: true,
        error: null,
        progressLog: [],
        detections: [],
      }));
      try {
        const session = await controller.scan(tabId, url);
        if (!mountedRef.current) return;
        setState({
          isScanning: false,
          progressLog: [],
          detections: session.detections,
          error: null,
          currentSession: session,
        });
      } catch (err) {
        if (!mountedRef.current) return;
        setState((prev) => ({
          ...prev,
          isScanning: false,
          error: err instanceof Error ? err.message : String(err),
        }));
      }
    },
    [controller],
  );

  const clear = useCallback(() => {
    controller.reset();
    setState(INITIAL_STATE);
  }, [controller]);

  const focusPattern = useCallback(
    (index: number) => {
      void controller.focusPattern(index);
    },
    [controller],
  );

  const restore = useCallback(
    async (tabId: number, url: string) => {
      const detections = await controller.restoreLastScan(tabId, url);
      if (detections.length > 0 && mountedRef.current) {
        setState((prev) => ({ ...prev, detections }));
      }
    },
    [controller],
  );

  return { ...state, scan, clear, focusPattern, restore };
}
