import {
  PauseCircleOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  RedoOutlined,
} from '@ant-design/icons';
import { JOURNEY_SCRIPTS } from '@darkpatternhunter/agent';
import { type QueueItem, queueCounts } from '@darkpatternhunter/dataset';
import {
  Alert,
  Button,
  Card,
  Input,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
/**
 * Collection queue (Phase 7): every page waiting to be collected — single
 * page analysis from a crawl, the batch dialog or auto-discover, and journeys
 * over listed sites — in one resumable queue. Closing the panel or the
 * browser pauses it; Resume carries on where it stopped.
 */
import { useEffect, useState } from 'react';

import {
  type RunnerStatus,
  clearQueue,
  collectionRunner,
  enqueue,
  listQueue,
  retryFailed,
  skipItem,
} from '../../utils/collectionQueue';
import { PAKISTANI_ECOMMERCE_SITES } from '../../utils/pakistaniSites';

const { Text, Paragraph } = Typography;

export function parseUrls(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/\s+/)) {
    const t = raw.trim();
    if (!t) continue;
    try {
      out.push(new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`).href);
    } catch {
      // ignore malformed lines
    }
  }
  return [...new Set(out)];
}

/** Live queue + runner status for any component. */
export function useCollectionQueue(): {
  items: QueueItem[];
  status: RunnerStatus;
} {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [status, setStatus] = useState<RunnerStatus>(collectionRunner.status);
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      setStatus({ ...collectionRunner.status });
      void listQueue().then((i) => alive && setItems(i));
    };
    refresh();
    collectionRunner.addEventListener('change', refresh);
    return () => {
      alive = false;
      collectionRunner.removeEventListener('change', refresh);
    };
  }, []);
  return { items, status };
}

const STATE_COLOR: Record<QueueItem['state'], string> = {
  waiting: 'default',
  running: 'processing',
  done: 'green',
  failed: 'red',
  skipped: 'default',
};

export interface CollectionQueueCardProps {
  readonly disabled: boolean;
  /** A queue item finished and stored entries (reload the dataset list). */
  readonly onEntriesAdded: () => void;
}

export default function CollectionQueueCard({
  disabled,
  onEntriesAdded,
}: CollectionQueueCardProps) {
  const { items, status } = useCollectionQueue();
  const [urlText, setUrlText] = useState('');
  const [mode, setMode] = useState<string>('analyze');
  const [note, setNote] = useState<string | null>(null);
  const counts = queueCounts(items);
  const urls = parseUrls(urlText);

  // Reload the dataset list whenever another item finishes.
  useEffect(() => {
    if (counts.done) onEntriesAdded();
  }, [counts.done]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = async () => {
    const isJourney = mode !== 'analyze';
    const { added, duplicates } = await enqueue(
      urls,
      isJourney ? 'journey' : 'analyze',
      isJourney ? mode : undefined,
    );
    setNote(
      `${added} added${duplicates ? `, ${duplicates} already in the queue` : ''}.`,
    );
    setUrlText('');
  };

  const script =
    mode === 'analyze' ? undefined : JOURNEY_SCRIPTS.find((s) => s.id === mode);
  // Items left "running" by a closed panel or browser are waiting again once the queue resumes.
  const interrupted = status.running ? 0 : counts.running;
  const resumable = counts.waiting + interrupted;

  return (
    <Card size="small" title="Collection queue" style={{ marginBottom: 16 }}>
      <Space direction="vertical" size={8} style={{ width: '100%' }}>
        <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 0 }}>
          Pages from the crawler, the batch dialog, auto-discover and the lists
          below are collected one at a time in one work tab, at most one visit
          per site every 20 s. A failed page is retried once after a minute.
          Closing this panel or the browser only pauses the queue. A page
          collected again replaces its earlier unreviewed entry; a reviewed
          entry is never overwritten.
        </Paragraph>
        <Space.Compact style={{ width: '100%' }}>
          <Select
            value={mode}
            onChange={setMode}
            style={{ width: '100%' }}
            options={[
              { value: 'analyze', label: 'Analyze page (single page)' },
              ...JOURNEY_SCRIPTS.map((s) => ({
                value: s.id,
                label: `Journey: ${s.title}`,
              })),
            ]}
          />
        </Space.Compact>
        <Input.TextArea
          rows={3}
          value={urlText}
          onChange={(e) => setUrlText(e.target.value)}
          placeholder="One URL per line"
        />
        {script?.requiresSignIn && (
          <Alert
            type="warning"
            showIcon
            style={{ fontSize: 12 }}
            message="This journey needs you signed in on each site."
          />
        )}
        <Space wrap>
          <Button
            size="small"
            icon={<PlusOutlined />}
            disabled={!urls.length}
            onClick={() => void add()}
          >
            Add to queue{urls.length ? ` (${urls.length})` : ''}
          </Button>
          <Button
            size="small"
            onClick={() =>
              setUrlText(
                PAKISTANI_ECOMMERCE_SITES.map((s) => `https://www.${s}/`).join(
                  '\n',
                ),
              )
            }
          >
            Fill with Pakistani shops ({PAKISTANI_ECOMMERCE_SITES.length})
          </Button>
        </Space>
        <Space wrap>
          {status.running ? (
            <Button
              icon={<PauseCircleOutlined />}
              onClick={() => void collectionRunner.stop()}
            >
              Pause
            </Button>
          ) : (
            <Button
              type="primary"
              icon={<PlayCircleOutlined />}
              disabled={disabled || !resumable}
              onClick={() => void collectionRunner.start()}
            >
              {counts.done || counts.failed || interrupted ? 'Resume' : 'Start'}{' '}
              ({resumable} waiting)
            </Button>
          )}
          <Button
            size="small"
            icon={<RedoOutlined />}
            disabled={!counts.failed}
            onClick={() => void retryFailed()}
          >
            Retry failed ({counts.failed})
          </Button>
          <Button
            size="small"
            disabled={!counts.done && !counts.skipped}
            onClick={() => void clearQueue('finished')}
          >
            Clear finished
          </Button>
          <Popconfirm
            title="Remove every item that is not running?"
            onConfirm={() => void clearQueue('all')}
          >
            <Button size="small" danger disabled={!items.length}>
              Clear all
            </Button>
          </Popconfirm>
        </Space>
        {note && (
          <Text type="secondary" style={{ fontSize: 11 }}>
            {note}
          </Text>
        )}
        {(status.running || status.message) && (
          <Text type="secondary" style={{ fontSize: 11 }}>
            {status.message}
            {status.current ? ` — ${status.current.url}` : ''}
          </Text>
        )}
        {!status.running &&
          resumable > 0 &&
          (interrupted > 0 || counts.done + counts.failed > 0) && (
            <Text style={{ fontSize: 11 }}>
              {resumable} pages left from an earlier run
              {interrupted ? ` (${interrupted} interrupted)` : ''} — press
              Resume.
            </Text>
          )}
        {items.length > 0 && (
          <>
            <Text style={{ fontSize: 11 }}>
              {counts.done} done · {counts.waiting} waiting · {counts.failed}{' '}
              failed · {counts.skipped} skipped
            </Text>
            <Table<QueueItem>
              size="small"
              rowKey="id"
              dataSource={items}
              pagination={{ pageSize: 10, size: 'small' }}
              columns={[
                { title: 'Page', dataIndex: 'url', ellipsis: true },
                {
                  title: 'Job',
                  width: 90,
                  render: (_, i) =>
                    i.mode === 'analyze'
                      ? 'page'
                      : (JOURNEY_SCRIPTS.find(
                          (s) => s.id === i.scriptId,
                        )?.title.split(' (')[0] ?? i.scriptId),
                  ellipsis: true,
                },
                {
                  title: 'State',
                  width: 90,
                  render: (_, i) => (
                    <Tag color={STATE_COLOR[i.state]} title={i.error}>
                      {i.state}
                      {i.state === 'waiting' && i.attempts ? ' (retry)' : ''}
                    </Tag>
                  ),
                },
                {
                  title: 'Entries',
                  width: 60,
                  render: (_, i) => i.entryIds?.length ?? '',
                },
                { title: 'Note', dataIndex: 'error', ellipsis: true },
                {
                  title: '',
                  width: 50,
                  render: (_, i) =>
                    i.state === 'waiting' ? (
                      <Button
                        size="small"
                        type="link"
                        onClick={() => void skipItem(i.id)}
                      >
                        skip
                      </Button>
                    ) : null,
                },
              ]}
            />
          </>
        )}
      </Space>
    </Card>
  );
}
