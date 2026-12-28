/**
 * Exports with the real exporters. Each exporter packages the whole dataset
 * (that is how they are implemented), so there is no status filter here;
 * review state is carried inside the exported files.
 */
import {
  AppstoreOutlined,
  CloudDownloadOutlined,
  DatabaseOutlined,
  DeleteOutlined,
  FileImageOutlined,
  FileTextOutlined,
  FileZipOutlined,
  GiftOutlined,
  LoadingOutlined,
  RobotOutlined,
} from '@ant-design/icons';
import type { ReactNode } from 'react';
import { EmptyState, PageHeader } from '../../shell/ui';
import type { DatasetViewModel } from './types';

interface ExportFormat {
  readonly key: keyof DatasetViewModel['exports'];
  readonly icon: ReactNode;
  readonly label: string;
  readonly description: string;
  /** Uses the shared busy flag (zip builders). */
  readonly heavy?: boolean;
}

const RELEASE: ExportFormat = {
  key: 'release',
  icon: <GiftOutlined />,
  label: 'Release package',
  description: 'COCO, YOLO, journeys, splits by site and a datasheet.',
  heavy: true,
};

const FORMATS: ExportFormat[] = [
  {
    key: 'trainingJson',
    icon: <FileTextOutlined />,
    label: 'Training JSON',
    description: 'Labels with regions and their screenshots.',
  },
  {
    key: 'fullJson',
    icon: <DatabaseOutlined />,
    label: 'Full backup',
    description: 'Everything, to back up or move the dataset.',
  },
  {
    key: 'textJsonl',
    icon: <FileTextOutlined />,
    label: 'Text JSONL',
    description: 'One pattern per line, for text classifiers.',
  },
  {
    key: 'bundleZip',
    icon: <FileZipOutlined />,
    label: 'Bundle ZIP',
    description: 'JSONL with screenshots as image files.',
    heavy: true,
  },
  {
    key: 'uiTars',
    icon: <RobotOutlined />,
    label: 'UI-TARS',
    description: 'Cropped pattern images for VLM fine-tuning.',
    heavy: true,
  },
  {
    key: 'coco',
    icon: <AppstoreOutlined />,
    label: 'COCO',
    description: 'Object-detection annotations.',
    heavy: true,
  },
  {
    key: 'yolo',
    icon: <AppstoreOutlined />,
    label: 'YOLO',
    description: 'Object-detection labels and class list.',
    heavy: true,
  },
  {
    key: 'annotatedImages',
    icon: <FileImageOutlined />,
    label: 'Annotated images',
    description: 'Screenshots with boxes drawn on.',
    heavy: true,
  },
];

export function Exports({ vm }: { readonly vm: DatasetViewModel }) {
  const empty = vm.entries.length === 0;
  const busyFor = (f: ExportFormat) => !!f.heavy && vm.exportingBundle;
  const exportButton = (f: ExportFormat, primary = false) => (
    <button
      type="button"
      className={`button ${primary ? 'button-primary' : 'button-outline'} button-small`}
      disabled={empty || busyFor(f)}
      onClick={vm.exports[f.key]}
      aria-label={`Export ${f.label}`}
    >
      {busyFor(f) ? <LoadingOutlined /> : <CloudDownloadOutlined />}
      {busyFor(f) ? 'Preparing…' : 'Export'}
    </button>
  );

  return (
    <>
      <PageHeader
        title="Export"
        description={
          empty
            ? undefined
            : `Each format includes all ${vm.entries.length} ${vm.entries.length === 1 ? 'page' : 'pages'}.`
        }
      />

      {empty && (
        <section className="panel section-gap">
          <EmptyState
            icon={<CloudDownloadOutlined />}
            title="Nothing to export yet"
          >
            Collected pages can be exported here.
          </EmptyState>
        </section>
      )}

      <section className="panel scan-card section-gap">
        <div className="scan-card-row">
          <div className="scan-target">
            <span className="scan-target-icon">{RELEASE.icon}</span>
            <div>
              <strong>{RELEASE.label}</strong>
              <span className="scan-target-label">{RELEASE.description}</span>
            </div>
          </div>
          {exportButton(RELEASE, true)}
        </div>
      </section>

      <section className="panel section-gap">
        <ul className="format-list">
          {FORMATS.map((f) => (
            <li key={f.key}>
              <span className="format-list-icon">{f.icon}</span>
              <div>
                <strong>{f.label}</strong>
                <span>{f.description}</span>
              </div>
              {exportButton(f)}
            </li>
          ))}
        </ul>
      </section>

      <section className="panel danger-zone">
        <ul className="format-list">
          <li>
            <span className="format-list-icon danger">
              <DeleteOutlined />
            </span>
            <div>
              <strong>Clear all entries</strong>
              <span>Deletes every page and label in this browser.</span>
            </div>
            <button
              type="button"
              className="button button-danger button-small"
              onClick={vm.clearAll}
              disabled={empty}
            >
              Clear all
            </button>
          </li>
        </ul>
      </section>
    </>
  );
}
