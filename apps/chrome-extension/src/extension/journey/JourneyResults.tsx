/**
 * Journey results — what the journey found.
 *
 * Three sources, strongest first:
 *   1. Flow findings from the deterministic instruments (price ledger, cart
 *      diff, consent defaults, popup registry, timer probe, gate detector,
 *      step counter). Each quotes the page text it was built from.
 *   2. The price ledger: what the site charged at each funnel stage.
 *   3. Vision-model detections on the captured milestone screenshots.
 */

import { Alert, Card, Empty, Image, Progress, Space, Table, Tag, Typography } from 'antd';
import type { CaptureDetection, JourneyFinding, JourneyRecord, LedgerRow } from '@darkpatternhunter/agent';

const { Text, Paragraph } = Typography;

const INSTRUMENT_LABEL: Record<JourneyFinding['instrument'], string> = {
  'price-ledger': 'Price ledger',
  'cart-diff': 'Cart check',
  'consent-defaults': 'Default settings',
  'popup-registry': 'Popup tracker',
  'step-counter': 'Step counter',
  'gate-detector': 'Sign-in gate',
  'timer-probe': 'Timer re-check',
};

function money(n: number | undefined, currency?: string): string {
  if (n === undefined) return '—';
  const v = n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return !currency || currency === 'PKR' ? `Rs. ${v}` : `${currency} ${v}`;
}

function FindingCard({ finding }: { finding: JourneyFinding }) {
  return (
    <Card size="small" styles={{ body: { padding: 10 } }}>
      <Space direction="vertical" size={4} style={{ width: '100%' }}>
        <Space wrap size={4}>
          <Tag color="volcano">{finding.category}</Tag>
          <Tag color={finding.strength === 'proven' ? 'red' : 'gold'}>
            {finding.strength === 'proven' ? 'Proven' : 'Likely'}
          </Tag>
          <Text type="secondary" style={{ fontSize: 11 }}>
            {INSTRUMENT_LABEL[finding.instrument]}
          </Text>
        </Space>
        <Text strong style={{ fontSize: 13 }}>
          {finding.title}
        </Text>
        <Paragraph style={{ fontSize: 12, marginBottom: 0 }}>{finding.explanation}</Paragraph>
        {finding.evidence.map((e, i) => (
          <Text key={i} type="secondary" style={{ fontSize: 11 }} ellipsis>
            Step {e.stepIndex + 1}: “{e.text}”
          </Text>
        ))}
      </Space>
    </Card>
  );
}

function LedgerTable({ rows }: { rows: LedgerRow[] }) {
  return (
    <Table<LedgerRow>
      size="small"
      pagination={false}
      rowKey={(r) => `${r.stepIndex}-${r.stage}`}
      dataSource={rows}
      columns={[
        { title: 'Stage', dataIndex: 'stage', render: (s, r) => `${s} (step ${r.stepIndex + 1})` },
        { title: 'Subtotal', render: (_, r) => money(r.subtotal, r.currency) },
        {
          title: 'Fees',
          render: (_, r) =>
            r.fees.length ? r.fees.map((f) => `${f.label} ${money(f.amount, r.currency)}`).join(', ') : '—',
        },
        { title: 'Total', render: (_, r) => money(r.total, r.currency) },
      ]}
    />
  );
}

/** Screenshot thumbnail with the detection's box drawn on it. */
function DetectionThumb({ record, d }: { record: JourneyRecord; d: CaptureDetection }) {
  const shot = record.steps[d.stepIndex]?.screenshots[d.shotIndex];
  if (!shot) return null;
  const width = 120;
  const scale = width / shot.width;
  return (
    <div style={{ position: 'relative', width, flex: 'none' }}>
      <Image width={width} src={`data:image/png;base64,${shot.data}`} alt="capture" />
      {d.bbox && (
        <div
          style={{
            position: 'absolute',
            left: d.bbox.x * scale,
            top: d.bbox.y * scale,
            width: Math.max(4, d.bbox.width * scale),
            height: Math.max(4, d.bbox.height * scale),
            border: '2px solid #ff4d4f',
            pointerEvents: 'none',
          }}
        />
      )}
    </div>
  );
}

export function JourneyResults({ record }: { record: JourneyRecord }) {
  const findings = record.analysis?.findings ?? [];
  const ledger = record.analysis?.ledger ?? [];
  const vision = record.vision;
  const shots = record.steps.reduce((n, s) => n + s.screenshots.length, 0);
  const finished = record.status !== 'running';

  if (!finished) return null;

  const visionTotal = Math.min(8, shots);
  const nothing = !findings.length && !(vision?.detections.length ?? 0) && !record.analysing;

  return (
    <Card
      size="small"
      title={
        <Space>
          <span>Results</span>
          <Tag color={findings.length + (vision?.detections.length ?? 0) ? 'red' : 'green'}>
            {findings.length + (vision?.detections.length ?? 0)} found
          </Tag>
          {record.analysing && <Text type="secondary" style={{ fontSize: 12 }}>analysing…</Text>}
        </Space>
      }
    >
      <Space direction="vertical" size={10} style={{ width: '100%' }}>
        <Text strong style={{ fontSize: 12 }}>
          Across the journey ({findings.length})
        </Text>
        {findings.length ? (
          findings.map((f) => <FindingCard key={f.id} finding={f} />)
        ) : (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {record.analysing
              ? 'Checking prices, defaults, popups and timers…'
              : 'No multi-page pattern was proven on the pages this journey reached.'}
          </Text>
        )}

        {(record.rechecks?.length ?? 0) > 0 && (
          <Text type="secondary" style={{ fontSize: 11 }}>
            Timer re-check: reloaded {record.rechecks!.length} page(s) to compare countdowns and stock claims.
          </Text>
        )}

        {ledger.length > 0 && (
          <>
            <Text strong style={{ fontSize: 12 }}>
              Price ledger
            </Text>
            <LedgerTable rows={ledger} />
          </>
        )}

        <Text strong style={{ fontSize: 12 }}>
          On captured pages ({vision?.detections.length ?? 0})
        </Text>
        {vision?.status === 'running' && (
          <Progress
            size="small"
            percent={Math.round((vision.analysedShots / Math.max(1, visionTotal)) * 100)}
            format={() => `${vision.analysedShots}/${visionTotal}`}
          />
        )}
        {vision?.message && (
          <Alert
            type={vision.status === 'error' ? 'error' : 'info'}
            showIcon
            style={{ fontSize: 12, whiteSpace: 'pre-wrap' }}
            message={vision.message}
          />
        )}
        {vision?.detections.map((d, i) => (
          <Card key={i} size="small" styles={{ body: { padding: 10 } }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <DetectionThumb record={record} d={d} />
              <Space direction="vertical" size={2} style={{ minWidth: 0 }}>
                <Space wrap size={4}>
                  <Tag color="volcano">{d.category}</Tag>
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    {Math.round(d.confidence * 100)}% · step {d.stepIndex + 1}
                  </Text>
                </Space>
                <Text style={{ fontSize: 12 }}>{d.description}</Text>
                {d.evidence && (
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    “{d.evidence}”
                  </Text>
                )}
              </Space>
            </div>
          </Card>
        ))}

        {nothing && (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <Text type="secondary" style={{ fontSize: 12 }}>
                Nothing found on the {shots} captured page(s). Try a longer journey or a different script.
              </Text>
            }
          />
        )}
      </Space>
    </Card>
  );
}
