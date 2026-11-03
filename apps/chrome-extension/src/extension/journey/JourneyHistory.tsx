/**
 * Saved journeys (IndexedDB journey store): reopen, add to the dataset,
 * export or delete. Summaries load without screenshots; the full record
 * is read only when a journey is opened.
 */

import { useEffect, useState } from 'react';
import { Button, Empty, List, Popconfirm, Space, Tag, Typography, message } from 'antd';
import { DatabaseOutlined, DeleteOutlined, DownloadOutlined, FolderOpenOutlined } from '@ant-design/icons';
import { JOURNEY_SCRIPTS, type JourneyRecord } from '@darkpatternhunter/agent';
import { addJourneyToDataset } from '../../agent/journeyDataset';
import { type JourneySummary, deleteJourney, listJourneys, loadJourney } from '../../agent/journeyStore';
import { STATUS_COLOR, downloadJourneyJson } from './JourneyRecordView';

const { Text } = Typography;

const scriptTitle = (id: string) => JOURNEY_SCRIPTS.find((s) => s.id === id)?.title ?? id;

export interface JourneyHistoryProps {
  /** Bump to reload the list (e.g. after a journey was saved). */
  readonly refreshKey: number;
  readonly onOpen: (record: JourneyRecord, summary: JourneySummary) => void;
  readonly onChanged?: () => void;
}

export function JourneyHistory({ refreshKey, onOpen, onChanged }: JourneyHistoryProps) {
  const [items, setItems] = useState<JourneySummary[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const reload = async () => {
    try {
      setItems(await listJourneys());
    } catch (err) {
      message.error(`Could not read saved journeys: ${err instanceof Error ? err.message : String(err)}`);
      setItems([]);
    }
  };

  useEffect(() => {
    void reload();
  }, [refreshKey]);

  const withRecord = async (id: string, fn: (r: JourneyRecord) => Promise<void> | void) => {
    setBusy(id);
    try {
      const record = await loadJourney(id);
      if (!record) {
        message.warning('This journey is no longer stored.');
        return;
      }
      await fn(record);
    } finally {
      setBusy(null);
    }
  };

  if (!items) return null;
  if (!items.length) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No saved journeys yet." />;
  }

  return (
    <List
      size="small"
      dataSource={items}
      renderItem={(j) => (
        <List.Item
          key={j.id}
          actions={[
            <Button
              key="open"
              size="small"
              type="link"
              icon={<FolderOpenOutlined />}
              loading={busy === j.id}
              onClick={() => void withRecord(j.id, (r) => onOpen(r, j))}
            />,
            <Button
              key="dataset"
              size="small"
              type="link"
              title={j.datasetEntryIds.length ? 'Update in dataset' : 'Add to dataset'}
              icon={<DatabaseOutlined />}
              disabled={!j.captures}
              onClick={() =>
                void withRecord(j.id, async (r) => {
                  const ids = await addJourneyToDataset(r);
                  message.success(`Added ${ids.length} page(s) to Dataset Collection`);
                  await reload();
                  onChanged?.();
                })
              }
            />,
            <Button
              key="json"
              size="small"
              type="link"
              icon={<DownloadOutlined />}
              onClick={() => void withRecord(j.id, (r) => downloadJourneyJson(r))}
            />,
            <Popconfirm
              key="delete"
              title="Delete this saved journey?"
              description="Dataset entries made from it stay in Dataset Collection."
              onConfirm={async () => {
                await deleteJourney(j.id);
                await reload();
                onChanged?.();
              }}
            >
              <Button size="small" type="link" danger icon={<DeleteOutlined />} />
            </Popconfirm>,
          ]}
        >
          <Space direction="vertical" size={0} style={{ minWidth: 0 }}>
            <Space size={4} wrap>
              <Text strong style={{ fontSize: 12 }}>
                {scriptTitle(j.scriptId)}
              </Text>
              <Tag color={STATUS_COLOR[j.status]} style={{ fontSize: 10 }}>
                {j.status}
              </Tag>
              {j.datasetEntryIds.length > 0 && (
                <Tag color="purple" style={{ fontSize: 10 }}>
                  in dataset
                </Tag>
              )}
            </Space>
            <Text type="secondary" style={{ fontSize: 11 }}>
              {j.host} · {new Date(j.timestamp).toLocaleString()} · {j.steps} steps · {j.captures} captures ·{' '}
              {j.findings + j.visionDetections} found
            </Text>
            {j.categories.length > 0 && (
              <Space size={2} wrap>
                {j.categories.slice(0, 5).map((c) => (
                  <Tag key={c} style={{ fontSize: 10 }}>
                    {c}
                  </Tag>
                ))}
              </Space>
            )}
          </Space>
        </List.Item>
      )}
    />
  );
}
