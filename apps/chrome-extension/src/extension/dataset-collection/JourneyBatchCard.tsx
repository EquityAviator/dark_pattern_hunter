/**
 * Journey batch for Dataset Collection.
 *
 * Runs one journey script over a list of sites, one after another, in a
 * dedicated work tab (the navigator drives the active tab of this window).
 * Every finished journey is saved to the journey store and its captured
 * pages are added to the dataset, with vision labels, DOM-grounded boxes and
 * the multi-page findings in `entry.journey`.
 */

import { useMemo, useRef, useState } from 'react';
import { Alert, Button, Card, Checkbox, Input, Progress, Select, Space, Table, Tag, Typography } from 'antd';
import { NodeIndexOutlined, StopOutlined } from '@ant-design/icons';
import { JOURNEY_SCRIPTS, type JourneyRecord } from '@darkpatternhunter/agent';
import { JourneyRunner } from '../../agent/JourneyRunner';
import { waitForTabComplete } from '../../agent/journeyPostProcess';
import { PAKISTANI_ECOMMERCE_SITES } from '../../utils/pakistaniSites';

const { Text, Paragraph } = Typography;

const PAGE_LOAD_TIMEOUT_MS = 30_000;
const SETTLE_MS = 2500;

interface BatchRow {
  url: string;
  state: 'waiting' | 'running' | 'done' | 'failed' | 'skipped';
  status?: JourneyRecord['status'];
  steps?: number;
  pages?: number;
  found?: number;
  note?: string;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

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

export default function JourneyBatchCard({ disabled, onEntriesAdded }: JourneyBatchCardProps) {
  const runner = useMemo(() => new JourneyRunner(), []);
  const [scriptId, setScriptId] = useState(JOURNEY_SCRIPTS[0]!.id);
  const [urlText, setUrlText] = useState('');
  const [vision, setVision] = useState(true);
  const [rows, setRows] = useState<BatchRow[]>([]);
  const [running, setRunning] = useState(false);
  const [live, setLive] = useState<JourneyRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cancelled = useRef(false);

  const script = JOURNEY_SCRIPTS.find((s) => s.id === scriptId)!;
  const urls = parseUrls(urlText);
  const doneCount = rows.filter((r) => r.state !== 'waiting' && r.state !== 'running').length;

  const setRow = (i: number, patch: Partial<BatchRow>) =>
    setRows((prev) => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const run = async () => {
    if (!urls.length) return;
    cancelled.current = false;
    setError(null);
    setRunning(true);
    const initial: BatchRow[] = urls.map((url) => ({ url, state: 'waiting' }));
    setRows(initial);
    const onUpdate = (e: Event) => setLive({ ...(e as CustomEvent<JourneyRecord>).detail });
    runner.addEventListener('update', onUpdate);

    let tabId: number | undefined;
    try {
      const tab = await chrome.tabs.create({ url: urls[0], active: true });
      tabId = tab.id;
      if (tabId == null) throw new Error('Could not open a work tab.');

      for (const [i, url] of urls.entries()) {
        if (cancelled.current) {
          setRows((prev) => prev.map((r, j) => (j >= i ? { ...r, state: 'skipped' } : r)));
          break;
        }
        setRow(i, { state: 'running' });
        try {
          if (i > 0) await chrome.tabs.update(tabId, { url, active: true });
          await waitForTabComplete(tabId, PAGE_LOAD_TIMEOUT_MS).catch(() => undefined);
          await sleep(SETTLE_MS);
          const loaded = await chrome.tabs.get(tabId);
          const record = await runner.start(script, { tabId, url: loaded.url || url }, { vision, addToDataset: true });
          const saved = runner.saved;
          setRow(i, {
            state: 'done',
            status: record.status,
            steps: record.steps.length,
            pages: saved?.datasetEntries ?? 0,
            found: (record.analysis?.findings.length ?? 0) + (record.vision?.detections.length ?? 0),
            note: saved?.error ?? (record.status === 'error' ? record.outcome?.split('\n')[0] : undefined),
          });
          if (saved?.datasetEntries) onEntriesAdded();
        } catch (err) {
          setRow(i, { state: 'failed', note: err instanceof Error ? err.message : String(err) });
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      runner.removeEventListener('update', onUpdate);
      setRunning(false);
      setLive(null);
    }
  };

  const stop = async () => {
    cancelled.current = true;
    await runner.stop();
  };

  return (
    <Card size="small" title="Journey batch (multi-page dataset)" style={{ marginBottom: 16 }}>
      <Space direction="vertical" size={8} style={{ width: '100%' }}>
        <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 0 }}>
          Runs a journey script on each site in turn and adds every captured page to the dataset:
          vision labels, DOM-grounded boxes (pre-ticked boxes, popups) and the multi-page findings
          (drip pricing, sneaked items, sign-in walls, timer resets) in each entry. Journeys never
          order, pay, submit or confirm.
        </Paragraph>
        <Select
          value={scriptId}
          onChange={setScriptId}
          disabled={running}
          style={{ width: '100%' }}
          options={JOURNEY_SCRIPTS.map((s) => ({ value: s.id, label: s.title }))}
        />
        <Input.TextArea
          rows={4}
          value={urlText}
          disabled={running}
          onChange={(e) => setUrlText(e.target.value)}
          placeholder={'One URL per line, e.g.\nhttps://www.daraz.pk/\nhttps://priceoye.pk/'}
        />
        <Space wrap>
          <Button
            size="small"
            disabled={running}
            onClick={() => setUrlText(PAKISTANI_ECOMMERCE_SITES.map((s) => `https://www.${s}/`).join('\n'))}
          >
            Fill with Pakistani shops ({PAKISTANI_ECOMMERCE_SITES.length})
          </Button>
          <Checkbox checked={vision} disabled={running} onChange={(e) => setVision(e.target.checked)}>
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
        <Space>
          <Button
            type="primary"
            icon={<NodeIndexOutlined />}
            disabled={disabled || running || !urls.length}
            loading={running}
            onClick={() => void run()}
          >
            Run {urls.length || ''} journey{urls.length === 1 ? '' : 's'}
          </Button>
          <Button icon={<StopOutlined />} disabled={!running} onClick={() => void stop()}>
            Stop batch
          </Button>
        </Space>
        {error && <Alert type="error" showIcon message={error} />}
        {rows.length > 0 && (
          <>
            <Progress size="small" percent={Math.round((doneCount / rows.length) * 100)} format={() => `${doneCount}/${rows.length}`} />
            {live && running && (
              <Text type="secondary" style={{ fontSize: 11 }}>
                Current: {live.steps.length} steps · {live.analysing ? 'analysing captures…' : live.status}
                {live.steps.length ? ` · ${live.steps[live.steps.length - 1].url}` : ''}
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
