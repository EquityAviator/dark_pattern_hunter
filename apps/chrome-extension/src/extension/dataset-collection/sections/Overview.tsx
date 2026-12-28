/**
 * Dataset collection overview (prototype `Overview.tsx`) on real data:
 * metrics, pattern distribution and filters are computed from the stored
 * dataset entries; "Recent findings" opens an entry in Manual review.
 */
import {
  BarChartOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloudDownloadOutlined,
  FilterOutlined,
  GlobalOutlined,
  PlayCircleFilled,
  RightOutlined,
  SlidersOutlined,
  TagOutlined,
  ThunderboltOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { Segmented, Select } from 'antd';
import { useMemo, useState } from 'react';
import { Metric, PageHeader, PanelHeader, splitUrl } from '../../shell/ui';
import CoverageCard from '../CoverageCard';
import {
  type DatasetViewModel,
  relativeTime,
  reviewStatus,
  severityTone,
  topConfidence,
} from './types';

type StatusFilter = 'All' | 'Verified' | 'Pending';
type DateRange = '7' | '30' | '90' | 'all';

const DAY = 86_400_000;
const PAGE = 8;

export function Overview({ vm }: { readonly vm: DatasetViewModel }) {
  const { entries, patternsOf, statistics, filterPattern, setFilterPattern } =
    vm;
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [moreFilters, setMoreFilters] = useState(false);
  const [dateRange, setDateRange] = useState<DateRange>('all');
  const [minConfidence, setMinConfidence] = useState(0);
  const [shown, setShown] = useState(PAGE);

  const breakdown = useMemo(
    () =>
      Object.entries(statistics.categoryBreakdown).sort((a, b) => b[1] - a[1]),
    [statistics.categoryBreakdown],
  );
  const maxCount = breakdown[0]?.[1] ?? 1;

  const verifiedLabels = useMemo(
    () =>
      entries.reduce(
        (n, e) =>
          n + (e.verified_labels?.filter((v) => v.verified).length ?? 0),
        0,
      ),
    [entries],
  );
  const weekAgo = Date.now() - 7 * DAY;
  const thisWeek = entries.filter((e) => e.timestamp >= weekAgo).length;
  const reviewedEntries = entries.filter((e) => e.status === 'verified').length;

  const statusCounts = useMemo(() => {
    const c = { All: entries.length, Verified: 0, Pending: 0 };
    for (const e of entries) {
      const s = reviewStatus(e);
      if (s === 'verified') c.Verified++;
      if (s === 'pending') c.Pending++;
    }
    return c;
  }, [entries]);

  const filtered = useMemo(() => {
    const since =
      dateRange === 'all' ? 0 : Date.now() - Number(dateRange) * DAY;
    return entries.filter((e) => {
      const patterns = patternsOf(e);
      if (
        filterPattern !== 'ALL' &&
        !patterns.some((p) => p.type === filterPattern) &&
        !e.patterns.some((p) => p.type === filterPattern)
      )
        return false;
      const s = reviewStatus(e);
      if (statusFilter === 'Verified' && s !== 'verified') return false;
      if (statusFilter === 'Pending' && s !== 'pending') return false;
      if (e.timestamp < since) return false;
      if (minConfidence > 0) {
        const c = topConfidence(patterns);
        if (c === undefined || c * 100 < minConfidence) return false;
      }
      return true;
    });
  }, [
    entries,
    patternsOf,
    filterPattern,
    statusFilter,
    dateRange,
    minConfidence,
  ]);

  return (
    <>
      <PageHeader
        title="Dataset"
        description={entries.length ? undefined : 'No pages collected yet.'}
        action={
          <button
            type="button"
            className="button button-primary"
            onClick={vm.analyzeCurrentPage}
            disabled={vm.analyzing || !vm.readyState.isReady}
          >
            <PlayCircleFilled />{' '}
            {vm.analyzing ? 'Analyzing…' : 'Analyze current page'}
          </button>
        }
      />

      <section className="stat-strip" aria-label="Dataset summary">
        <div>
          <strong>{statistics.totalEntries}</strong>
          <span>Pages</span>
          <em>{thisWeek} this week</em>
        </div>
        <div>
          <strong>{statistics.totalPatterns}</strong>
          <span>Patterns</span>
          <em>{breakdown.length} categories</em>
        </div>
        <div>
          <strong>{statistics.prevalenceRate.toFixed(0)}%</strong>
          <span>Pages with patterns</span>
          <em>{statistics.pakistaniSitesScanned} PK shops</em>
        </div>
        <div>
          <strong>{verifiedLabels}</strong>
          <span>Verified labels</span>
          <em>
            {reviewedEntries} {reviewedEntries === 1 ? 'page' : 'pages'}{' '}
            reviewed
          </em>
        </div>
      </section>

      <section className="panel pattern-panel">
        <PanelHeader
          icon={<BarChartOutlined />}
          title="Pattern distribution"
          action={
            <button
              type="button"
              className="text-button"
              onClick={() => vm.navigate('exports')}
            >
              Export <CloudDownloadOutlined />
            </button>
          }
        />
        {breakdown.length === 0 ? (
          <div className="empty-state">
            <strong>No patterns detected yet</strong>
            <p>
              Analyze a page or run a collection batch: each category found will
              be counted here.
            </p>
          </div>
        ) : (
          <div className="pattern-list">
            {breakdown.map(([name, count], index) => (
              <button
                type="button"
                className={`pattern-row ${filterPattern === name ? 'selected' : ''}`}
                key={name}
                onClick={() =>
                  setFilterPattern(filterPattern === name ? 'ALL' : name)
                }
                title={`Show only ${name}`}
              >
                <div className="pattern-name">
                  <span>{name}</span>
                </div>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{
                      width: `${Math.max((count / maxCount) * 100, 3)}%`,
                    }}
                  />
                </div>
                <strong>{count}</strong>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="panel activity-panel">
        <PanelHeader
          icon={<ClockCircleOutlined />}
          title="Findings"
          action={
            <span className="subtle-label">
              {filtered.length} of {entries.length}
            </span>
          }
        />
        <div className="filter-bar">
          <Select
            id="dph-pattern-filter"
            aria-label="Pattern category"
            value={filterPattern}
            onChange={setFilterPattern}
            popupMatchSelectWidth={false}
            options={[
              { value: 'ALL', label: 'All patterns' },
              ...breakdown.map(([name]) => ({ value: name, label: name })),
            ]}
          />
          <Segmented<StatusFilter>
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'All', label: `All ${statusCounts.All}` },
              { value: 'Pending', label: `To review ${statusCounts.Pending}` },
              { value: 'Verified', label: `Verified ${statusCounts.Verified}` },
            ]}
          />
          <button
            type="button"
            className={`text-button ${moreFilters ? 'active' : ''}`}
            aria-expanded={moreFilters}
            onClick={() => setMoreFilters((v) => !v)}
          >
            <FilterOutlined /> More
          </button>
        </div>
        {moreFilters && (
          <div className="filter-bar filter-bar-more">
            <Select<DateRange>
              id="dph-date-range"
              aria-label="Date range"
              value={dateRange}
              onChange={setDateRange}
              options={[
                { value: '7', label: 'Last 7 days' },
                { value: '30', label: 'Last 30 days' },
                { value: '90', label: 'Last 90 days' },
                { value: 'all', label: 'All time' },
              ]}
            />
            <label className="inline-range" htmlFor="dph-min-conf">
              <span>Confidence ≥ {minConfidence}%</span>
              <input
                id="dph-min-conf"
                type="range"
                min={0}
                max={100}
                step={5}
                value={minConfidence}
                onChange={(e) => setMinConfidence(Number(e.target.value))}
                className="confidence-slider"
              />
            </label>
          </div>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Website</th>
                <th>Detected pattern</th>
                <th>Confidence</th>
                <th>Captured</th>
                <th aria-label="Open" />
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="empty-row">
                    No dataset entries yet. Use “Analyze current page” or
                    Collect to start.
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="empty-row">
                    No findings match your filters.
                  </td>
                </tr>
              ) : (
                filtered.slice(0, shown).map((entry) => {
                  const patterns = patternsOf(entry);
                  const { host, path } = splitUrl(entry.url);
                  const conf = topConfidence(patterns);
                  const top = patterns[0];
                  return (
                    <tr
                      key={entry.id}
                      className="clickable-row"
                      onClick={() => vm.openReview(entry)}
                    >
                      <td>
                        <div className="site-cell">
                          <div className="site-favicon">
                            <GlobalOutlined />
                          </div>
                          <div>
                            <strong title={entry.metadata?.pageTitle || host}>
                              {host}
                            </strong>
                            <span title={entry.url}>
                              {path || entry.metadata?.pageTitle || '/'}
                            </span>
                            <em className="site-meta">
                              {relativeTime(entry.timestamp)}
                              {conf !== undefined &&
                                ` · ${Math.round(conf * 100)}%`}
                            </em>
                          </div>
                        </div>
                      </td>
                      <td>
                        {top ? (
                          <>
                            <span
                              className={`tag tag-${severityTone(top.severity)}`}
                            >
                              {top.type}
                            </span>
                            {patterns.length > 1 && (
                              <span className="tag tag-more">
                                +{patterns.length - 1}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="tag tag-green">None found</span>
                        )}
                      </td>
                      <td>
                        {conf === undefined ? (
                          <span className="muted">—</span>
                        ) : (
                          <div className="confidence">
                            <span className="confidence-bar">
                              <i
                                style={{ width: `${Math.round(conf * 100)}%` }}
                              />
                            </span>
                            {Math.round(conf * 100)}%
                          </div>
                        )}
                      </td>
                      <td className="muted">{relativeTime(entry.timestamp)}</td>
                      <td>
                        <button
                          type="button"
                          className="row-action"
                          aria-label="Open in manual review"
                          onClick={(e) => {
                            e.stopPropagation();
                            vm.openReview(entry);
                          }}
                        >
                          <RightOutlined />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {filtered.length > shown && (
          <div className="table-foot">
            <span>
              Showing {shown} of {filtered.length}
            </span>
            <button
              type="button"
              className="text-button"
              onClick={() => setShown((n) => n + PAGE * 2)}
            >
              Show more
            </button>
          </div>
        )}
      </section>

      <div className="embedded-coverage">
        <CoverageCard
          entries={entries}
          onOpenEntry={vm.openReview}
          onChanged={vm.reloadEntries}
        />
      </div>
    </>
  );
}
