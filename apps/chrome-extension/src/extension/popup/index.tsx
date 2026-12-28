/// <reference types="chrome" />
/**
 * Side-panel app: the research workspace.
 *
 * Navigation and role gating are unchanged from the former popup shell:
 * admins get the dataset screens, users and guests get Live guard and Settings;
 * the screen is remembered in `localStorage['dph-popup-mode']`. AI configuration
 * lives in `@darkpatternhunter/configuration` (chrome.storage `dph-ai-*`).
 *
 * The dataset screens (overview, collect, review, exports, research tools)
 * are sections of one `DatasetCollection` instance, which stays mounted while
 * you move between them, so a running crawl or batch keeps going.
 */
import {
  AppstoreOutlined,
  AuditOutlined,
  CloudDownloadOutlined,
  ExperimentOutlined,
  RadarChartOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { ConfigProvider } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AppRole } from '../../lib/auth';
import DatasetCollection, {
  type DatasetSection,
  type DatasetSummary,
} from '../dataset-collection';
import LiveGuard from '../live-guard';
import { Settings, type SettingsTab } from '../settings';
import { AppShell, type NavGroup } from '../shell/AppShell';
import { workspaceTheme } from '../shell/theme';
import { useWorkspaceSession } from '../shell/useWorkspaceSession';
import '../shell/workspace.css';
import '../shell/workspace-extra.less';
import '../shell/workspace-polish.less';
import './index.less';

const STORAGE_KEY = 'dph-popup-mode';

type View = DatasetSection | 'live-guard' | 'settings';

const DATASET_VIEWS: DatasetSection[] = [
  'overview',
  'collect',
  'review',
  'exports',
  'research',
];
const ALL_VIEWS: View[] = [...DATASET_VIEWS, 'live-guard', 'settings'];

function allowedViews(role: AppRole): View[] {
  return role === 'admin' ? ALL_VIEWS : ['live-guard', 'settings'];
}

function isDatasetView(v: View): v is DatasetSection {
  return (DATASET_VIEWS as string[]).includes(v);
}

/** Saved mode → view (older builds saved `dataset`, `playground`, `bridge`, `recorder`). */
function readSavedView(): View {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw && (ALL_VIEWS as string[]).includes(raw)) return raw as View;
  if (
    raw === 'dataset' ||
    raw === 'playground' ||
    raw === 'bridge' ||
    raw === 'recorder'
  )
    return 'overview';
  return 'overview';
}

export function PlaygroundPopup() {
  const { role, email, ai, roleLoaded } = useWorkspaceSession();
  const [view, setViewState] = useState<View>(readSavedView);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('account');
  const [summary, setSummary] = useState<DatasetSummary | null>(null);

  const setView = useCallback((v: View) => {
    setViewState(v);
    localStorage.setItem(STORAGE_KEY, v);
  }, []);

  // Fall back to Live guard when the role does not allow the saved screen.
  // Wait for the role: before it loads everyone looks like a guest, and an
  // admin's saved screen must not be overwritten.
  const allowed = allowedViews(role);
  const effectiveView: View = allowed.includes(view) ? view : 'live-guard';
  useEffect(() => {
    if (roleLoaded && !allowedViews(role).includes(view)) setView('live-guard');
  }, [roleLoaded, role, view, setView]);

  const openSettings = useCallback(
    (tab: SettingsTab) => {
      setSettingsTab(tab);
      setView('settings');
    },
    [setView],
  );

  const groups = useMemo<NavGroup<View>[]>(() => {
    const isAdmin = role === 'admin';
    const workspace: NavGroup<View> = {
      heading: 'Workspace',
      items: [
        ...(isAdmin
          ? [
              {
                view: 'overview' as const,
                label: 'Dataset collection',
                icon: <AppstoreOutlined />,
              },
              {
                view: 'collect' as const,
                label: 'Collect',
                icon: <RadarChartOutlined />,
              },
            ]
          : []),
        {
          view: 'live-guard',
          label: 'Live guard',
          icon: <SafetyCertificateOutlined />,
          badge: 'Live',
        },
        { view: 'settings', label: 'Settings', icon: <SettingOutlined /> },
      ],
    };
    if (!isAdmin) return [workspace];
    return [
      workspace,
      {
        heading: 'Shortcuts',
        items: [
          {
            view: 'review',
            label: 'Manual review',
            icon: <AuditOutlined />,
            badge:
              summary && summary.toReview > 0
                ? String(summary.toReview)
                : undefined,
          },
          {
            view: 'exports',
            label: 'Exports',
            icon: <CloudDownloadOutlined />,
          },
          {
            view: 'research',
            label: 'Research tools',
            icon: <ExperimentOutlined />,
          },
        ],
      },
    ];
  }, [role, summary]);

  return (
    <ConfigProvider theme={workspaceTheme}>
      <AppShell
        groups={groups}
        view={effectiveView}
        onNavigate={setView}
        onOpenSettings={openSettings}
        role={role}
        email={email}
        ai={ai}
      >
        {isDatasetView(effectiveView) && (
          <DatasetCollection
            section={effectiveView}
            onNavigate={setView}
            onOpenSettings={() => openSettings('ai')}
            onSummary={setSummary}
          />
        )}
        {effectiveView === 'live-guard' && (
          <LiveGuard onOpenSettings={() => openSettings('ai')} />
        )}
        {effectiveView === 'settings' && (
          <Settings
            role={role}
            tab={settingsTab}
            onTabChange={setSettingsTab}
          />
        )}
      </AppShell>
    </ConfigProvider>
  );
}
