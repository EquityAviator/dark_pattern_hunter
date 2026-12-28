/**
 * Collect: every way of adding pages to the dataset. All actions are the
 * existing handlers of `DatasetCollection` (analyse current page, batch URLs,
 * auto crawl) and the existing queue and journey-batch cards.
 */
import {
  BranchesOutlined,
  LinkOutlined,
  LoadingOutlined,
  PauseCircleOutlined,
  PlayCircleFilled,
  RadarChartOutlined,
  SearchOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import { PageHeader, Panel } from '../../shell/ui';
import CollectionQueueCard from '../CollectionQueueCard';
import JourneyBatchCard from '../JourneyBatchCard';
import type { DatasetViewModel } from './types';

export function Collect({ vm }: { readonly vm: DatasetViewModel }) {
  const ready = vm.readyState.isReady;
  const crawl = vm.crawlProgress;
  const progress = vm.progress;

  return (
    <>
      <PageHeader title="Collect" description="Add pages to the dataset." />

      <section className="panel scan-card section-gap">
        <div className="scan-card-row">
          <div className="scan-target">
            <span className="scan-target-icon">
              <PlayCircleFilled />
            </span>
            <div>
              <span className="scan-target-label">Current tab</span>
              <strong>Analyze and save this page</strong>
            </div>
          </div>
          <button
            type="button"
            className="button button-primary"
            onClick={vm.analyzeCurrentPage}
            disabled={vm.analyzing || !ready}
          >
            {vm.analyzing ? <LoadingOutlined /> : <PlayCircleFilled />}
            {vm.analyzing ? 'Analyzing…' : 'Analyze'}
          </button>
        </div>
      </section>

      {crawl && (
        <Panel
          className="crawl-card section-gap"
          icon={<RadarChartOutlined />}
          title="Full website crawl in progress"
          action={
            <button
              type="button"
              className="button button-danger button-small"
              onClick={vm.stopCrawl}
            >
              <PauseCircleOutlined /> Stop & process now
            </button>
          }
        >
          <div className="stat-row">
            <div>
              <span>Discovered</span>
              <strong>{crawl.discovered}</strong>
            </div>
            <div>
              <span>Visited</span>
              <strong>{crawl.visited}</strong>
            </div>
            <div>
              <span>In queue</span>
              <strong>{crawl.queue}</strong>
            </div>
          </div>
          <p className="panel-note" style={{ marginBottom: 4 }}>
            Currently crawling:
          </p>
          <div className="mono-line">{crawl.currentUrl}</div>
        </Panel>
      )}

      {progress && (
        <Panel
          className="section-gap"
          icon={<LoadingOutlined />}
          title={`Processing ${progress.current} of ${progress.total}`}
        >
          <div className="progress-track" aria-hidden="true">
            <i
              style={{
                width: `${Math.round((progress.current / Math.max(progress.total, 1)) * 100)}%`,
              }}
            />
          </div>
          <p className="panel-note" style={{ margin: '10px 0 2px' }}>
            {progress.status}
          </p>
          <div className="mono-line">{progress.url}</div>
        </Panel>
      )}

      <Panel
        className="section-gap"
        icon={<LinkOutlined />}
        title="Batch & crawl"
      >
        <p className="panel-note">
          Queue a list of URLs, or find links on the current site.
        </p>
        <div className="inline-actions">
          <button
            type="button"
            className="button button-outline"
            onClick={vm.handleBatchProcess}
            disabled={vm.isProcessingQueue || !ready}
          >
            <UnorderedListOutlined /> Batch process URLs
          </button>
          <button
            type="button"
            className="button button-outline"
            onClick={vm.handleAutoDiscoverLinks}
            disabled={vm.isProcessingQueue || vm.isRecursiveCrawling || !ready}
          >
            {vm.isRecursiveCrawling ? <LoadingOutlined /> : <SearchOutlined />}
            {vm.isRecursiveCrawling
              ? 'Crawling website…'
              : 'Auto crawl this site'}
          </button>
        </div>
      </Panel>

      <div className="panel-stack">
        <Panel
          icon={<UnorderedListOutlined />}
          title="Collection queue"
          bodyClassName="panel-body embedded-tool"
        >
          <CollectionQueueCard
            disabled={!ready}
            onEntriesAdded={vm.reloadEntries}
          />
        </Panel>
        <Panel
          icon={<BranchesOutlined />}
          title="Journey batches"
          bodyClassName="panel-body embedded-tool"
        >
          <JourneyBatchCard
            disabled={!ready}
            onEntriesAdded={vm.reloadEntries}
          />
        </Panel>
      </div>
    </>
  );
}
