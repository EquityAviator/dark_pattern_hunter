/**
 * Help center and account menu (prototype `HelpModal.tsx`), with the real
 * workflows of the extension and the real signed-in account.
 */
import {
  ApiOutlined,
  AuditOutlined,
  CloseOutlined,
  CloudDownloadOutlined,
  DatabaseOutlined,
  ExperimentOutlined,
  LoginOutlined,
  LogoutOutlined,
  NodeIndexOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { message } from 'antd';
import { type ReactNode, useEffect, useState } from 'react';
import { type AppRole, signOut } from '../../lib/auth';

interface HelpTopic {
  readonly icon: ReactNode;
  readonly title: string;
  readonly body: string;
  readonly adminOnly?: boolean;
}

const HELP_TOPICS: HelpTopic[] = [
  {
    icon: <SafetyCertificateOutlined />,
    title: 'Scanning a page',
    body: 'Open Live guard and press "Scan current page". The configured model reads a screenshot and the page text, then each finding is highlighted on the page. Hover a finding to scroll to it.',
  },
  {
    icon: <NodeIndexOutlined />,
    title: 'Journeys across pages',
    body: 'Live guard → Journey (beta) lets the navigator walk a flow (checkout, sign-up, cancellation…) and reports patterns that only show across pages, such as drip pricing or a roach motel.',
  },
  {
    icon: <ApiOutlined />,
    title: 'Connecting an AI model',
    body: 'Settings → AI model: pick a provider (local servers such as LM Studio or Ollama, or a cloud provider with an API key) and a model with vision. The status in the top bar turns green once it is ready.',
  },
  {
    icon: <DatabaseOutlined />,
    title: 'Collecting a dataset',
    body: 'Collect analyses the current page, a list of URLs, a crawl of a site, a resumable queue, or journey batches. Every analysed page becomes a dataset entry with auto labels.',
    adminOnly: true,
  },
  {
    icon: <AuditOutlined />,
    title: 'Reviewing labels',
    body: 'Manual review shows one entry at a time: accept or reject each auto label, review fast with the keyboard, or correct the bounding boxes. Reviewed entries are marked verified.',
    adminOnly: true,
  },
  {
    icon: <CloudDownloadOutlined />,
    title: 'Exporting',
    body: 'Exports offers training JSON, a full backup, text JSONL, a ZIP bundle, UI-TARS, COCO, YOLO, annotated images and the release package (splits by site and a datasheet).',
    adminOnly: true,
  },
  {
    icon: <ExperimentOutlined />,
    title: 'Research tools',
    body: 'Price watch re-checks "was" prices over time; Evaluation scores the detectors against the lab ground truth and your reviewed labels.',
    adminOnly: true,
  },
];

export function HelpModal({
  role,
  onClose,
}: { readonly role: AppRole; readonly onClose: () => void }) {
  const topics = HELP_TOPICS.filter((t) => !t.adminOnly || role === 'admin');
  const [active, setActive] = useState(0);
  useEscape(onClose);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <dialog
        open
        className="help-modal"
        aria-modal="true"
        aria-label="Help center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="help-head">
          <div>
            <span className="section-kicker">Help center</span>
            <h2>How can we help?</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Close"
          >
            <CloseOutlined />
          </button>
        </div>
        <div className="help-body">
          <div className="help-topics">
            {topics.map((topic, i) => (
              <button
                type="button"
                key={topic.title}
                className={`help-topic ${active === i ? 'active' : ''}`}
                onClick={() => setActive(i)}
              >
                <span className="help-topic-icon">{topic.icon}</span>
                <div>
                  <strong>{topic.title}</strong>
                  <p>{topic.body}</p>
                </div>
              </button>
            ))}
          </div>
          <div className="help-shortcuts">
            <h3>Keyboard review</h3>
            {[
              ['Accept label', 'A'],
              ['Reject label', 'R'],
              ['Accept all on the page', 'Shift + A'],
              ['Previous / next label', '↑ / ↓'],
              ['Edit the box', 'E'],
              ['Next / previous page', 'N / P'],
            ].map(([action, keys]) => (
              <div className="shortcut-row" key={action}>
                <span className="shortcut-action">{action}</span>
                <kbd className="shortcut-key">{keys}</kbd>
              </div>
            ))}
            <div className="help-footer-note">
              <SettingOutlined />
              <span>
                Open Manual review → Keyboard review, then press Start.
              </span>
            </div>
          </div>
        </div>
      </dialog>
    </div>
  );
}

export function AccountMenu({
  email,
  role,
  onOpenSettings,
  onClose,
}: {
  readonly email: string | null;
  readonly role: AppRole;
  readonly onOpenSettings: (tab: 'account' | 'ai') => void;
  readonly onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  useEscape(onClose);
  const handleSignOut = async () => {
    setBusy(true);
    const res = await signOut();
    setBusy(false);
    if (!res.success) {
      message.error(res.error || 'Failed to sign out.');
      return;
    }
    message.success('Signed out.');
    onClose();
  };
  return (
    <div className="modal-backdrop account-backdrop" onClick={onClose}>
      <dialog
        open
        className="account-menu"
        aria-label="Account"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="account-menu-header">
          <div className="mini-avatar">{initials(email)}</div>
          <div>
            <strong>{email ?? 'Guest'}</strong>
            <span>{roleLabel(role)}</span>
          </div>
        </div>
        <nav className="account-nav">
          <button type="button" onClick={() => onOpenSettings('account')}>
            <SettingOutlined /> Account settings
          </button>
          <button type="button" onClick={() => onOpenSettings('ai')}>
            <ApiOutlined /> AI model
          </button>
        </nav>
        <div className="account-menu-footer">
          {email ? (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={busy}
            >
              <LogoutOutlined /> {busy ? 'Signing out…' : 'Sign out'}
            </button>
          ) : (
            <button type="button" onClick={() => onOpenSettings('account')}>
              <LoginOutlined /> Sign in
            </button>
          )}
        </div>
      </dialog>
    </div>
  );
}

export function initials(email: string | null): string {
  if (!email) return 'G';
  const name = email.split('@')[0] ?? '';
  const parts = name.split(/[._-]+/).filter(Boolean);
  return (
    (
      (parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')
    ).toUpperCase() || 'U'
  );
}

export function roleLabel(role: AppRole): string {
  return role === 'admin'
    ? 'Researcher (admin)'
    : role === 'user'
      ? 'Signed-in user'
      : 'Guest · Live guard only';
}

function useEscape(onClose: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
}
