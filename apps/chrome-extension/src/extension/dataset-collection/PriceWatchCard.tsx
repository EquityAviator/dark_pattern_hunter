/**
 * Price watch (Phase 6B, J3): is a "was" price real?
 *
 * Products get a price history from every journey and from this watch, which
 * re-visits watched products in a background tab (now, or once a day). Each
 * product shows the verdict of `judgeReferencePrice`: a "was" price that moves
 * while the price stays put (proven), a raise-then-discount, or a perpetual
 * discount never seen at its "was" price.
 */

import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Popconfirm, Space, Switch, Table, Tag, Tooltip, Typography } from 'antd';
import { DeleteOutlined, DownloadOutlined, EyeOutlined, LineChartOutlined, ReloadOutlined } from '@ant-design/icons';
import { judgeReferencePrice, type PriceVerdict } from '@darkpatternhunter/agent';
import {
  type PriceHistoryEntry,
  checkPrice,
  checkWatchedPrices,
  forgetProduct,
  isDailyWatchOn,
  loadPriceHistory,
  setDailyWatch,
  setWatched,
} from '../../agent/priceHistory';

const { Text, Paragraph } = Typography;

const money = (n?: number) => (n === undefined ? '—' : `Rs. ${n.toLocaleString('en-US')}`);

const VERDICT: Record<PriceVerdict['kind'], { label: string; color: string }> = {
  'was-moves': { label: 'Fake "was" price', color: 'red' },
  'above-recent-low': { label: 'Raise-then-discount', color: 'volcano' },
  'never-sold-at-was': { label: 'Never at "was" price', color: 'orange' },
  consistent: { label: 'Looks genuine', color: 'green' },
  'too-little-data': { label: 'Watching', color: 'default' },
};

function toCsv(entries: PriceHistoryEntry[]): string {
  const rows = [['product', 'url', 'at', 'price', 'was', 'source']];
  for (const e of entries) for (const o of e.observations) rows.push([e.title, e.url, o.at, String(o.price), o.was === undefined ? '' : String(o.was), o.source]);
  return rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n');
}

export default function PriceWatchCard() {
  const [history, setHistory] = useState<Record<string, PriceHistoryEntry>>({});
  const [daily, setDaily] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const reload = async () => setHistory(await loadPriceHistory());
  useEffect(() => {
    void reload();
    void isDailyWatchOn().then(setDaily).catch(() => setDaily(false));
  }, []);

  const rows = useMemo(
    () =>
      Object.values(history)
        .map((e) => ({ ...e, verdict: judgeReferencePrice(e.observations), last: e.observations[e.observations.length - 1] }))
        .sort((a, b) => Number(b.watched) - Number(a.watched) || (b.last?.at ?? '').localeCompare(a.last?.at ?? '')),
    [history],
  );

  const watchCurrent = async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url || !/^https?:/.test(tab.url)) {
      setNote({ type: 'error', text: 'Open a product page in this window first.' });
      return;
    }
    setBusy('add');
    const r = await checkPrice(tab.url);
    setNote(r.ok ? { type: 'success', text: `Watching: ${money(r.price)}${r.was ? `, "was" ${money(r.was)}` : ''}` } : { type: 'error', text: `Could not read a price: ${r.error}` });
    await reload();
    setBusy(null);
  };

  const checkAll = async () => {
    setBusy('all');
    let ok = 0;
    let failed = 0;
    await checkWatchedPrices((_k, r) => (r.ok ? ok++ : failed++));
    setNote({ type: failed ? 'info' : 'success', text: `Checked ${ok + failed} product(s): ${ok} read${failed ? `, ${failed} failed` : ''}.` });
    await reload();
    setBusy(null);
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([toCsv(Object.values(history))], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `dph-price-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  return (
    <Card
      size="small"
      style={{ marginBottom: 16 }}
      title={
        <Space>
          <LineChartOutlined />
          <span>Price watch (is the "was" price real?)</span>
        </Space>
      }
    >
      <Space direction="vertical" size={8} style={{ width: '100%' }}>
        <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 0 }}>
          Every journey records product prices; watched products are re-visited in a background tab. A "was" price that
          changes while the price does not is proven fake; one the product was never seen selling at over a week, or
          above a lower price it had shortly before, is likely fake.
        </Paragraph>
        <Space wrap>
          <Button icon={<EyeOutlined />} loading={busy === 'add'} onClick={() => void watchCurrent()}>
            Watch current page
          </Button>
          <Button icon={<ReloadOutlined />} loading={busy === 'all'} disabled={!rows.some((r) => r.watched)} onClick={() => void checkAll()}>
            Check watched now
          </Button>
          <span>
            <Switch
              size="small"
              checked={daily}
              onChange={async (v) => {
                await setDailyWatch(v);
                setDaily(v);
              }}
            />{' '}
            <Text style={{ fontSize: 12 }}>Check daily</Text>
          </span>
          <Button icon={<DownloadOutlined />} disabled={!rows.length} onClick={download}>
            CSV
          </Button>
        </Space>
        {note && <Alert type={note.type} showIcon closable style={{ fontSize: 12 }} message={note.text} onClose={() => setNote(null)} />}
        <Table
          size="small"
          rowKey="key"
          dataSource={rows}
          pagination={{ pageSize: 8 }}
          locale={{ emptyText: 'No product prices yet. Run a journey, or watch a product page.' }}
          columns={[
            {
              title: 'Product',
              render: (_, r) => (
                <a href={r.url} target="_blank" rel="noreferrer" style={{ fontSize: 12 }}>
                  {(r.title || r.key).slice(0, 50)}
                </a>
              ),
            },
            { title: 'Price', render: (_, r) => <Text style={{ fontSize: 12 }}>{money(r.last?.price)}</Text> },
            { title: '"Was"', render: (_, r) => <Text delete style={{ fontSize: 12 }}>{money(r.last?.was)}</Text> },
            {
              title: 'Verdict',
              render: (_, r) => (
                <Tooltip title={`${r.verdict.title}. ${r.verdict.explanation}`}>
                  <Tag color={VERDICT[r.verdict.kind].color} style={{ cursor: 'help' }}>
                    {r.verdict.kind === 'consistent' && !r.observations.some((o) => o.was !== undefined)
                      ? 'No "was" price'
                      : VERDICT[r.verdict.kind].label}
                  </Tag>
                </Tooltip>
              ),
            },
            { title: 'Visits', render: (_, r) => `${r.verdict.observations} / ${r.verdict.days}d` },
            {
              title: 'Watch',
              render: (_, r) => (
                <Switch
                  size="small"
                  checked={r.watched}
                  onChange={async (v) => {
                    await setWatched(r.key, v);
                    await reload();
                  }}
                />
              ),
            },
            {
              title: '',
              render: (_, r) => (
                <Popconfirm title="Forget this product's price history?" onConfirm={async () => { await forgetProduct(r.key); await reload(); }}>
                  <Button size="small" type="text" icon={<DeleteOutlined />} />
                </Popconfirm>
              ),
            },
          ]}
        />
      </Space>
    </Card>
  );
}
