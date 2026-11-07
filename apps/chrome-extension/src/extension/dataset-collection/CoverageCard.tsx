import { JOURNEY_SCRIPTS } from '@darkpatternhunter/agent';
import {
  type DuplicateGroup,
  coverage,
  domainOfUrl,
} from '@darkpatternhunter/dataset';
import {
  Button,
  Card,
  Collapse,
  InputNumber,
  Modal,
  Progress,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
/**
 * Dataset coverage (Phase 7): what has been collected and what to collect
 * next — pages per site and page type, labels per category against a target,
 * language mix, reviewed share — plus the one-time duplicate clean-up.
 */
import { useMemo, useState } from 'react';

import { collectionRunner, enqueue } from '../../utils/collectionQueue';
import type { DatasetEntry } from '../../utils/datasetDB';
import { findDuplicates, removeDuplicates } from '../../utils/datasetDedupe';
import { PAKISTANI_ECOMMERCE_SITES } from '../../utils/pakistaniSites';

const { Text } = Typography;

export const isReviewedEntry = (e: DatasetEntry) =>
  e.status === 'verified' || (e.verified_labels?.length ?? 0) > 0;

/** Categories of the labels that count for coverage: accepted human labels when reviewed, else model labels. */
export function countedCategories(e: DatasetEntry): string[] {
  if (isReviewedEntry(e))
    return (e.verified_labels ?? [])
      .filter((v) => v.verified)
      .map((v) => v.category);
  return (e.auto_labels ?? []).map((l) => l.category);
}

const LANG_NAME: Record<string, string> = {
  en: 'English',
  ur: 'Urdu',
  roman: 'Roman Urdu',
  mixed: 'Mixed',
  unknown: 'No text',
};

export interface CoverageCardProps {
  readonly entries: DatasetEntry[];
  /** Open an entry for review. */
  readonly onOpenEntry: (entry: DatasetEntry) => void;
  /** Entries were removed (reload). */
  readonly onChanged: () => void;
}

export default function CoverageCard({
  entries,
  onOpenEntry,
  onChanged,
}: CoverageCardProps) {
  const [target, setTarget] = useState(30);
  const [dupeBusy, setDupeBusy] = useState<string | null>(null);

  const c = useMemo(
    () =>
      coverage(
        entries.map((e) => ({
          id: e.id,
          url: e.url,
          reviewed: isReviewedEntry(e),
          labelCategories: countedCategories(e),
          milestones: e.journey?.milestones,
          text: e.dom?.slice(0, 60000),
        })),
        {
          target,
          scripts: JOURNEY_SCRIPTS.map((s) => ({
            id: s.id,
            title: s.title,
            targets: s.targets as readonly string[],
          })),
        },
      ),
    [entries, target],
  );
  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const reached = c.categories.filter((x) => x.labels >= x.target).length;

  const queueScript = async (scriptId: string) => {
    const { added, duplicates } = await enqueue(
      PAKISTANI_ECOMMERCE_SITES.map((s) => `https://www.${s}/`),
      'journey',
      scriptId,
    );
    message.success(
      `${added} journeys queued${duplicates ? ` (${duplicates} already queued)` : ''}.`,
    );
    void collectionRunner.start();
  };

  const cleanUp = async () => {
    setDupeBusy('Checking screenshots…');
    let groups: DuplicateGroup[] = [];
    try {
      groups = (
        await findDuplicates((d, n) =>
          setDupeBusy(`Checking screenshots… ${d}/${n}`),
        )
      ).groups;
    } finally {
      setDupeBusy(null);
    }
    const remove = groups.reduce((n, g) => n + g.remove.length, 0);
    if (!remove) {
      message.success('No duplicates found.');
      return;
    }
    const name = (id: string) => byId.get(id)?.url ?? id;
    Modal.confirm({
      title: `Remove ${remove} duplicate ${remove === 1 ? 'entry' : 'entries'}?`,
      width: 640,
      okText: 'Remove duplicates',
      okButtonProps: { danger: true },
      content: (
        <div style={{ maxHeight: 320, overflow: 'auto', fontSize: 12 }}>
          <p>
            For each group the reviewed entry (or else the newest) is kept. This
            cannot be undone.
          </p>
          {groups.map((g) => (
            <div key={g.keep} style={{ marginBottom: 6 }}>
              <Tag>
                {g.reason === 'same-page' ? 'same page' : 'same screenshot'}
              </Tag>{' '}
              keep {name(g.keep)}
              <br />
              <Text type="secondary">
                remove {g.remove.map(name).join(', ')}
              </Text>
            </div>
          ))}
        </div>
      ),
      onOk: async () => {
        const n = await removeDuplicates(groups);
        message.success(`${n} duplicates removed.`);
        onChanged();
      },
    });
  };

  return (
    <Card size="small" title="Dataset coverage" style={{ marginBottom: 16 }}>
      <Space direction="vertical" size={8} style={{ width: '100%' }}>
        <Space wrap size={16}>
          <Text>
            <b>{c.entries}</b> pages · <b>{c.sites.length}</b> sites
          </Text>
          <Text>
            reviewed <b>{c.reviewed}</b> (
            {c.entries ? Math.round((c.reviewed / c.entries) * 100) : 0}%)
          </Text>
          <Text>
            categories at target <b>{reached}</b>/{c.categories.length}
          </Text>
          <Space size={4}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              target per category
            </Text>
            <InputNumber
              size="small"
              min={1}
              max={1000}
              value={target}
              onChange={(v) => setTarget(v ?? 30)}
              style={{ width: 70 }}
            />
          </Space>
        </Space>
        <Space wrap size={4}>
          {Object.entries(c.languages)
            .filter(([, n]) => n)
            .map(([l, n]) => (
              <Tag key={l}>
                {LANG_NAME[l] ?? l}: {n}
              </Tag>
            ))}
          {Object.entries(c.pageTypes)
            .filter(([, n]) => n)
            .map(([t, n]) => (
              <Tag key={t} color="blue">
                {t}: {n}
              </Tag>
            ))}
        </Space>

        <Collapse
          size="small"
          items={[
            {
              key: 'next',
              label: `What to collect next (${c.suggestions.length} categories below target)`,
              children: (
                <Table
                  size="small"
                  rowKey="category"
                  pagination={false}
                  dataSource={c.suggestions}
                  columns={[
                    { title: 'Category', dataIndex: 'category' },
                    { title: 'Missing', dataIndex: 'missing', width: 70 },
                    {
                      title: 'Look on',
                      render: (_, s) => s.pageTypes.join(', '),
                    },
                    {
                      title: 'Collect with',
                      render: (_, s) => (
                        <Space size={4} wrap>
                          {s.scripts.map((sc) => (
                            <Button
                              key={sc.id}
                              size="small"
                              onClick={() => void queueScript(sc.id)}
                              title={`Queue ${sc.title} on the Pakistani shop list`}
                            >
                              {sc.title.split(' (')[0]}
                            </Button>
                          ))}
                          {!s.scripts.length && (
                            <Text type="secondary">single-page analysis</Text>
                          )}
                        </Space>
                      ),
                    },
                  ]}
                />
              ),
            },
            {
              key: 'cats',
              label: 'Labels per category',
              children: (
                <Table
                  size="small"
                  rowKey="category"
                  pagination={false}
                  dataSource={c.categories}
                  columns={[
                    { title: 'Category', dataIndex: 'category' },
                    {
                      title: 'Labels',
                      width: 160,
                      render: (_, x) => (
                        <Progress
                          size="small"
                          percent={Math.min(
                            100,
                            Math.round((x.labels / x.target) * 100),
                          )}
                          format={() => `${x.labels}/${x.target}`}
                        />
                      ),
                    },
                    {
                      title: 'Reviewed',
                      dataIndex: 'reviewedLabels',
                      width: 80,
                    },
                    { title: 'Pages', dataIndex: 'pages', width: 60 },
                    {
                      title: 'Examples',
                      render: (_, x) => (
                        <Space size={2} wrap>
                          {x.examples.map((id) => {
                            const e = byId.get(id);
                            return e ? (
                              <Button
                                key={id}
                                size="small"
                                type="link"
                                onClick={() => onOpenEntry(e)}
                                title={e.url}
                              >
                                {domainOfUrl(e.url)}
                              </Button>
                            ) : null;
                          })}
                        </Space>
                      ),
                    },
                  ]}
                />
              ),
            },
            {
              key: 'sites',
              label: `Sites (${c.sites.length})`,
              children: (
                <Table
                  size="small"
                  rowKey="domain"
                  pagination={{ pageSize: 10, size: 'small' }}
                  dataSource={c.sites}
                  columns={[
                    { title: 'Site', dataIndex: 'domain' },
                    { title: 'Pages', dataIndex: 'pages', width: 60 },
                    { title: 'Reviewed', dataIndex: 'reviewed', width: 80 },
                    { title: 'Labels', dataIndex: 'labels', width: 60 },
                  ]}
                />
              ),
            },
          ]}
        />
        <Space wrap>
          <Button
            size="small"
            loading={!!dupeBusy}
            disabled={!entries.length}
            onClick={() => void cleanUp()}
          >
            Find duplicates
          </Button>
          {dupeBusy && (
            <Text type="secondary" style={{ fontSize: 11 }}>
              {dupeBusy}
            </Text>
          )}
        </Space>
      </Space>
    </Card>
  );
}
