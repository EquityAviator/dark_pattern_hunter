/**
 * Research tools: the existing price-watch and evaluation cards, which the
 * prototype did not cover, in the workspace layout.
 */
import { ExperimentOutlined, LineChartOutlined } from '@ant-design/icons';
import EvaluationCard from '../../evaluation/EvaluationCard';
import { PageHeader, Panel } from '../../shell/ui';
import PriceWatchCard from '../PriceWatchCard';
import type { DatasetViewModel } from './types';

export function Research({ vm }: { readonly vm: DatasetViewModel }) {
  return (
    <>
      <PageHeader
        title="Research tools"
        description="Check “was” prices over time and score the detectors."
      />
      <div className="panel-stack">
        <Panel
          icon={<LineChartOutlined />}
          title="Price watch"
          bodyClassName="panel-body embedded-tool"
        >
          <PriceWatchCard />
        </Panel>
        <Panel
          icon={<ExperimentOutlined />}
          title="Evaluation"
          bodyClassName="panel-body embedded-tool"
        >
          <EvaluationCard disabled={!vm.readyState.isReady} />
        </Panel>
      </div>
    </>
  );
}
