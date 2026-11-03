/**
 * One journey record: results (flow findings, price ledger, vision
 * detections), record actions and the step timeline. Used for the live run,
 * for journeys reopened from history, and by the Dataset Collection batch.
 */

import { useState } from 'react';
import { Alert, Button, Card, Image, Space, Tag, Timeline, Typography, message } from 'antd';
import { DatabaseOutlined, DownloadOutlined } from '@ant-design/icons';
import type { JourneyRecord } from '@darkpatternhunter/agent';
import { addJourneyToDataset } from '../../agent/journeyDataset';
import { JourneyResults } from './JourneyResults';

const { Text, Paragraph } = Typography;

export const STATUS_COLOR: Record<JourneyRecord['status'], string> = {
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

export function downloadJourneyJson(record: JourneyRecord) {
  const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${record.id}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface JourneyRecordViewProps {
  readonly record: JourneyRecord;
  /** Dataset entries already created from this journey. */
  readonly datasetEntryIds?: readonly string[];
  readonly onAddedToDataset?: (ids: string[]) => void;
}

export function JourneyRecordView({ record, datasetEntryIds = [], onAddedToDataset }: JourneyRecordViewProps) {
  const [adding, setAdding] = useState(false);
  const busy = record.status === 'running' || !!record.analysing;
  const captures = record.steps.filter((s) => s.screenshots.length > 0);
  const inDataset = datasetEntryIds.length > 0;

  const addToDataset = async () => {
    setAdding(true);
    try {
      const ids = await addJourneyToDataset(record);
      message.success(`Added ${ids.length} page(s) to Dataset Collection`);
      onAddedToDataset?.(ids);
    } catch (err) {
      message.error(`Could not add to the dataset: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setAdding(false);
    }
  };

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <JourneyResults record={record} />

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
        extra={
          <Space size={4}>
            <Button
              size="small"
              icon={<DatabaseOutlined />}
              disabled={busy || !captures.length}
              loading={adding}
              onClick={() => void addToDataset()}
            >
              {inDataset ? 'Update in dataset' : 'Add to dataset'}
            </Button>
            <Button size="small" icon={<DownloadOutlined />} disabled={busy} onClick={() => downloadJourneyJson(record)}>
              JSON
            </Button>
          </Space>
        }
      >
        <Text type="secondary" style={{ fontSize: 11, display: 'block', marginBottom: 6 }}>
          {new Date(record.startedAt).toLocaleString()} · {record.startUrl}
          {inDataset && ` · in dataset (${datasetEntryIds.length} pages)`}
        </Text>
        {record.promptPlan && (
          <Text type="secondary" style={{ fontSize: 11, display: 'block', marginBottom: 6 }}>
            {record.modelName ? `${record.modelName} · ` : ''}context {record.promptPlan.contextTokens.toLocaleString()}{' '}
            tokens · {record.promptPlan.compact ? 'compact prompt' : 'full prompt'} · page up to{' '}
            {record.promptPlan.pageChars.toLocaleString()} chars · last {record.promptPlan.historySteps} steps
            {record.promptPlan.thinkingTokens > 0 &&
              ` · thinking on (${record.promptPlan.thinkingTokens.toLocaleString()} tokens reserved)`}
            {(record.noThinkSteps ?? 0) > 0 && ` · ${record.noThinkSteps} step(s) re-asked with thinking off`}
          </Text>
        )}
        {record.outcome && (
          <Paragraph style={{ fontSize: 12, whiteSpace: 'pre-wrap' }} type={record.status === 'error' ? 'danger' : undefined}>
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
                {step.reflection?.memory && <Text style={{ fontSize: 11 }}>{step.reflection.memory}</Text>}
                {step.screenshots.length > 0 && (
                  <Image.PreviewGroup>
                    <Space wrap size={4}>
                      {step.screenshots.map((s, i) => (
                        <Image key={i} width={64} src={`data:image/png;base64,${s.data}`} alt={`capture ${i + 1}`} />
                      ))}
                    </Space>
                  </Image.PreviewGroup>
                )}
              </Space>
            ),
          }))}
        />
      </Card>
    </Space>
  );
}
