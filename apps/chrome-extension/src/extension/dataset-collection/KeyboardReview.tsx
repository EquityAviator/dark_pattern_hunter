import {
  type Decision,
  domainOfUrl,
  pageLanguage,
  reviewOrder,
  reviewProgress,
} from '@darkpatternhunter/dataset';
import { DARK_PATTERN_TAXONOMY } from '@darkpatternhunter/domain';
import {
  Button,
  Card,
  Checkbox,
  Empty,
  Modal,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from 'antd';
/**
 * Keyboard review mode (Phase 7): review many pages quickly.
 *
 *   A accept · R reject · ↑/↓ previous/next label · Shift+A accept all
 *   E edit the box · N/P next/previous page (saves the page)
 *
 * Labels are shown strongest evidence first (proven/instrument → located →
 * claim). Decisions are saved as verified labels: accepted ones are ground
 * truth, rejected ones are kept as negatives. A page is marked reviewed once
 * every label has a decision; Shift+A on a page without labels marks it as
 * reviewed with no dark pattern.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  type DatasetEntry,
  type VerifiedLabel,
  storeDatasetEntry,
} from '../../utils/datasetDB';
import BboxEditor from './BboxEditor';
import { resolveScreenshotForPattern } from './LabelReviewPanel';

const { Text } = Typography;

interface ReviewLabel {
  category: string;
  bbox: [number, number, number, number];
  viewportIndex: number;
  verification?: string;
  bboxSource?: string;
  confidence?: number;
  description?: string;
  evidence?: string;
  location?: string;
  model?: string;
}

interface PageState {
  labels: ReviewLabel[];
  decisions: Decision[];
  /** Order of label indices (strongest evidence first). */
  order: number[];
  /** A page without labels marked as reviewed (no dark pattern). */
  clean: boolean;
  dirty: boolean;
}

function pageStateOf(e: DatasetEntry): PageState {
  let labels: ReviewLabel[];
  let decisions: Decision[];
  if (e.verified_labels?.length) {
    // Keep the model's verification level for ordering where the label still matches one.
    const auto = e.auto_labels ?? [];
    labels = e.verified_labels.map((v) => {
      const a = auto.find(
        (x) =>
          x.category === v.category &&
          (x.viewportIndex ?? 0) === (v.viewportIndex ?? 0),
      );
      return {
        ...v,
        viewportIndex: v.viewportIndex ?? 0,
        verification: a?.verification,
        bboxSource: a?.bboxSource,
        confidence: a?.confidence,
        model: a?.model,
      };
    });
    decisions = e.verified_labels.map((v) =>
      v.verified ? 'accepted' : 'rejected',
    );
  } else {
    labels = (e.auto_labels ?? []).map((a) => ({
      ...a,
      viewportIndex: a.viewportIndex ?? 0,
    }));
    decisions = labels.map(() => null);
  }
  return {
    labels,
    decisions,
    order: reviewOrder(labels),
    clean: e.status === 'verified' && !labels.length,
    dirty: false,
  };
}

const langOf = (e: DatasetEntry) => pageLanguage(e.dom?.slice(0, 200000));

const LEVEL_COLOR: Record<string, string> = {
  proven: 'green',
  instrument: 'green',
  grounded: 'blue',
  located: 'blue',
  claim: 'orange',
};

export interface KeyboardReviewProps {
  readonly entries: DatasetEntry[];
  /** Saved a page (reload the list). */
  readonly onSaved: () => void;
}

export default function KeyboardReview({
  entries,
  onSaved,
}: KeyboardReviewProps) {
  const [open, setOpen] = useState(false);
  const [unreviewedOnly, setUnreviewedOnly] = useState(true);
  const [category, setCategory] = useState<string | undefined>();
  const [site, setSite] = useState<string | undefined>();
  const [lang, setLang] = useState<string | undefined>();
  const [ids, setIds] = useState<string[]>([]);
  const [pageIdx, setPageIdx] = useState(0);
  const [page, setPage] = useState<PageState | null>(null);
  const [sel, setSel] = useState(0);
  const [editing, setEditing] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [imgSize, setImgSize] = useState<{ w: number; h: number } | null>(null);

  const langs = useMemo(
    () => new Map(entries.map((e) => [e.id, langOf(e)])),
    [entries],
  );
  const sites = useMemo(
    () => [...new Set(entries.map((e) => domainOfUrl(e.url)))].sort(),
    [entries],
  );
  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const unreviewedTotal = entries.filter((e) => e.status !== 'verified').length;

  const matching = useCallback(
    () =>
      entries
        .filter((e) => !unreviewedOnly || e.status !== 'verified')
        .filter((e) => !site || domainOfUrl(e.url) === site)
        .filter((e) => !lang || langs.get(e.id) === lang)
        .filter(
          (e) =>
            !category ||
            [...(e.auto_labels ?? []), ...(e.verified_labels ?? [])].some(
              (l) => l.category === category,
            ),
        )
        .sort((a, b) => a.timestamp - b.timestamp)
        .map((e) => e.id),
    [entries, unreviewedOnly, site, lang, category, langs],
  );

  // The page list is fixed when the filters change, so saving a page does not reshuffle it.
  useEffect(() => {
    if (!open) return;
    setIds(matching());
    setPageIdx(0);
  }, [open, unreviewedOnly, site, lang, category]);

  const entry = byId.get(ids[pageIdx] ?? '');
  useEffect(() => {
    setPage(entry ? pageStateOf(entry) : null);
    setSel(0);
  }, [entry?.id]);

  const pageRef = useRef(page);
  pageRef.current = page;
  const selRef = useRef(sel);
  selRef.current = sel;

  const save = useCallback(async () => {
    const p = pageRef.current;
    if (!p?.dirty || !entry) return;
    const verified: VerifiedLabel[] = p.labels.flatMap((l, i) =>
      p.decisions[i]
        ? [
            {
              category: l.category,
              bbox: l.bbox,
              verified: p.decisions[i] === 'accepted',
              reviewTimestamp: Date.now(),
              viewportIndex: l.viewportIndex,
              location: l.location,
              description: l.description,
              evidence: l.evidence,
            },
          ]
        : [],
    );
    const done = p.labels.length
      ? reviewProgress(p.decisions).open === 0
      : p.clean;
    await storeDatasetEntry({
      ...entry,
      verified_labels: verified,
      status: done
        ? 'verified'
        : entry.status === 'verified'
          ? 'auto'
          : entry.status,
    });
    setPage({ ...p, dirty: false });
    if (done) setSavedCount((n) => n + 1);
    onSaved();
  }, [entry, onSaved]);

  const go = useCallback(
    async (delta: number) => {
      await save();
      setPageIdx((i) => Math.max(0, Math.min(ids.length - 1, i + delta)));
    },
    [save, ids.length],
  );

  const decide = useCallback((d: Decision, all = false) => {
    setPage((p) => {
      if (!p) return p;
      if (!p.labels.length) return all ? { ...p, clean: true, dirty: true } : p;
      const decisions = [...p.decisions];
      if (all) decisions.fill(d);
      else decisions[p.order[selRef.current]] = d;
      return { ...p, decisions, dirty: true };
    });
    if (!all)
      setSel((s) => Math.min(s + 1, (pageRef.current?.labels.length ?? 1) - 1));
  }, []);

  useEffect(() => {
    if (!open || editing) return;
    const onKey = (ev: KeyboardEvent) => {
      const t = ev.target as HTMLElement | null;
      if (
        t &&
        (t.tagName === 'INPUT' ||
          t.tagName === 'TEXTAREA' ||
          t.isContentEditable)
      )
        return;
      const k = ev.key.toLowerCase();
      if (k === 'a' && ev.shiftKey) decide('accepted', true);
      else if (k === 'a') decide('accepted');
      else if (k === 'r') decide('rejected');
      else if (ev.key === 'ArrowDown')
        setSel((s) =>
          Math.min(s + 1, (pageRef.current?.labels.length ?? 1) - 1),
        );
      else if (ev.key === 'ArrowUp') setSel((s) => Math.max(0, s - 1));
      else if (k === 'e' && pageRef.current?.labels.length) setEditing(true);
      else if (k === 'n') void go(1);
      else if (k === 'p') void go(-1);
      else return;
      ev.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, editing, decide, go]);

  const close = async () => {
    await save();
    setOpen(false);
  };

  const current = page?.labels.length
    ? page.labels[page.order[sel]]
    : undefined;
  const shot = entry
    ? resolveScreenshotForPattern(entry, current?.viewportIndex ?? 0)
    : undefined;
  const prog = page
    ? reviewProgress(page.decisions)
    : { accepted: 0, rejected: 0, open: 0 };

  return (
    <Card size="small" title="Keyboard review" style={{ marginBottom: 16 }}>
      <Space wrap>
        <Button
          type="primary"
          disabled={!entries.length}
          onClick={() => setOpen(true)}
        >
          Start keyboard review ({unreviewedTotal} unreviewed)
        </Button>
        <Text type="secondary" style={{ fontSize: 12 }}>
          A accept · R reject · ↑/↓ label · Shift+A accept all · E edit box ·
          N/P page
        </Text>
      </Space>

      <Modal
        open={open}
        onCancel={() => void close()}
        footer={null}
        width="95%"
        style={{ top: 12 }}
        title="Keyboard review"
        destroyOnClose
      >
        <Space wrap style={{ marginBottom: 8 }}>
          <Checkbox
            checked={unreviewedOnly}
            onChange={(e) => setUnreviewedOnly(e.target.checked)}
          >
            Unreviewed only
          </Checkbox>
          <Select
            allowClear
            placeholder="Category"
            value={category}
            onChange={setCategory}
            style={{ width: 200 }}
            options={DARK_PATTERN_TAXONOMY.map((c) => ({ value: c, label: c }))}
          />
          <Select
            allowClear
            placeholder="Site"
            value={site}
            onChange={setSite}
            style={{ width: 180 }}
            options={sites.map((s) => ({ value: s, label: s }))}
          />
          <Select
            allowClear
            placeholder="Language"
            value={lang}
            onChange={setLang}
            style={{ width: 140 }}
            options={[
              { value: 'en', label: 'English' },
              { value: 'ur', label: 'Urdu' },
              { value: 'roman', label: 'Roman Urdu' },
              { value: 'mixed', label: 'Mixed' },
              { value: 'unknown', label: 'No text' },
            ]}
          />
          <Text>
            Page <b>{ids.length ? pageIdx + 1 : 0}</b>/{ids.length} · reviewed
            this session <b>{savedCount}</b>
          </Text>
        </Space>

        {!entry || !page ? (
          <Empty description="No pages match these filters." />
        ) : (
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <div style={{ flex: 3, position: 'relative', minWidth: 0 }}>
              {shot ? (
                <>
                  <img
                    src={shot}
                    alt=""
                    style={{
                      width: '100%',
                      display: 'block',
                      border: '1px solid #ddd',
                    }}
                    onLoad={(e) =>
                      setImgSize({
                        w: e.currentTarget.naturalWidth,
                        h: e.currentTarget.naturalHeight,
                      })
                    }
                  />
                  {current && imgSize && (
                    <div
                      style={{
                        position: 'absolute',
                        left: `${(current.bbox[0] / imgSize.w) * 100}%`,
                        top: `${(current.bbox[1] / imgSize.h) * 100}%`,
                        width: `${(current.bbox[2] / imgSize.w) * 100}%`,
                        height: `${(current.bbox[3] / imgSize.h) * 100}%`,
                        border: '3px solid #ff4d4f',
                        background: 'rgba(255,77,79,0.15)',
                        pointerEvents: 'none',
                      }}
                    />
                  )}
                </>
              ) : (
                <Empty description="No screenshot" />
              )}
            </div>
            <div style={{ flex: 2, minWidth: 260 }}>
              <Text strong style={{ wordBreak: 'break-all' }}>
                {entry.url}
              </Text>
              <div style={{ margin: '6px 0' }}>
                <Tag color="green">accepted {prog.accepted}</Tag>
                <Tag color="red">rejected {prog.rejected}</Tag>
                <Tag>open {prog.open}</Tag>
                {page.dirty && <Tag color="gold">unsaved</Tag>}
                {!page.labels.length &&
                  (page.clean ? (
                    <Tag color="green">reviewed: no dark pattern</Tag>
                  ) : (
                    <Tag>no labels — Shift+A marks it clean</Tag>
                  ))}
              </div>
              <div style={{ maxHeight: '65vh', overflow: 'auto' }}>
                {page.order.map((li, pos) => {
                  const l = page.labels[li];
                  const d = page.decisions[li];
                  return (
                    <div
                      key={li}
                      onClick={() => setSel(pos)}
                      style={{
                        padding: 6,
                        marginBottom: 4,
                        cursor: 'pointer',
                        border:
                          pos === sel ? '2px solid #1677ff' : '1px solid #eee',
                        background:
                          d === 'accepted'
                            ? '#f6ffed'
                            : d === 'rejected'
                              ? '#fff1f0'
                              : undefined,
                        borderRadius: 4,
                      }}
                    >
                      <Space size={4} wrap>
                        <b>{l.category}</b>
                        {l.verification && (
                          <Tag color={LEVEL_COLOR[l.verification] ?? 'default'}>
                            {l.verification}
                          </Tag>
                        )}
                        {l.confidence != null && (
                          <Text type="secondary">
                            {Math.round(l.confidence * 100)}%
                          </Text>
                        )}
                        <Text type="secondary">viewport {l.viewportIndex}</Text>
                        {d && (
                          <Tag color={d === 'accepted' ? 'green' : 'red'}>
                            {d}
                          </Tag>
                        )}
                      </Space>
                      {(l.evidence || l.description) && (
                        <div style={{ fontSize: 12, color: '#555' }}>
                          {l.evidence || l.description}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <Space style={{ marginTop: 8 }} wrap>
                <Button onClick={() => void go(-1)} disabled={pageIdx === 0}>
                  ← Previous (P)
                </Button>
                <Button type="primary" onClick={() => void go(1)}>
                  {pageIdx >= ids.length - 1 ? 'Save (N)' : 'Next page (N) →'}
                </Button>
              </Space>
            </div>
          </div>
        )}

        {editing && current && shot && (
          <Modal
            open
            title="Edit box"
            footer={null}
            width="90%"
            style={{ top: 20 }}
            onCancel={() => setEditing(false)}
          >
            <BboxEditor
              screenshot={shot}
              patterns={[
                {
                  type: current.category,
                  bbox: current.bbox,
                  description: current.description || '',
                  severity: 'medium',
                  location: current.location || '',
                  evidence: current.evidence || '',
                  confidence: current.confidence ?? 1,
                  viewportIndex: current.viewportIndex,
                },
              ]}
              onSave={(patterns) => {
                const bbox = patterns[0]?.bbox;
                if (bbox && page) {
                  const li = page.order[sel];
                  const labels = page.labels.map((l, i) =>
                    i === li ? { ...l, bbox } : l,
                  );
                  const decisions = [...page.decisions];
                  decisions[li] = 'accepted';
                  setPage({ ...page, labels, decisions, dirty: true });
                  message.success('Box updated and accepted');
                }
                setEditing(false);
              }}
              onCancel={() => setEditing(false)}
            />
          </Modal>
        )}
      </Modal>
    </Card>
  );
}
