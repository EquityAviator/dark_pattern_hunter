/**
 * Live Guard — React view (research-workspace design).
 *
 * Presentation only: scanning, highlights, restore and focus are done by
 * `LiveGuardController`, state by `useLiveGuard`, both unchanged. Journey
 * mode renders the existing `JourneyPanel` as is (the evaluation harness
 * drives it by its labels: "Journey (beta)", "Start journey").
 */

import {
  ApiOutlined,
  ClearOutlined,
  DownOutlined,
  LoadingOutlined,
  NodeIndexOutlined,
  RadarChartOutlined,
  SafetyCertificateOutlined,
  ScanOutlined,
  SearchOutlined,
  TranslationOutlined,
} from '@ant-design/icons';
import { Segmented } from 'antd';
import { useEffect, useState } from 'react';
import type { AIReadyState } from '../../hooks/useGlobalAIConfig';
import { JourneyPanel } from '../journey/JourneyPanel';
import { PageHeader, PanelHeader, TabStrip } from '../shell/ui';
import type { LiveGuardController } from './LiveGuardController';
import { useLiveGuard } from './useLiveGuard';

export interface LiveGuardViewProps {
  readonly controller: LiveGuardController;
  readonly tabId: number | null;
  readonly url: string;
  readonly readyState: AIReadyState;
  readonly onOpenSettings?: () => void;
}

type Mode = 'quick' | 'journey';
type Detection = ReturnType<typeof useLiveGuard>['detections'][number];

/** Severity → signal dot colour of the design system. */
function severityTone(severity: string): 'rose' | 'amber' | 'blue' | 'green' {
  switch (severity) {
    case 'critical':
    case 'high':
      return 'rose';
    case 'medium':
      return 'amber';
    case 'low':
      return 'blue';
    default:
      return 'green';
  }
}

function hostOf(url: string): string {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol)
      ? u.hostname.replace(/^www\./, '')
      : 'this tab';
  } catch {
    return 'this tab';
  }
}

function SignalCard({
  detection,
  onFocus,
}: { readonly detection: Detection; readonly onFocus: () => void }) {
  const [open, setOpen] = useState(false);
  const confidence = Math.round((detection.confidence as number) * 100);
  return (
    <div
      className={`signal ${open ? 'signal-open' : ''}`}
      onMouseEnter={onFocus}
    >
      <button
        type="button"
        className="signal-head"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onFocus={onFocus}
      >
        <span className={`signal-dot ${severityTone(detection.severity)}`} />
        <span className="signal-info">
          <strong>{detection.category}</strong>
          <span>
            {detection.severity} · {confidence}% confidence
          </span>
        </span>
        <DownOutlined className={`signal-chevron ${open ? 'rotated' : ''}`} />
      </button>
      {open && (
        <div className="signal-detail">
          {detection.location && (
            <>
              <p className="signal-detail-title">Where</p>
              <p>{detection.location}</p>
            </>
          )}
          <p className="signal-detail-title">What we found</p>
          <p>{detection.description}</p>
          {detection.counterMeasure && (
            <>
              <p className="signal-detail-title">What you can do</p>
              <p className="counter">{detection.counterMeasure}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function LiveGuardView({
  controller,
  tabId,
  url,
  readyState,
  onOpenSettings,
}: LiveGuardViewProps) {
  const {
    isScanning,
    progressLog,
    detections,
    error,
    scan,
    clear,
    focusPattern,
    currentSession,
  } = useLiveGuard(controller);
  const [mode, setMode] = useState<Mode>('quick');
  const [language, setLanguage] = useState<'EN' | 'اردو'>(
    controller.language === 'urdu' ? 'اردو' : 'EN',
  );

  // Auto-clear page overlays when the panel unmounts or the tab changes.
  useEffect(() => {
    return () => {
      void controller.clearHighlights();
    };
  }, [controller, tabId]);

  const canScan = readyState.isReady && tabId !== null && !isScanning;
  const scanned = !!currentSession?.completed;

  const host = hostOf(url);

  return (
    <>
      <PageHeader title="Live guard" />

      <div className="mode-switch">
        <TabStrip<Mode>
          value={mode}
          onChange={setMode}
          tabs={[
            { key: 'quick', label: 'Quick scan', icon: <ScanOutlined /> },
            {
              key: 'journey',
              label: 'Journey (beta)',
              icon: <NodeIndexOutlined />,
            },
          ]}
        />
      </div>

      {!readyState.isReady && (
        <div className="callout">
          <ApiOutlined />
          <div>
            <strong>AI model not ready</strong>
            {readyState.errorMessage ?? 'Choose a model in Settings.'}
          </div>
          {onOpenSettings && (
            <button
              type="button"
              className="button button-outline button-small callout-action"
              onClick={onOpenSettings}
            >
              Settings
            </button>
          )}
        </div>
      )}

      {mode === 'journey' ? (
        <section className="panel">
          <div className="panel-body">
            <JourneyPanel tabId={tabId} url={url} readyState={readyState} />
          </div>
        </section>
      ) : (
        <div className="panel-stack">
          <section className="panel scan-card">
            <div className="scan-card-row">
              <div className="scan-target">
                <span className="scan-target-icon">
                  <SafetyCertificateOutlined />
                </span>
                <div>
                  <span className="scan-target-label">Current tab</span>
                  <strong title={url}>{host}</strong>
                </div>
              </div>
              <button
                type="button"
                className="button button-primary"
                disabled={!canScan}
                onClick={() => tabId !== null && void scan(tabId, url)}
              >
                {isScanning ? <LoadingOutlined /> : <SearchOutlined />}
                {isScanning ? 'Scanning…' : 'Scan page'}
              </button>
            </div>
            <div className="scan-card-tools">
              <Segmented
                size="small"
                value={language}
                options={[
                  { value: 'EN', label: 'English' },
                  { value: 'اردو', label: 'اردو' },
                ]}
                onChange={(v) => {
                  const next = v as 'EN' | 'اردو';
                  setLanguage(next);
                  controller.language = next === 'EN' ? 'english' : 'urdu';
                }}
              />
              <button
                type="button"
                className="text-button"
                onClick={clear}
                disabled={isScanning || detections.length === 0}
              >
                <ClearOutlined /> Clear highlights
              </button>
            </div>
          </section>

          {error && (
            <div className="callout error" role="alert">
              <ScanOutlined />
              <div>
                <strong>Scan failed</strong>
                {error}
              </div>
            </div>
          )}

          <section className="panel detection-panel">
            <PanelHeader
              icon={<RadarChartOutlined />}
              title={isScanning ? 'Scanning…' : 'Results'}
              action={
                scanned && !isScanning ? (
                  <span className="subtle-label">
                    {detections.length}{' '}
                    {detections.length === 1 ? 'pattern' : 'patterns'}
                  </span>
                ) : undefined
              }
            />
            {isScanning ? (
              <ul className="progress-log" aria-live="polite">
                {progressLog.length === 0 && (
                  <li className="current">Starting the scan…</li>
                )}
                {progressLog.slice(-8).map((msg, i, arr) => (
                  <li
                    key={`${i}-${msg}`}
                    className={i === arr.length - 1 ? 'current' : ''}
                  >
                    {msg}
                  </li>
                ))}
              </ul>
            ) : detections.length > 0 ? (
              <div className="signal-list">
                {detections.map((d, i) => (
                  <SignalCard
                    key={d.id}
                    detection={d}
                    onFocus={() => void focusPattern(i)}
                  />
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <strong>
                  {scanned ? 'No dark patterns found' : 'No scan yet'}
                </strong>
                <p>
                  {scanned
                    ? 'Nothing manipulative on the visible part of this page.'
                    : 'Scan the page to check it for dark patterns.'}
                </p>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
