/**
 * Manual review (prototype `Review.tsx`) on the real dataset: one entry at a
 * time, with the existing label-review panel (accept / reject each auto label),
 * the existing keyboard review, the entry's stored findings and a history
 * built from its stored fields.
 */
import {
  AuditOutlined,
  CheckCircleOutlined,
  CopyOutlined,
  DeleteOutlined,
  ExportOutlined,
  FileSearchOutlined,
  HistoryOutlined,
  LeftOutlined,
  RightOutlined,
  SelectOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { Modal, Select, message } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import type { DatasetEntry } from '../../../utils/datasetDB';
import { EmptyState, PageHeader, TabStrip } from '../../shell/ui';
import KeyboardReview from '../KeyboardReview';
import LabelReviewPanel, {
  resolveScreenshotForPattern,
} from '../LabelReviewPanel';
import {
  type DatasetViewModel,
  relativeTime,
  reviewStatus,
  severityTone,
} from './types';

type ReviewTab = 'labels' | 'keyboard' | 'details' | 'history';
type QueueFilter = 'pending' | 'all';

export function Review({ vm }: { readonly vm: DatasetViewModel }) {
  const { entries, patternsOf } = vm;
  const [tab, setTab] = useState<ReviewTab>('labels');
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('pending');
  const [panelKey, setPanelKey] = useState(0);

  const counts = useMemo(() => {
    const c = { pending: 0, verified: 0, clean: 0 };
    for (const e of entries) c[reviewStatus(e)]++;
    return c;
  }, [entries]);

  // Queue: entries still to review first (newest first), or everything.
  const queue = useMemo(
    () =>
      queueFilter === 'pending'
        ? entries.filter((e) => reviewStatus(e) === 'pending')
        : entries,
    [entries, queueFilter],
  );

  const [selectedId, setSelectedId] = useState<string | null>(vm.reviewEntryId);
  // An entry opened from elsewhere (overview, coverage) wins, even if it is reviewed already.
  useEffect(() => {
    if (!vm.reviewEntryId) return;
    setSelectedId(vm.reviewEntryId);
    if (!queue.some((e) => e.id === vm.reviewEntryId)) setQueueFilter('all');
  }, [vm.reviewEntryId]); // eslint-disable-line react-hooks/exhaustive-deps

  const entry: DatasetEntry | undefined =
    entries.find((e) => e.id === selectedId) ??
    (queue.length ? queue[0] : undefined);
  const index = entry ? queue.findIndex((e) => e.id === entry.id) : -1;

  const select = (e: DatasetEntry | undefined) => {
    if (!e) return;
    setSelectedId(e.id);
    setPanelKey((k) => k + 1);
  };

  const header = (
    <PageHeader
      title="Review"
      action={
        <div className="review-counts">
          <span className="count-pill blue">To review {counts.pending}</span>
          <span className="count-pill green">Verified {counts.verified}</span>
          <span className="count-pill">No patterns {counts.clean}</span>
        </div>
      }
    />
  );

  if (!entries.length) {
    return (
      <>
        {header}
        <section className="panel">
          <EmptyState icon={<AuditOutlined />} title="Nothing to review yet">
            Collected pages appear here with their auto labels. Start from
            Collect or “Analyze current page”.
          </EmptyState>
        </section>
      </>
    );
  }

  const patterns = entry ? patternsOf(entry) : [];
  const shot = entry ? resolveScreenshotForPattern(entry, 0) : undefined;
  const status = entry ? reviewStatus(entry) : 'clean';

  const copyUrl = () => {
    if (!entry) return;
    void navigator.clipboard?.writeText(entry.url).then(
      () => message.success('URL copied'),
      () => message.error('Could not copy the URL'),
    );
  };

  const confirmDelete = () => {
    if (!entry) return;
    Modal.confirm({
      title: 'Delete this entry?',
      content: `${entry.metadata?.pageTitle || entry.url} and its labels will be removed from the dataset. This cannot be undone.`,
      okText: 'Delete',
      okButtonProps: { danger: true },
      onOk: async () => {
        const next = queue[index + 1] ?? queue[index - 1];
        await vm.deleteEntry(entry.id);
        setSelectedId(next && next.id !== entry.id ? next.id : null);
      },
    });
  };

  return (
    <>
      {header}
      <section className="review-shell">
        <div className="review-toolbar">
          <div style={{ minWidth: 0 }}>
            <h2>
              {entry
                ? entry.metadata?.pageTitle || 'Untitled page'
                : 'All caught up'}
            </h2>
            {entry && <span className="review-url">{entry.url}</span>}
          </div>
          {entry && (
            <div className="review-actions">
              <button
                type="button"
                className="icon-button"
                onClick={copyUrl}
                aria-label="Copy URL"
                title="Copy URL"
              >
                <CopyOutlined />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="Open page"
                title="Open the page in a new tab"
                onClick={() => void chrome.tabs.create({ url: entry.url })}
              >
                <ExportOutlined />
              </button>
              <button
                type="button"
                className="button button-danger button-small"
                onClick={confirmDelete}
              >
                <DeleteOutlined /> Delete
              </button>
            </div>
          )}
        </div>

        <div
          className="review-picker"
          style={{ padding: '0 24px 16px', marginTop: 0 }}
        >
          <Select<QueueFilter>
            value={queueFilter}
            onChange={setQueueFilter}
            style={{ minWidth: 0, flex: 'none', width: 130 }}
            options={[
              { value: 'pending', label: `To review (${counts.pending})` },
              { value: 'all', label: `All (${entries.length})` },
            ]}
          />
          <Select<string>
            showSearch
            value={entry?.id}
            placeholder={queue.length ? 'Choose a page' : 'No pages to review'}
            disabled={!queue.length}
            optionFilterProp="label"
            onChange={(id) => select(entries.find((e) => e.id === id))}
            options={queue.map((e) => ({
              value: e.id,
              label: `${e.metadata?.pageTitle || e.url} · ${relativeTime(e.timestamp)}`,
            }))}
          />
          <button
            type="button"
            className="icon-button"
            aria-label="Previous page"
            disabled={index <= 0}
            onClick={() => select(queue[index - 1])}
          >
            <LeftOutlined />
          </button>
          <span className="muted" style={{ fontSize: 11 }}>
            {index >= 0
              ? `${index + 1} / ${queue.length}`
              : `— / ${queue.length}`}
          </span>
          <button
            type="button"
            className="icon-button"
            aria-label="Next page"
            disabled={index < 0 || index >= queue.length - 1}
            onClick={() => select(queue[index + 1])}
          >
            <RightOutlined />
          </button>
        </div>

        <TabStrip<ReviewTab>
          value={tab}
          onChange={setTab}
          tabs={[
            {
              key: 'labels',
              label: 'Label review',
              icon: <CheckCircleOutlined />,
            },
            {
              key: 'keyboard',
              label: 'Keyboard review',
              icon: <ThunderboltOutlined />,
            },
            { key: 'details', label: 'Findings', icon: <FileSearchOutlined /> },
            { key: 'history', label: 'History', icon: <HistoryOutlined /> },
          ]}
        />

        <div className="review-body">
          {tab === 'keyboard' ? (
            <div className="embedded-tool">
              <KeyboardReview entries={entries} onSaved={vm.reloadEntries} />
            </div>
          ) : !entry ? (
            <EmptyState icon={<CheckCircleOutlined />} title="All caught up">
              Every page with auto labels has been reviewed. Switch the queue to
              “All” to look at reviewed pages.
            </EmptyState>
          ) : tab === 'labels' ? (
            <LabelReviewPanel
              key={`${entry.id}-${panelKey}`}
              entry={entry}
              onSave={(labels) => void vm.saveVerifiedLabels(entry, labels)}
              onCancel={() => {
                setPanelKey((k) => k + 1);
                message.info('Changes discarded');
              }}
            />
          ) : tab === 'details' ? (
            <div className="review-grid" style={{ padding: 0 }}>
              <div className="detail-list">
                <div className="label-title-row" style={{ flexWrap: 'wrap' }}>
                  <span
                    className={`tag tag-${status === 'verified' ? 'green' : status === 'pending' ? 'blue' : 'amber'}`}
                  >
                    {status === 'verified'
                      ? 'Verified'
                      : status === 'pending'
                        ? 'To review'
                        : 'No patterns'}
                  </span>
                  <span className="muted" style={{ fontSize: 11 }}>
                    {entry.auto_labels?.length ?? 0} auto ·{' '}
                    {entry.verified_labels?.filter((v) => v.verified).length ??
                      0}{' '}
                    verified
                  </span>
                </div>
                {patterns.length === 0 ? (
                  <EmptyState title="No dark patterns detected">
                    This page was analyzed and nothing was flagged.
                  </EmptyState>
                ) : (
                  patterns.map((p, i) => (
                    <div className="detail-card" key={`${p.type}-${i}`}>
                      <div className="detail-card-head">
                        <span className={`tag tag-${severityTone(p.severity)}`}>
                          {(p.severity ?? 'unknown').toUpperCase()}
                        </span>
                        <strong>{p.type}</strong>
                        {typeof p.confidence === 'number' && (
                          <span
                            className="muted"
                            style={{ marginLeft: 'auto', fontSize: 11 }}
                          >
                            {Math.round(p.confidence * 100)}% confidence
                          </span>
                        )}
                      </div>
                      <dl>
                        <dt>Location</dt>
                        <dd>{p.location || '—'}</dd>
                        <dt>Description</dt>
                        <dd>{p.description || '—'}</dd>
                        <dt>Evidence</dt>
                        <dd>
                          <div className="evidence-text">
                            {p.evidence || '—'}
                          </div>
                        </dd>
                        {p.bbox && p.bbox.length === 4 && (
                          <>
                            <dt>Box</dt>
                            <dd className="mono-line">[{p.bbox.join(', ')}]</dd>
                          </>
                        )}
                      </dl>
                    </div>
                  ))
                )}
                {entry.journey && (
                  <div className="detail-card">
                    <div className="detail-card-head">
                      <span className="tag tag-blue">Journey</span>
                      <strong>
                        {entry.journey.scriptId} · step{' '}
                        {entry.journey.stepIndex + 1}/{entry.journey.stepCount}
                      </strong>
                    </div>
                    <dl>
                      <dt>Milestones</dt>
                      <dd>{entry.journey.milestones.join(', ') || '—'}</dd>
                      {entry.journey.flowFindings.length > 0 && (
                        <>
                          <dt>Flow findings</dt>
                          <dd>
                            {entry.journey.flowFindings.map((f) => (
                              <div key={f.id}>
                                <span
                                  className={`tag tag-${f.strength === 'proven' ? 'rose' : 'amber'}`}
                                >
                                  {f.category}
                                </span>{' '}
                                {f.title}
                              </div>
                            ))}
                          </dd>
                        </>
                      )}
                    </dl>
                  </div>
                )}
              </div>
              <div className="evidence-card">
                <div className="evidence-header">
                  <span>
                    <FileSearchOutlined /> Evidence preview
                  </span>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => setTab('labels')}
                    title="Each label in Label review has an Edit Box button"
                  >
                    <SelectOutlined /> Edit boxes
                  </button>
                </div>
                <div className="evidence-shot">
                  {shot ? (
                    <img src={shot} alt={`Screenshot of ${entry.url}`} />
                  ) : (
                    <span className="muted">No screenshot stored</span>
                  )}
                </div>
                <div className="evidence-caption">
                  <FileSearchOutlined />
                  <span>
                    First captured section ·{' '}
                    {entry.viewport_screenshots?.length ??
                      (entry.screenshot ? 1 : 0)}{' '}
                    section(s) stored
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <History entry={entry} />
          )}
        </div>
      </section>
    </>
  );
}

function History({ entry }: { readonly entry: DatasetEntry }) {
  const events: { at: number; action: string; actor: string }[] = [];
  for (const h of entry.collection?.history ?? []) {
    events.push({
      at: h.timestamp,
      action: `Earlier visit: ${h.autoLabels} auto labels (${h.outcome === 'replaced' ? 'replaced by a new collection' : 'kept, already reviewed'})`,
      actor: h.model ?? 'Collector',
    });
  }
  const models = [
    ...new Set((entry.auto_labels ?? []).map((l) => l.model).filter(Boolean)),
  ];
  events.push({
    at: entry.timestamp,
    action: `Page collected: ${entry.auto_labels?.length ?? 0} auto labels across ${entry.viewport_screenshots?.length ?? 1} section(s)`,
    actor: models.length ? models.join(', ') : 'Collector',
  });
  const reviewed = (entry.verified_labels ?? [])
    .map((v) => v.reviewTimestamp)
    .filter((t): t is number => typeof t === 'number');
  if (reviewed.length) {
    const accepted = entry.verified_labels!.filter((v) => v.verified).length;
    const rejected = entry.verified_labels!.length - accepted;
    events.push({
      at: Math.max(...reviewed),
      action: `Reviewed: ${accepted} accepted, ${rejected} rejected`,
      actor:
        entry.verified_labels!.find((v) => v.reviewer)?.reviewer ??
        'Manual review',
    });
  } else if (entry.status === 'verified') {
    events.push({
      at: entry.timestamp,
      action: 'Marked verified',
      actor: 'Manual review',
    });
  }
  events.sort((a, b) => a.at - b.at);
  return (
    <div className="history-list">
      {events.map((e, i) => (
        <div className="history-row" key={`${e.at}-${i}`}>
          <div className="history-dot" />
          <div className="history-content">
            <strong>{e.action}</strong>
            <span>
              {new Date(e.at).toLocaleString()} · {e.actor}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
