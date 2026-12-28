/**
 * Workspace shell (prototype `App.tsx`): top bar, sidebar (a drawer below
 * 760 px, i.e. always in the side panel), account menu and help center.
 * Screens are passed as children; navigation is owned by the caller.
 */
import {
  ApiOutlined,
  CloseOutlined,
  MenuOutlined,
  MoreOutlined,
  QuestionCircleOutlined,
  SafetyCertificateFilled,
  UserOutlined,
} from '@ant-design/icons';
import { type ReactNode, useState } from 'react';
import type { AppRole } from '../../lib/auth';
import { AccountMenu, HelpModal, initials, roleLabel } from './Overlays';
import { NavItem } from './ui';
import type { AIStatus } from './useWorkspaceSession';

export interface NavEntry<V extends string> {
  readonly view: V;
  readonly label: string;
  readonly icon: ReactNode;
  readonly badge?: ReactNode;
}

export interface NavGroup<V extends string> {
  readonly heading: string;
  readonly items: ReadonlyArray<NavEntry<V>>;
}

export function AppShell<V extends string>({
  groups,
  view,
  onNavigate,
  onOpenSettings,
  role,
  email,
  ai,
  children,
}: {
  readonly groups: ReadonlyArray<NavGroup<V>>;
  readonly view: V;
  readonly onNavigate: (view: V) => void;
  readonly onOpenSettings: (tab: 'account' | 'ai') => void;
  readonly role: AppRole;
  readonly email: string | null;
  readonly ai: AIStatus;
  readonly children: ReactNode;
}) {
  const [drawer, setDrawer] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const current = groups.flatMap((g) => g.items).find((i) => i.view === view);

  const go = (v: V) => {
    onNavigate(v);
    setDrawer(false);
  };
  const openSettings = (tab: 'account' | 'ai') => {
    onOpenSettings(tab);
    setDrawer(false);
    setAccountOpen(false);
  };

  return (
    <div className="app-shell dph-app">
      <header className="topbar">
        <div className="brand-lockup">
          <button
            type="button"
            className="icon-button topbar-menu"
            aria-label="Open navigation"
            onClick={() => setDrawer(true)}
          >
            <MenuOutlined />
          </button>
          <div className="brand-mark">
            <SafetyCertificateFilled />
          </div>
          <div>
            <strong>Dark Pattern Hunter</strong>
            <span>Research workspace</span>
          </div>
        </div>
        <div className="topbar-actions">
          <button
            type="button"
            className={`sync-status ai-status ${ai.configured ? '' : 'not-ready'}`}
            title={ai.label}
            onClick={() => openSettings('ai')}
          >
            <span className="status-dot" />{' '}
            <span className="ai-status-text">
              {ai.configured
                ? ai.modelId
                : ai.modelId
                  ? `${ai.modelId} · offline`
                  : 'AI not configured'}
            </span>
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="Help"
            onClick={() => setHelpOpen(true)}
          >
            <QuestionCircleOutlined />
          </button>
          <button
            type="button"
            className="avatar"
            aria-label="Account"
            title={email ?? 'Guest'}
            onClick={() => setAccountOpen(true)}
          >
            {email ? (
              <span className="avatar-initials">{initials(email)}</span>
            ) : (
              <UserOutlined />
            )}
          </button>
        </div>
      </header>

      <div className="workspace">
        {drawer && (
          <div
            className="drawer-scrim"
            onClick={() => setDrawer(false)}
            aria-hidden="true"
          />
        )}
        <aside
          className={`sidebar ${drawer ? 'open' : ''}`}
          aria-label="Navigation"
        >
          {groups.map((g, gi) => (
            <div key={g.heading}>
              {gi > 0 && <div className="sidebar-divider" />}
              <div className="sidebar-heading">
                <span>{g.heading}</span>
                {gi === 0 && (
                  <button
                    type="button"
                    className="mobile-close"
                    onClick={() => setDrawer(false)}
                    aria-label="Close navigation"
                  >
                    <CloseOutlined />
                  </button>
                )}
              </div>
              <nav>
                {g.items.map((i) => (
                  <NavItem
                    key={i.view}
                    icon={i.icon}
                    label={i.label}
                    badge={i.badge}
                    active={view === i.view}
                    onClick={() => go(i.view)}
                  />
                ))}
              </nav>
            </div>
          ))}
          <div className="sidebar-bottom">
            <button
              type="button"
              className="plan-card"
              onClick={() => openSettings('ai')}
            >
              <div className="plan-icon">
                <ApiOutlined />
              </div>
              <div>
                <strong>{ai.providerName ?? 'AI model'}</strong>
                <span>
                  {ai.modelId
                    ? `${ai.modelId}${ai.configured ? '' : ' · offline'}`
                    : 'Not configured'}
                </span>
              </div>
            </button>
            <button
              type="button"
              className="sidebar-user"
              onClick={() => setAccountOpen(true)}
            >
              <div className="mini-avatar">{initials(email)}</div>
              <div>
                <strong>{email ?? 'Guest'}</strong>
                <span>{roleLabel(role)}</span>
              </div>
              <MoreOutlined />
            </button>
          </div>
        </aside>

        <main className="main-content">{children}</main>
      </div>

      {helpOpen && <HelpModal role={role} onClose={() => setHelpOpen(false)} />}
      {accountOpen && (
        <AccountMenu
          email={email}
          role={role}
          onOpenSettings={openSettings}
          onClose={() => setAccountOpen(false)}
        />
      )}
    </div>
  );
}
