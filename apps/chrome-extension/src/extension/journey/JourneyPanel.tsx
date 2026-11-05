/**
 * Journey mode panel (beta) — multi-page dark-pattern journeys.
 *
 * Starts a journey script on the active tab and shows the live record
 * (results, step timeline). Finished journeys are saved automatically; the
 * history list reopens them, adds them to Dataset Collection or exports them.
 */

import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Checkbox, Collapse, Select, Space, Tag, Typography, message } from 'antd';
import { ArrowLeftOutlined, NodeIndexOutlined, StopOutlined } from '@ant-design/icons';
import { JOURNEY_SCRIPTS, type JourneyRecord } from '@darkpatternhunter/agent';
import type { AIReadyState } from '../../hooks/useGlobalAIConfig';
import { JourneyRunner } from '../../agent/JourneyRunner';
import type { JourneySummary } from '../../agent/journeyStore';
import { JourneyHistory } from './JourneyHistory';
import { JourneyRecordView } from './JourneyRecordView';

const { Text, Paragraph } = Typography;

export interface JourneyPanelProps {
  readonly tabId: number | null;
  readonly url: string;
  readonly readyState: AIReadyState;
}

export function JourneyPanel({ tabId, url, readyState }: JourneyPanelProps) {
  const runner = useMemo(() => new JourneyRunner(), []);
  const [record, setRecord] = useState<JourneyRecord | null>(null);
  const [liveDatasetIds, setLiveDatasetIds] = useState<string[]>([]);
  const [viewing, setViewing] = useState<{ record: JourneyRecord; summary: JourneySummary } | null>(null);
  const [historyKey, setHistoryKey] = useState(0);
  const [scriptId, setScriptId] = useState(JOURNEY_SCRIPTS[0]!.id);
  const [error, setError] = useState<string | null>(null);
  const [vision, setVision] = useState(true);
  const [addToDataset, setAddToDataset] = useState(false);

  useEffect(() => {
    const onUpdate = (e: Event) => setRecord({ ...(e as CustomEvent<JourneyRecord>).detail });
    const onSaved = (e: Event) => {
      const saved = (e as CustomEvent<JourneyRunner['saved']>).detail;
      if (saved?.error) message.warning(`Journey not saved: ${saved.error}`);
      if (saved?.datasetEntries) message.success(`Journey saved and ${saved.datasetEntries} page(s) added to the dataset`);
      setLiveDatasetIds(saved?.summary?.datasetEntryIds ?? []);
      setHistoryKey((k) => k + 1);
    };
    runner.addEventListener('update', onUpdate);
    runner.addEventListener('saved', onSaved);
    return () => {
      runner.removeEventListener('update', onUpdate);
      runner.removeEventListener('saved', onSaved);
      void runner.stop();
    };
  }, [runner]);

  const script = JOURNEY_SCRIPTS.find((s) => s.id === scriptId)!;
  const running = record?.status === 'running' || !!record?.analysing;
  const canStart = readyState.isReady && readyState.canUseTools && tabId !== null && !running && /^https?:/.test(url);

  const start = async () => {
    if (tabId === null) return;
    setError(null);
    setViewing(null);
    setLiveDatasetIds([]);
    try {
      await runner.start(script, { tabId, url }, { vision, addToDataset });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card size="small">
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          <Select
            value={scriptId}
            onChange={setScriptId}
            disabled={running}
            style={{ width: '100%' }}
            options={JOURNEY_SCRIPTS.map((s) => ({ value: s.id, label: s.title }))}
          />
          <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 0 }}>
            {script.goal}
          </Paragraph>
          <Space wrap size={4}>
            {script.targets.map((t) => (
              <Tag key={t} style={{ fontSize: 11 }}>
                {t}
              </Tag>
            ))}
          </Space>
          {script.requiresSignIn && (
            <Alert
              type="warning"
              showIcon
              style={{ fontSize: 12 }}
              message="Sign in to the site first (use a test account) — this journey starts from your account area."
            />
          )}
          <Collapse
            size="small"
            ghost
            items={[
              {
                key: 'basis',
                label: <Text style={{ fontSize: 12 }}>Procedure & research basis</Text>,
                children: (
                  <Space direction="vertical" size={2}>
                    {script.agentRules.map((r) => (
                      <Text key={r} style={{ fontSize: 11 }}>
                        • {r}
                      </Text>
                    ))}
                    {script.basis.map((b) => (
                      <Text key={b} type="secondary" style={{ fontSize: 11 }}>
                        📄 {b}
                      </Text>
                    ))}
                  </Space>
                ),
              },
            ]}
          />
          <Checkbox checked={vision} disabled={running} onChange={(e) => setVision(e.target.checked)}>
            <Text style={{ fontSize: 12 }}>Also scan captured pages with the vision model</Text>
          </Checkbox>
          <Checkbox checked={addToDataset} disabled={running} onChange={(e) => setAddToDataset(e.target.checked)}>
            <Text style={{ fontSize: 12 }}>Add the captured pages to Dataset Collection when finished</Text>
          </Checkbox>
          <Space>
            <Button
              type="primary"
              icon={<NodeIndexOutlined />}
              loading={running}
              disabled={!canStart}
              onClick={() => void start()}
            >
              Start journey
            </Button>
            <Button icon={<StopOutlined />} disabled={!running} onClick={() => void runner.stop()}>
              Stop
            </Button>
          </Space>
        </Space>
      </Card>

      {readyState.isReady && !readyState.canUseTools && (
        <Alert
          type="warning"
          showIcon
          message={
            readyState.navigatorLabel
              ? `The Journey model (${readyState.navigatorLabel}) has no tool calling, or its provider is not set up. Choose another Journey model in Settings.`
              : 'The selected model has no tool calling, which the journey agent needs. In Settings, choose a tool-capable model, or set a separate Journey model.'
          }
        />
      )}
      {readyState.navigatorLabel && readyState.canUseTools && (
        <Text type="secondary" style={{ fontSize: 11 }}>
          Navigating with {readyState.navigatorLabel}; screenshots are checked with {readyState.label}.
        </Text>
      )}
      {error && <Alert type="error" showIcon closable message="Journey failed to start" description={error} />}

      {viewing ? (
        <>
          <Button size="small" icon={<ArrowLeftOutlined />} onClick={() => setViewing(null)}>
            {record ? 'Back to the current journey' : 'Close saved journey'}
          </Button>
          <JourneyRecordView
            record={viewing.record}
            datasetEntryIds={viewing.summary.datasetEntryIds}
            onAddedToDataset={(ids) => {
              setViewing({ ...viewing, summary: { ...viewing.summary, datasetEntryIds: ids } });
              setHistoryKey((k) => k + 1);
            }}
          />
        </>
      ) : (
        record && (
          <JourneyRecordView
            record={record}
            datasetEntryIds={liveDatasetIds}
            onAddedToDataset={(ids) => {
              setLiveDatasetIds(ids);
              setHistoryKey((k) => k + 1);
            }}
          />
        )
      )}

      {!record && !viewing && (
        <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 0 }}>
          Journey mode lets an agent walk a multi-page flow on this site (purchase funnel,
          sign-up, cancellation, popups, games), captures every milestone page and then checks
          the whole flow: hidden fees, pre-ticked add-ons, repeated popups, resetting timers,
          sign-in walls and cancellation obstacles. Each journey stops before the commit step — it
          never places an order, submits a form or confirms a cancellation.
        </Paragraph>
      )}

      <Collapse
        size="small"
        items={[
          {
            key: 'history',
            label: <Text style={{ fontSize: 12 }}>Saved journeys</Text>,
            children: (
              <JourneyHistory
                refreshKey={historyKey}
                onOpen={(r, summary) => setViewing({ record: r, summary })}
              />
            ),
          },
        ]}
      />
    </Space>
  );
}
