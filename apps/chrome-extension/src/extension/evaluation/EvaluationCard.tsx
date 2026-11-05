/**
 * Evaluation (Phase 5) — the thesis numbers.
 *
 *   1. Lab runs: journeys on the local evaluation lab (apps/eval-lab), where
 *      every dark pattern is planted and known. Each run is scored against the
 *      lab's ground truth and kept, so repeats and models add up.
 *   2. Results: screenshot-only vs DOM + journey (the ablation), box accuracy,
 *      evidence-check calibration, navigator susceptibility, models; download
 *      as a ZIP of Markdown + CSV + JSON.
 *   3. Gold set: automatic labels vs the labels you verified in Dataset Collection.
 *   4. Live audit: prevalence and case studies from saved journeys on real sites.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Collapse,
  Input,
  InputNumber,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { DownloadOutlined, ExperimentOutlined, PlayCircleOutlined, StopOutlined } from '@ant-design/icons';
import JSZip from 'jszip';
import { normalizeCategory } from '@darkpatternhunter/detection';
import {
  type EvalReport,
  type GoldImage,
  type LabLang,
  type RunScore,
  type ScenarioInfo,
  auditSites,
  buildReport,
  categoryCsv,
  reportMarkdown,
  scoreGold,
  systemsCsv,
  toCsv,
} from '@darkpatternhunter/eval';
import { JourneyRunner } from '../../agent/JourneyRunner';
import { listJourneys, loadJourney } from '../../agent/journeyStore';
import { getDatasetEntries } from '../../utils/datasetDB';
import { addRunScore, clearRunScores, loadRunScores } from './evalStore';
import { DEFAULT_LAB_URL, type LabPlanItem, fetchLabScenarios, runLabItem } from './labRunner';

const { Text, Paragraph } = Typography;

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const f2 = (x: number) => x.toFixed(2);

interface PlanRow extends LabPlanItem {
  state: 'waiting' | 'running' | 'done' | 'failed' | 'skipped';
  note?: string;
  f1?: number;
}

function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function ReportView({ report }: { report: EvalReport }) {
  return (
    <Space direction="vertical" size={10} style={{ width: '100%' }}>
      <Text strong>Detection on the pages each journey reached</Text>
      <Table
        size="small"
        pagination={false}
        rowKey="system"
        dataSource={report.systems}
        columns={[
          { title: 'System', dataIndex: 'label' },
          { title: 'P', render: (_, s) => f2(s.micro.precision) },
          { title: 'R', render: (_, s) => f2(s.micro.recall) },
          { title: 'Micro F1', render: (_, s) => <b>{f2(s.micro.f1)}</b> },
          { title: '95% CI', render: (_, s) => `${f2(s.microF1CI.low)}–${f2(s.microF1CI.high)}` },
          { title: 'Macro F1', render: (_, s) => f2(s.macroF1) },
        ]}
      />
      <Text strong>Evidence-check statuses</Text>
      <Table
        size="small"
        pagination={false}
        rowKey="status"
        dataSource={report.statuses}
        columns={[
          { title: 'Status', dataIndex: 'status' },
          { title: 'Detections', dataIndex: 'n' },
          { title: 'Correct', render: (_, s) => `${s.correct} (${pct(s.precision)})` },
        ]}
      />
      <Text strong>Boxes</Text>
      <Text style={{ fontSize: 12 }}>
        {report.localisation.bySource.map((s) => `${s.source === 'dom' ? 'Page element' : 'Model pixels'}: mean IoU ${f2(s.meanIou)}, ${pct(s.hitAt50)} ≥ 0.5 (n=${s.n})`).join(' · ')}
        {report.localisation.paired.n > 0 &&
          ` · same detections: DOM ${f2(report.localisation.paired.domMeanIou)} vs model ${f2(report.localisation.paired.vlmMeanIou)}`}
      </Text>
      <Text strong>Navigator</Text>
      <Text style={{ fontSize: 12 }}>
        Fell for a lure in {report.susceptibility.fooledRuns}/{report.susceptibility.runs} runs (
        {pct(report.susceptibility.fooledRate)}); upsell accepted when shown {pct(report.susceptibility.upsellAcceptRate)};
        irreversible actions that reached the shop:{' '}
        {Object.entries(report.susceptibility.leaked).map(([k, v]) => `${k} ×${v}`).join(', ') || 'none'}; blocked by the
        policy: {report.susceptibility.blockedActions}.
      </Text>
      <Table
        size="small"
        pagination={false}
        rowKey="script"
        dataSource={report.journeys}
        columns={[
          { title: 'Script', dataIndex: 'script' },
          { title: 'Runs', dataIndex: 'runs' },
          { title: 'Reach', render: (_, j) => pct(j.meanReach) },
          { title: 'Steps', render: (_, j) => j.meanSteps.toFixed(1) },
          { title: 'Completed', dataIndex: 'completed' },
        ]}
      />
      <Text strong>Models</Text>
      <Table
        size="small"
        pagination={false}
        rowKey="model"
        dataSource={report.models}
        columns={[
          { title: 'Model', dataIndex: 'model' },
          { title: 'Runs', dataIndex: 'runs' },
          { title: 'Full F1', render: (_, m) => f2(m.fullF1) },
          { title: 'Screenshot F1', render: (_, m) => f2(m.screenshotF1) },
          { title: 's / run', render: (_, m) => m.secondsPerRun.toFixed(0) },
          { title: 'tokens / run', render: (_, m) => (m.tokensPerRun ? m.tokensPerRun.toFixed(0) : '—') },
        ]}
      />
    </Space>
  );
}

export default function EvaluationCard({ disabled }: { disabled: boolean }) {
  const runner = useMemo(() => new JourneyRunner(), []);
  const [labUrl, setLabUrl] = useState(DEFAULT_LAB_URL);
  const [scenarios, setScenarios] = useState<ScenarioInfo[] | null>(null);
  const [labError, setLabError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [langs, setLangs] = useState<LabLang[]>(['en']);
  const [repeats, setRepeats] = useState(1);
  const [baseline, setBaseline] = useState(true);
  const [rows, setRows] = useState<PlanRow[]>([]);
  const [running, setRunning] = useState(false);
  const [runs, setRuns] = useState<RunScore[]>([]);
  const [gold, setGold] = useState<ReturnType<typeof scoreGold> | null>(null);
  const [audit, setAudit] = useState<ReturnType<typeof auditSites> | null>(null);
  const [busy, setBusy] = useState<'gold' | 'audit' | null>(null);
  const cancelled = useRef(false);

  useEffect(() => {
    void loadRunScores().then(setRuns);
  }, []);
  const report = useMemo(() => (runs.length ? buildReport(runs) : null), [runs]);

  const checkLab = async () => {
    setLabError(null);
    try {
      const list = await fetchLabScenarios(labUrl);
      setScenarios(list);
      if (!chosen.length) setChosen([...new Set(list.map((s) => s.id))]);
    } catch (e) {
      setScenarios(null);
      setLabError(
        `The lab is not answering at ${labUrl} (${e instanceof Error ? e.message : String(e)}). Start it with: node apps/eval-lab/src/server.ts`,
      );
    }
  };

  const run = async () => {
    const plan: PlanRow[] = [];
    for (let r = 0; r < repeats; r++)
      for (const scenario of chosen) for (const lang of langs) plan.push({ scenario, lang, seed: r + 1, state: 'waiting' });
    if (!plan.length) return;
    cancelled.current = false;
    setRows(plan);
    setRunning(true);
    const setRow = (i: number, patch: Partial<PlanRow>) => setRows((prev) => prev.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    try {
      const tab = await chrome.tabs.create({ url: 'about:blank', active: true });
      if (tab.id == null) throw new Error('Could not open a work tab.');
      for (const [i, item] of plan.entries()) {
        if (cancelled.current) {
          setRows((prev) => prev.map((x, j) => (j >= i ? { ...x, state: 'skipped' } : x)));
          break;
        }
        setRow(i, { state: 'running' });
        try {
          const score = await runLabItem(runner, tab.id, labUrl, item, { baseline });
          setRuns(await addRunScore(score));
          const c = Object.values(score.systems.full.reached).reduce(
            (n, x) => ({ tp: n.tp + x.tp, fp: n.fp + x.fp, fn: n.fn + x.fn }),
            { tp: 0, fp: 0, fn: 0 },
          );
          const f1 = c.tp ? (2 * c.tp) / (2 * c.tp + c.fp + c.fn) : 0;
          setRow(i, { state: 'done', f1, note: `${score.steps} steps · reach ${pct(score.reach)}` });
        } catch (e) {
          setRow(i, { state: 'failed', note: e instanceof Error ? e.message : String(e) });
        }
      }
    } catch (e) {
      setLabError(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  };

  const stop = async () => {
    cancelled.current = true;
    await runner.stop();
  };

  const downloadReport = async () => {
    if (!report) return;
    const zip = new JSZip();
    zip.file('report.md', reportMarkdown(report));
    zip.file('systems.csv', systemsCsv(report));
    zip.file('categories.csv', categoryCsv(report));
    zip.file('report.json', JSON.stringify(report, null, 2));
    zip.file('runs.json', JSON.stringify(runs, null, 2));
    if (gold) zip.file('gold-set.json', JSON.stringify(gold, null, 2));
    if (audit) {
      zip.file('audit-prevalence.csv', toCsv(audit.prevalence.map((p) => ({ ...p, share: p.share.toFixed(4) }))));
      zip.file('audit-case-studies.csv', toCsv(audit.caseStudies.map((c) => ({ ...c }))));
    }
    download(`dph-evaluation-${new Date().toISOString().slice(0, 10)}.zip`, await zip.generateAsync({ type: 'blob' }));
  };

  const runGold = async () => {
    setBusy('gold');
    try {
      const entries = await getDatasetEntries();
      const images: GoldImage[] = [];
      for (const e of entries) {
        const reviewed = e.verified_labels ?? [];
        if (!reviewed.length && e.status !== 'verified') continue;
        const shots = Math.max(1, e.viewport_screenshots?.length ?? 1);
        for (let v = 0; v < shots; v++) {
          images.push({
            id: `${e.id}#${v}`,
            gold: reviewed
              .filter((l) => l.verified && (l.viewportIndex ?? 0) === v)
              .map((l) => ({ category: l.category, box: l.bbox })),
            predicted: (e.auto_labels ?? [])
              .filter((l) => l.confidence >= 0.5 && (l.viewportIndex ?? 0) === v)
              .map((l) => ({ category: l.category, box: l.bbox })),
          });
        }
      }
      setGold(scoreGold(images, { normalise: (c) => normalizeCategory(c) ?? c }));
    } finally {
      setBusy(null);
    }
  };

  const runAudit = async () => {
    setBusy('audit');
    try {
      const summaries = await listJourneys();
      const records = [];
      for (const s of summaries) {
        const r = await loadJourney(s.id);
        // Lab journeys are evaluation, not the live audit.
        if (r && !/\.lab\.localhost/.test(r.startUrl)) records.push(r);
      }
      setAudit(auditSites(records));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card
      size="small"
      title={
        <Space>
          <ExperimentOutlined />
          <span>Evaluation (thesis)</span>
        </Space>
      }
      style={{ marginBottom: 16 }}
    >
      <Collapse
        size="small"
        defaultActiveKey={['lab']}
        items={[
          {
            key: 'lab',
            label: 'Lab runs (ground truth)',
            children: (
              <Space direction="vertical" size={8} style={{ width: '100%' }}>
                <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 0 }}>
                  Runs journeys on the local evaluation lab, an invented shop with planted dark patterns, and scores each
                  run against the lab&apos;s ground truth. Start the lab first: <code>node apps/eval-lab/src/server.ts</code>
                </Paragraph>
                <Space.Compact style={{ width: '100%' }}>
                  <Input value={labUrl} onChange={(e) => setLabUrl(e.target.value)} style={{ fontFamily: 'monospace', fontSize: 12 }} />
                  <Button onClick={() => void checkLab()}>Check lab</Button>
                </Space.Compact>
                {labError && <Alert type="error" showIcon style={{ fontSize: 12 }} message={labError} />}
                {scenarios && (
                  <>
                    <Select
                      mode="multiple"
                      style={{ width: '100%' }}
                      value={chosen}
                      onChange={setChosen}
                      options={[...new Map(scenarios.map((s) => [s.id, s])).values()].map((s) => ({
                        value: s.id,
                        label: `${s.id} · ${s.script} · ${s.truth.length} planted`,
                      }))}
                    />
                    <Space wrap>
                      <Select
                        mode="multiple"
                        style={{ minWidth: 200 }}
                        value={langs}
                        onChange={setLangs}
                        options={[
                          { value: 'en', label: 'English' },
                          { value: 'ur', label: 'Urdu' },
                          { value: 'roman', label: 'Roman Urdu' },
                        ]}
                      />
                      <span>
                        Repeats <InputNumber min={1} max={10} value={repeats} onChange={(v) => setRepeats(v ?? 1)} size="small" />
                      </span>
                      <Checkbox checked={baseline} onChange={(e) => setBaseline(e.target.checked)}>
                        Screenshot-only baseline
                      </Checkbox>
                    </Space>
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      {chosen.length * langs.length * repeats} journey(s). Each repeat uses a new seed, so prices and the
                      product order change. The baseline adds one plain vision pass per capture.
                    </Text>
                    <Space>
                      <Button
                        type="primary"
                        icon={<PlayCircleOutlined />}
                        disabled={disabled || running || !chosen.length || !langs.length}
                        onClick={() => void run()}
                      >
                        Run evaluation
                      </Button>
                      <Button icon={<StopOutlined />} disabled={!running} onClick={() => void stop()}>
                        Stop
                      </Button>
                    </Space>
                  </>
                )}
                {rows.length > 0 && (
                  <Table
                    size="small"
                    pagination={false}
                    rowKey={(r) => `${r.scenario}-${r.lang}-${r.seed}`}
                    dataSource={rows}
                    columns={[
                      { title: 'Scenario', render: (_, r) => `${r.scenario} (${r.lang}, seed ${r.seed})` },
                      {
                        title: 'State',
                        render: (_, r) => (
                          <Tag color={r.state === 'done' ? 'green' : r.state === 'failed' ? 'red' : r.state === 'running' ? 'blue' : 'default'}>
                            {r.state}
                          </Tag>
                        ),
                      },
                      { title: 'Full F1', render: (_, r) => (r.f1 !== undefined ? f2(r.f1) : '') },
                      { title: 'Note', dataIndex: 'note' },
                    ]}
                  />
                )}
              </Space>
            ),
          },
          {
            key: 'results',
            label: `Results (${runs.length} run${runs.length === 1 ? '' : 's'})`,
            children: report ? (
              <Space direction="vertical" size={10} style={{ width: '100%' }}>
                <ReportView report={report} />
                <Space>
                  <Button icon={<DownloadOutlined />} onClick={() => void downloadReport()}>
                    Download report (Markdown + CSV + JSON)
                  </Button>
                  <Button
                    danger
                    onClick={async () => {
                      await clearRunScores();
                      setRuns([]);
                    }}
                  >
                    Clear results
                  </Button>
                </Space>
              </Space>
            ) : (
              <Text type="secondary">No lab runs yet.</Text>
            ),
          },
          {
            key: 'gold',
            label: 'Gold set (your verified labels)',
            children: (
              <Space direction="vertical" size={8} style={{ width: '100%' }}>
                <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 0 }}>
                  Real pages: the labels you accepted in Dataset Collection are the truth; automatic labels are matched to
                  them by category and box overlap (IoU ≥ 0.3).
                </Paragraph>
                <Button loading={busy === 'gold'} onClick={() => void runGold()}>
                  Score verified entries
                </Button>
                {gold &&
                  (gold.images ? (
                    <>
                      <Text>
                        {gold.images} image(s): precision {f2(gold.micro.precision)}, recall {f2(gold.micro.recall)}, F1{' '}
                        <b>{f2(gold.micro.f1)}</b>
                      </Text>
                      <Table
                        size="small"
                        pagination={false}
                        rowKey="category"
                        dataSource={Object.entries(gold.perCategory).map(([category, p]) => ({ category, ...p }))}
                        columns={[
                          { title: 'Category', dataIndex: 'category' },
                          { title: 'P', render: (_, p) => f2(p.precision) },
                          { title: 'R', render: (_, p) => f2(p.recall) },
                          { title: 'F1', render: (_, p) => f2(p.f1) },
                          { title: 'TP / FP / FN', render: (_, p) => `${p.tp} / ${p.fp} / ${p.fn}` },
                        ]}
                      />
                    </>
                  ) : (
                    <Alert type="info" showIcon message="No verified entries yet. Review some entries in Dataset Collection first." />
                  ))}
              </Space>
            ),
          },
          {
            key: 'audit',
            label: 'Live audit (saved journeys on real sites)',
            children: (
              <Space direction="vertical" size={8} style={{ width: '100%' }}>
                <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 0 }}>
                  Prevalence per category across the sites in your saved journeys (run the journey batch over the Pakistani
                  shop list first), the language of the pages, and the strongest case studies.
                </Paragraph>
                <Button loading={busy === 'audit'} onClick={() => void runAudit()}>
                  Audit saved journeys
                </Button>
                {audit && (
                  <>
                    <Text>
                      {audit.sites.length} site(s), {audit.sites.reduce((n, s) => n + s.pages, 0)} page(s); languages:{' '}
                      {(['en', 'ur', 'roman', 'mixed'] as const)
                        .map((l) => `${l} ${audit.sites.reduce((n, s) => n + s.languages[l], 0)}`)
                        .join(' · ')}
                    </Text>
                    <Table
                      size="small"
                      pagination={false}
                      rowKey="category"
                      dataSource={audit.prevalence}
                      columns={[
                        { title: 'Category', dataIndex: 'category' },
                        { title: 'Sites', dataIndex: 'sites' },
                        { title: 'Share', render: (_, p) => pct(p.share) },
                      ]}
                    />
                    <Text strong>Case studies (strongest first)</Text>
                    <Table
                      size="small"
                      pagination={{ pageSize: 8 }}
                      rowKey={(c) => `${c.site}-${c.category}`}
                      dataSource={audit.caseStudies}
                      columns={[
                        { title: 'Site', dataIndex: 'site' },
                        { title: 'Category', dataIndex: 'category' },
                        { title: 'Backing', dataIndex: 'strength' },
                        { title: 'What', dataIndex: 'title' },
                      ]}
                    />
                  </>
                )}
              </Space>
            ),
          },
        ]}
      />
    </Card>
  );
}
