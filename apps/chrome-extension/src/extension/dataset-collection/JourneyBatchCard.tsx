/**
 * Journey mode for Dataset Collection.
 *
 * Two ways to run, like the single-page analysis above it:
 *   - on the current page: the tab the side panel is open on, no new tab;
 *   - over a list of URLs: each site is added to the collection queue
 *     (resumable, paced, one work tab).
 * Every finished journey is saved to the journey store and its captured
 * pages are added to the dataset, with vision labels, DOM-grounded boxes and
 * the multi-page findings in `entry.journey`.
 */

import {
  NodeIndexOutlined,
  PlayCircleOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { JOURNEY_SCRIPTS, type JourneyRecord } from '@darkpatternhunter/agent';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Input,
  Progress,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { JourneyRunner } from '../../agent/JourneyRunner';
import { collectionRunner, enqueue } from '../../utils/collectionQueue';
import { PAKISTANI_ECOMMERCE_SITES } from '../../utils/pakistaniSites';

const { Text, Paragraph } = Typography;

interface BatchRow {
  url: string;
  state: 'waiting' | 'running' | 'done' | 'failed' | 'skipped';
  status?: JourneyRecord['status'];
  steps?: number;
  pages?: number;
  found?: number;
  note?: string;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function parseUrls(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/\s+/)) {
    const t = raw.trim();
    if (!t) continue;
    const withScheme = /^https?:\/\//i.test(t) ? t : `https://${t}`;
    try {
      out.push(new URL(withScheme).href);
    } catch {
      // ignore malformed lines
    }
  }
  return [...new Set(out)];
}

export interface JourneyBatchCardProps {
  readonly disabled: boolean;
  /** Called after each journey added entries (reload the dataset list). */
  readonly onEntriesAdded: () => void;
}

export default function JourneyBatchCard({
  disabled,
  onEntriesAdded,
}: JourneyBatchCardProps) {
  const runner = useMemo(() => new JourneyRunner(), []);
  const [scriptId, setScriptId] = useState(JOURNEY_SCRIPTS[0]!.id);
  const [urlText, setUrlText] = useState('');
  const [vision, setVision] = useState(true);
  const [rows, setRows] = useState<BatchRow[]>([]);
  const [running, setRunning] = useState(false);
  const [runMode, setRunMode] = useState<'current' | 'list' | null>(null);
  const [live, setLive] = useState<JourneyRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [queued, setQueued] = useState<string | null>(null);
  const cancelled = useRef(false);

  const script = JOURNEY_SCRIPTS.find((s) => s.id === scriptId)!;
  const urls = parseUrls(urlText);
  const doneCount = rows.filter(
    (r) => r.state !== 'waiting' && r.state !== 'running',
  ).length;

  const setRow = (i: number, patch: Partial<BatchRow>) =>
    setRows((prev) => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  // The page the side panel is open on, like "Analyze Current Page" above.
  const [currentTab, setCurrentTab] = useState<{
    id: number;
    url: string;
  } | null>(null);
  useEffect(() => {
    const refresh = async () => {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      setCurrentTab(
        tab?.id != null && tab.url ? { id: tab.id, url: tab.url } : null,
      );
    };
    void refresh();
    const onActivated = () => void refresh();
    const onUpdated = (
      _id: number,
      info: chrome.tabs.TabChangeInfo,
      tab: chrome.tabs.Tab,
    ) => {
      if (tab.active && (info.url || info.status === 'complete'))
        void refresh();
    };
    chrome.tabs.onActivated.addListener(onActivated);
    chrome.tabs.onUpdated.addListener(onUpdated);
    return () => {
      chrome.tabs.onActivated.removeListener(onActivated);
      chrome.tabs.onUpdated.removeListener(onUpdated);
    };
  }, []);
  const currentRunnable = !!currentTab && /^https?:\/\//i.test(currentTab.url);

  /** Run one journey on a tab already showing its site; fills row `i`. */
  const runOne = async (i: number, tabId: number, url: string) => {
    setRow(i, { state: 'running' });
    try {
      const record = await runner.start(
        script,
        { tabId, url },
        { vision, addToDataset: true },
      );
      const saved = runner.saved;
      setRow(i, {
        state: 'done',
        status: record.status,
        steps: record.steps.length,
        pages: saved?.datasetEntries ?? 0,
        found:
          (record.analysis?.findings.length ?? 0) +
          (record.vision?.detections.length ?? 0),
        note:
          saved?.error ??
          (record.status === 'error'
            ? record.outcome?.split('\n')[0]
            : undefined),
      });
      if (saved?.datasetEntries) onEntriesAdded();
    } catch (err) {
      setRow(i, {
        state: 'failed',
        note: err instanceof Error ? err.message : String(err),
      });
    }
  };

  /** Shared start / finish bookkeeping for both run modes. */
  const withRun = async (
    mode: 'current' | 'list',
    rowsToRun: BatchRow[],
    body: () => Promise<void>,
  ) => {
    cancelled.current = false;
    setError(null);
    setRunning(true);
    setRunMode(mode);
    setRows(rowsToRun);
    const onUpdate = (e: Event) =>
      setLive({ ...(e as CustomEvent<JourneyRecord>).detail });
    runner.addEventListener('update', onUpdate);
    try {
      await body();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      runner.removeEventListener('update', onUpdate);
      setRunning(false);
      setRunMode(null);
      setLive(null);
    }
  };

  /** Journey on the page that is open now (no new tab). */
  const runCurrent = async () => {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (tab?.id == null || !tab.url || !/^https?:\/\//i.test(tab.url)) {
      setError(
        'Open a website in this window first (browser and extension pages cannot be used).',
      );
      return;
    }
    const { id, url } = tab;
    await withRun('current', [{ url, state: 'waiting' }], () =>
      runOne(0, id, url),
    );
  };

  /** Journeys over the listed URLs go into the collection queue (resumable, paced). */
  const runList = async () => {
    if (!urls.length) return;
    setError(null);
    const { added, duplicates } = await enqueue(urls, 'journey', scriptId);
    setQueued(
      `${added} journey(s) added to the collection queue${duplicates ? `, ${duplicates} already queued` : ''}.`,
    );
    setUrlText('');
    void collectionRunner.start();
  };

  const stop = async () => {
    cancelled.current = true;
    await runner.stop();
  };

  return (
    <Card
      size="small"
      title="Journey mode (multi-page dataset)"
      style={{ marginBottom: 16 }}
    >
      <Space direction="vertical" size={8} style={{ width: '100%' }}>
        <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 0 }}>
          Runs a journey script on the current page, or queues it for each
          listed site (see the collection queue), and adds every captured page
          to the dataset: vision labels, DOM-grounded boxes (pre-ticked boxes,
          popups) and the multi-page findings (drip pricing, sneaked items,
          sign-in walls, timer resets) in each entry. Journeys never order, pay,
          submit or confirm.
        </Paragraph>
        <Select
          value={scriptId}
          onChange={setScriptId}
          disabled={running}
          style={{ width: '100%' }}
          options={JOURNEY_SCRIPTS.map((s) => ({
            value: s.id,
            label: s.title,
          }))}
        />
        <Input.TextArea
          rows={4}
          value={urlText}
          disabled={running}
          onChange={(e) => setUrlText(e.target.value)}
          placeholder={
            'One URL per line, e.g.\nhttps://www.daraz.pk/\nhttps://priceoye.pk/'
          }
        />
        <Space wrap>
          <Button
            size="small"
            disabled={running}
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
          <Checkbox
            checked={vision}
            disabled={running}
            onChange={(e) => setVision(e.target.checked)}
          >
            <Text style={{ fontSize: 12 }}>Vision scan of captured pages</Text>
          </Checkbox>
        </Space>
        {script.requiresSignIn && (
          <Alert
            type="warning"
            showIcon
            style={{ fontSize: 12 }}
            message="This script needs you signed in on every site in the list."
          />
        )}
        <Space wrap>
          <Button
            type="primary"
            icon={<PlayCircleOutlined />}
            disabled={disabled || running || !currentRunnable}
            loading={runMode === 'current'}
            onClick={() => void runCurrent()}
            title={currentTab?.url}
          >
            Run journey on current page
            {currentRunnable ? ` (${hostOf(currentTab!.url)})` : ''}
          </Button>
          <Button
            icon={<NodeIndexOutlined />}
            disabled={disabled || running || !urls.length}
            loading={runMode === 'list'}
            onClick={() => void runList()}
          >
            Queue listed URLs{urls.length ? ` (${urls.length})` : ''}
          </Button>
          <Button
            icon={<StopOutlined />}
            disabled={!running}
            onClick={() => void stop()}
          >
            Stop
          </Button>
        </Space>
        {!currentRunnable && !running && (
          <Text type="secondary" style={{ fontSize: 11 }}>
            Open a shop page in this window to run on the current page, or paste
            URLs above.
          </Text>
        )}
        {queued && (
          <Text type="secondary" style={{ fontSize: 11 }}>
            {queued}
          </Text>
        )}
        {error && <Alert type="error" showIcon message={error} />}
        {rows.length > 0 && (
          <>
            <Progress
              size="small"
              percent={Math.round((doneCount / rows.length) * 100)}
              format={() => `${doneCount}/${rows.length}`}
            />
            {live && running && (
              <Text type="secondary" style={{ fontSize: 11 }}>
                Current: {live.steps.length} steps ·{' '}
                {live.analysing ? 'analysing captures…' : live.status}
                {live.steps.length
                  ? ` · ${live.steps[live.steps.length - 1].url}`
                  : ''}
              </Text>
            )}
            <Table<BatchRow>
              size="small"
              pagination={false}
              rowKey="url"
              dataSource={rows}
              columns={[
                { title: 'Site', dataIndex: 'url', ellipsis: true },
                {
                  title: 'State',
                  render: (_, r) => (
                    <Tag
                      color={
                        r.state === 'done'
                          ? r.status === 'error'
                            ? 'orange'
                            : 'green'
                          : r.state === 'failed'
                            ? 'red'
                            : r.state === 'running'
                              ? 'processing'
                              : 'default'
                      }
                    >
                      {r.state === 'done' ? r.status : r.state}
                    </Tag>
                  ),
                },
                { title: 'Steps', dataIndex: 'steps', width: 60 },
                { title: 'Pages added', dataIndex: 'pages', width: 90 },
                { title: 'Found', dataIndex: 'found', width: 60 },
                { title: 'Note', dataIndex: 'note', ellipsis: true },
              ]}
            />
          </>
        )}
      </Space>
    </Card>
  );
}
