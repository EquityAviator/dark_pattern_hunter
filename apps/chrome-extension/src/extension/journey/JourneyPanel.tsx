/**
 * Journey mode panel (beta) — multi-page dark-pattern journeys.
 *
 * Starts a journey script on the active tab, streams the step timeline
 * (actions, milestones, captures, blocked commit actions), shows what the
 * journey found (flow findings, price ledger, vision detections on the
 * captures) and exports the journey record as JSON.
 */

import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Checkbox, Collapse, Image, Select, Space, Tag, Timeline, Typography } from 'antd';
import { DownloadOutlined, NodeIndexOutlined, StopOutlined } from '@ant-design/icons';
import { JOURNEY_SCRIPTS, type JourneyRecord } from '@darkpatternhunter/agent';
import type { AIReadyState } from '../../hooks/useGlobalAIConfig';
import { JourneyRunner } from '../../agent/JourneyRunner';
import { JourneyResults } from './JourneyResults';

const { Text, Paragraph } = Typography;

export interface JourneyPanelProps {
  readonly tabId: number | null;
  readonly url: string;
  readonly readyState: AIReadyState;
}

const STATUS_COLOR: Record<JourneyRecord['status'], string> = {
  idle: 'default',
  running: 'processing',
  completed: 'success',
  stopped: 'warning',
  error: 'error',
};

function describeAction(step: JourneyRecord['steps'][number], isLast: boolean): string {
  if (!step.action) return 'Start';
  // A done that was not the last step was refused by the done guard.
  if (step.action.tool === 'done' && !isLast) return 'done (refused: journey not finished, agent told to continue)';
  const input = step.action.input as Record<string, unknown> | undefined;
  const detail = input && Object.keys(input).length ? ` ${JSON.stringify(input)}` : '';
  return `${step.action.tool}${detail}`;
}

function downloadJson(record: JourneyRecord, json: string) {
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${record.id}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function JourneyPanel({ tabId, url, readyState }: JourneyPanelProps) {
  const runner = useMemo(() => new JourneyRunner(), []);
  const [record, setRecord] = useState<JourneyRecord | null>(null);
  const [scriptId, setScriptId] = useState(JOURNEY_SCRIPTS[0]!.id);
  const [error, setError] = useState<string | null>(null);
  const [vision, setVision] = useState(true);

  useEffect(() => {
    const onUpdate = (e: Event) => setRecord({ ...(e as CustomEvent<JourneyRecord>).detail });
    runner.addEventListener('update', onUpdate);
    return () => {
      runner.removeEventListener('update', onUpdate);
      void runner.stop();
    };
  }, [runner]);

  const script = JOURNEY_SCRIPTS.find((s) => s.id === scriptId)!;
  const running = record?.status === 'running' || !!record?.analysing;
  const canStart = readyState.isReady && tabId !== null && !running && /^https?:/.test(url);

  const start = async () => {
    if (tabId === null) return;
    setError(null);
    try {
      await runner.start(script, { tabId, url }, { vision });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const captures = record?.steps.filter((s) => s.screenshots.length > 0) ?? [];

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
            <Button
              icon={<DownloadOutlined />}
              disabled={!record || running}
              onClick={() => record && downloadJson(record, runner.exportJson())}
            >
              Export
            </Button>
          </Space>
        </Space>
      </Card>

      {error && <Alert type="error" showIcon closable message="Journey failed to start" description={error} />}

      {record && <JourneyResults record={record} />}

      {record && (
        <Card
          size="small"
          title={
            <Space>
              <span>Journey</span>
              <Tag color={STATUS_COLOR[record.status]}>{record.status}</Tag>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {record.steps.length} steps · {captures.length} captures
              </Text>
            </Space>
          }
        >
          {record.promptPlan && (
            <Text type="secondary" style={{ fontSize: 11, display: 'block', marginBottom: 6 }}>
              Model context {record.promptPlan.contextTokens.toLocaleString()} tokens ·{' '}
              {record.promptPlan.compact ? 'compact prompt' : 'full prompt'} · page up to{' '}
              {record.promptPlan.pageChars.toLocaleString()} chars · last {record.promptPlan.historySteps} steps
              {record.promptPlan.thinkingTokens > 0 &&
                ` · thinking on (${record.promptPlan.thinkingTokens.toLocaleString()} tokens reserved)`}
              {(record.noThinkSteps ?? 0) > 0 && ` · ${record.noThinkSteps} step(s) re-asked with thinking off`}
            </Text>
          )}
          {record.outcome && (
            <Paragraph
              style={{ fontSize: 12, whiteSpace: 'pre-wrap' }}
              type={record.status === 'error' ? 'danger' : undefined}
            >
              {record.outcome}
            </Paragraph>
          )}
          {record.blockedActions.map((b, i) => (
            <Alert
              key={i}
              type={b.stop ? 'info' : 'warning'}
              showIcon
              style={{ marginBottom: 8, fontSize: 12 }}
              message={b.stop ? `Stop point: ${b.reason}` : `Refused: ${b.reason}`}
            />
          ))}
          <Timeline
            items={record.steps.map((step) => ({
              key: step.index,
              color: step.screenshots.length > 0 ? 'blue' : 'gray',
              children: (
                <Space direction="vertical" size={2} style={{ width: '100%' }}>
                  <Space wrap size={4}>
                    <Text style={{ fontSize: 12 }} strong>
                      {describeAction(step, step.index === record.steps.length - 1)}
                    </Text>
                    {step.milestones.map((m) => (
                      <Tag key={m} color="geekblue" style={{ fontSize: 11 }}>
                        {m}
                      </Tag>
                    ))}
                  </Space>
                  <Text type="secondary" style={{ fontSize: 11 }} ellipsis>
                    {step.url}
                  </Text>
                  {step.reflection?.memory && (
                    <Text style={{ fontSize: 11 }}>{step.reflection.memory}</Text>
                  )}
                  {step.screenshots.length > 0 && (
                    <Image.PreviewGroup>
                      <Space wrap size={4}>
                        {step.screenshots.map((s, i) => (
                          <Image
                            key={i}
                            width={64}
                            src={`data:image/png;base64,${s.data}`}
                            alt={`capture ${i + 1}`}
                          />
                        ))}
                      </Space>
                    </Image.PreviewGroup>
                  )}
                </Space>
              ),
            }))}
          />
        </Card>
      )}

      {!record && (
        <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 0 }}>
          Journey mode lets an agent walk a multi-page flow on this site (purchase funnel,
          sign-up, cancellation, popups, games), captures every milestone page and then checks
          the whole flow: hidden fees, pre-ticked add-ons, repeated popups, resetting timers,
          sign-in walls and cancellation obstacles. Each journey stops before the commit step — it
          never places an order, submits a form or confirms a cancellation.
        </Paragraph>
      )}
    </Space>
  );
}
