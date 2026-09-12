/// <reference types="chrome" />
/**
 * Popup shell — DPH-native.
 *
 * The legacy visualizer/Midscene bootstrap (`useEnvConfig`,
 * `safeOverrideAIConfig`, MIDSCENE_* env keys, `EnvConfig` pill) is gone.
 * AI configuration now lives entirely in `@darkpatternhunter/configuration`
 * (chrome.storage `dph-ai-*` keys); the popup only triggers the one-time
 * migration and shows the active model as a badge.
 */
import {
  DatabaseOutlined,
  MenuOutlined,
  SafetyOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { ConfigProvider, Dropdown, Tag, Typography } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { SUPABASE_SESSION_STORAGE_KEY } from '../../lib/authConstants';
import { getUserRole, restoreSession, type AppRole } from '../../lib/auth';
import { getSupabaseAuthStorageKey } from '../../lib/supabaseClient';
import { getAIConfig, type AIConfig } from '../../utils/aiConfig';
import DatasetCollection from '../dataset-collection';
import LiveGuard from '../live-guard';
import { Settings } from '../settings';
import './index.less';

const STORAGE_KEY = 'dph-popup-mode';
type PopupMode =
  | 'dataset'
  | 'live-guard'
  | 'settings';
const ADMIN_MODES: PopupMode[] = [
  'dataset',
  'live-guard',
  'settings',
];
const USER_MODES: PopupMode[] = ['live-guard', 'settings'];

function getAllowedModes(role: AppRole): PopupMode[] {
  return role === 'admin' ? ADMIN_MODES : USER_MODES;
}

// Local theme (replaces the legacy visualizer's globalThemeConfig()).
const popupThemeConfig = () => ({
  token: {
    colorPrimary: '#1677ff',
    borderRadius: 6,
  },
});

function modelLabel(config: AIConfig | null): string {
  if (!config) return 'AI: not configured';
  if (config.provider === 'local') {
    return `AI: LM Studio · ${config.selectedModel ?? 'no model'}`;
  }
  if (config.provider === 'openrouter') {
    return `AI: OpenRouter · ${config.openrouterModel ?? 'default'}`;
  }
  return config.openaiApiKey ? 'AI: OpenAI · gpt-4o' : 'AI: no API key';
}

export function PlaygroundPopup() {
  const roleSyncInFlight = useRef(false);
  const [role, setRole] = useState<AppRole>('guest');
  const [aiConfig, setAiConfig] = useState<AIConfig | null>(null);
  const [currentMode, setCurrentMode] = useState<PopupMode>(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === 'playground' || raw === 'bridge' || raw === 'recorder') {
      return 'dataset';
    }
    return (raw as PopupMode) || 'dataset';
  });

  // Load (and lazily migrate) the AI config; refresh on storage changes.
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      void getAIConfig().then((c) => {
        if (!cancelled) setAiConfig(c);
      });
    };
    load();
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName === 'local' && Object.keys(changes).some((k) => k.startsWith('dph-ai-'))) {
        load();
      }
    };
    chrome.storage?.onChanged?.addListener(listener);
    return () => {
      cancelled = true;
      chrome.storage?.onChanged?.removeListener(listener);
    };
  }, []);

  useEffect(() => {
    const loadRole = async (restore = true) => {
      if (roleSyncInFlight.current) return;
      roleSyncInFlight.current = true;
      try {
        if (restore) {
          await restoreSession();
        }
        const roleRes = await getUserRole();
        const r = roleRes.success ? roleRes.data ?? 'guest' : 'guest';
        setRole(r);
      } finally {
        roleSyncInFlight.current = false;
      }
    };
    loadRole(true);
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      // Prevent restoreSession -> storage update -> onChanged -> restoreSession loops.
      if (areaName !== 'local') return;
      const authKey = getSupabaseAuthStorageKey();
      if (!changes[SUPABASE_SESSION_STORAGE_KEY] && !changes[authKey]) return;
      loadRole(false);
    };
    chrome.storage?.onChanged?.addListener(listener);
    return () => {
      chrome.storage?.onChanged?.removeListener(listener);
    };
  }, []);

  useEffect(() => {
    const allowed = getAllowedModes(role);
    if (!allowed.includes(currentMode)) {
      const fallback = role === 'admin' ? 'dataset' : 'live-guard';
      setCurrentMode(fallback);
      localStorage.setItem(STORAGE_KEY, fallback);
    }
  }, [role, currentMode]);

  const allItems = [
    {
      key: 'dataset',
      icon: <DatabaseOutlined />,
      label: 'Dataset Collection',
      onClick: () => {
        setCurrentMode('dataset');
        localStorage.setItem(STORAGE_KEY, 'dataset');
      },
    },
    {
      key: 'live-guard',
      icon: <SafetyOutlined />,
      label: 'Live Guard',
      onClick: () => {
        setCurrentMode('live-guard');
        localStorage.setItem(STORAGE_KEY, 'live-guard');
      },
    },
    {
      type: 'divider',
    },
    {
      key: 'settings',
      icon: <SettingOutlined />,
      label: 'Settings',
      onClick: () => {
        setCurrentMode('settings');
        localStorage.setItem(STORAGE_KEY, 'settings');
      },
    },
  ];
  const allowedModes = getAllowedModes(role);
  const menuItems = allItems.filter(
    (item: any) => item.type === 'divider' || allowedModes.includes(item.key as PopupMode),
  );

  const renderContent = () => {
    if (role !== 'admin' && currentMode !== 'live-guard' && currentMode !== 'settings') {
      return (
        <div className="popup-content live-guard-mode">
          <div className="module-container">
            <LiveGuard />
          </div>
        </div>
      );
    }
    if (currentMode === 'dataset') {
      return (
        <div className="popup-content dataset-mode">
          <div className="module-container">
            <DatasetCollection />
          </div>
        </div>
      );
    }
    if (currentMode === 'live-guard') {
      return (
        <div className="popup-content live-guard-mode">
          <div className="module-container">
            <LiveGuard />
          </div>
        </div>
      );
    }
    if (currentMode === 'settings') {
      return (
        <div className="popup-content settings-mode">
          <div className="module-container">
            <Settings role={role} />
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <ConfigProvider theme={popupThemeConfig()}>
      <div className="popup-wrapper">
        {/* top navigation bar */}
        <div className="popup-nav">
          <div className="nav-left">
            <Dropdown
              menu={{ items: menuItems as any }}
              trigger={['click']}
              placement="bottomLeft"
              overlayClassName="mode-selector-dropdown"
            >
              <MenuOutlined className="nav-icon menu-trigger" />
            </Dropdown>
            <span className="nav-title">
              {currentMode === 'dataset'
                    ? 'Dataset Collection'
                    : currentMode === 'live-guard'
                      ? 'Live Guard'
                      : 'Settings'}
            </span>
          </div>
          <div className="nav-right">
            <Tag color={aiConfig ? 'blue' : 'orange'}>{modelLabel(aiConfig)}</Tag>
          </div>
        </div>

        {/* main content area */}
        {renderContent()}
      </div>
    </ConfigProvider>
  );
}
