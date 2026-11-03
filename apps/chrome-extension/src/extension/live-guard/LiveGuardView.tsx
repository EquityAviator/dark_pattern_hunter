/**
 * Live Guard — React view.
 *
 * Renders the scan UI shell: ready-state gate, scan/clear controls, language
 * toggle, live progress timeline, and the detected-pattern list with
 * focus-on-click + counter-measure education. All orchestration lives in
 * `LiveGuardController`; all state in `useLiveGuard`.
 */

import { useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Segmented,
  Space,
  Timeline,
  Typography,
} from 'antd';
import { SafetyCertificateOutlined, ScanOutlined } from '@ant-design/icons';
import type { AIReadyState } from '../../hooks/useGlobalAIConfig';
import type { LiveGuardController } from './LiveGuardController';
import { useLiveGuard } from './useLiveGuard';
import { JourneyPanel } from '../journey/JourneyPanel';

const { Text, Title, Paragraph } = Typography;

export interface LiveGuardViewProps {
  readonly controller: LiveGuardController;
  readonly tabId: number | null;
  readonly url: string;
  readonly readyState: AIReadyState;
}

function severityColor(severity: string): string {
  switch (severity) {
    case 'critical':
      return 'red';
    case 'high':
      return 'orange';
    case 'medium':
      return 'gold';
    case 'low':
      return 'green';
    default:
      return 'default';
  }
}

function LiveGuardHeader({
  readyState,
  mode,
  onModeChange,
}: {
  readonly readyState: AIReadyState;
  readonly mode: 'quick' | 'journey';
  readonly onModeChange: (mode: 'quick' | 'journey') => void;
}) {
  return (
    <Space direction="vertical" size={8} style={{ width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Title level={4} style={{ margin: 0 }}>
          <SafetyCertificateOutlined /> Live Guard
        </Title>
        <Badge
          status={readyState.isReady ? 'success' : 'error'}
          text={readyState.isReady ? 'AI ready' : 'AI not configured'}
        />
      </div>
      <Segmented
        block
        value={mode}
        onChange={(v) => onModeChange(v as 'quick' | 'journey')}
        options={[
          { label: 'Quick scan', value: 'quick' },
          { label: 'Journey (beta)', value: 'journey' },
        ]}
      />
    </Space>
  );
}

export function LiveGuardView({ controller, tabId, url, readyState }: LiveGuardViewProps) {
  const { isScanning, progressLog, detections, error, scan, clear, focusPattern } =
    useLiveGuard(controller);

  // Auto-clear page overlays when the panel unmounts or the tab changes.
  useEffect(() => {
    return () => {
      void controller.clearHighlights();
    };
  }, [controller, tabId]);

  const canScan = readyState.isReady && tabId !== null && !isScanning;
  const [mode, setMode] = useState<'quick' | 'journey'>('quick');

  if (mode === 'journey') {
    return (
      <div style={{ padding: 12 }}>
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <LiveGuardHeader readyState={readyState} mode={mode} onModeChange={setMode} />
          <JourneyPanel tabId={tabId} url={url} readyState={readyState} />
        </Space>
      </div>
    );
  }

  return (
    <div style={{ padding: 12 }}>
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <LiveGuardHeader readyState={readyState} mode={mode} onModeChange={setMode} />

        {!readyState.isReady && (
          <Alert
            type="warning"
            showIcon
            message="AI model not ready"
            description={`${readyState.errorMessage ?? 'Configure a provider'} — open Settings to add an API key or connect a local model.`}
          />
        )}

        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space>
            <Button
              type="primary"
              icon={<ScanOutlined />}
              loading={isScanning}
              disabled={!canScan}
              onClick={() => tabId !== null && void scan(tabId, url)}
            >
              Scan Page
            </Button>
            <Button onClick={clear} disabled={isScanning || detections.length === 0}>
              Clear
            </Button>
          </Space>
          <Segmented
            size="small"
            options={['EN', 'اردو']}
            onChange={(v) => {
              controller.language = v === 'EN' ? 'english' : 'urdu';
            }}
          />
        </Space>

        {error && (
          <Alert type="error" message="Scan failed" description={error} closable showIcon />
        )}

        {isScanning && progressLog.length > 0 && (
          <Card size="small" title="Scan progress">
            <Timeline
              items={progressLog.slice(-8).map((msg, i) => ({
                key: i,
                color: i === progressLog.length - 1 ? 'blue' : 'gray',
                children: (
                  <Text style={{ fontSize: 12 }} type={i === progressLog.length - 1 ? undefined : 'secondary'}>
                    {msg}
                  </Text>
                ),
              }))}
            />
          </Card>
        )}

        {detections.length > 0 && (
          <Card size="small" title={`Detected patterns (${detections.length})`}>
            <Space direction="vertical" size={8} style={{ width: '100%' }}>
              {detections.map((d, i) => (
                <Card
                  key={d.id}
                  size="small"
                  hoverable
                  onMouseEnter={() => void focusPattern(i)}
                  style={{ cursor: 'pointer' }}
                >
                  <Space direction="vertical" size={2} style={{ width: '100%' }}>
                    <Space wrap>
                      <Text strong>{d.category}</Text>
                      <Text style={{ color: severityColor(d.severity) }}>● {d.severity}</Text>
                      <Text type="secondary">{(d.confidence as number).toFixed(2)}</Text>
                    </Space>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {d.location}
                    </Text>
                    <Text>{d.description}</Text>
                    <Text type="success" style={{ fontSize: 12 }}>
                      💡 {d.counterMeasure}
                    </Text>
                  </Space>
                </Card>
              ))}
            </Space>
          </Card>
        )}

        {detections.length === 0 && !isScanning && (
          <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 0 }}>
            Scan the current page to flag dark patterns — countdown pressure, hidden fees,
            pre-checked bundles, hard-to-close popups — with a counter-measure for each.
          </Paragraph>
        )}
      </Space>
    </div>
  );
}
