import { ApiOutlined, LockOutlined, UserOutlined } from '@ant-design/icons';
import { Spin, message } from 'antd';
import { type ReactNode, useEffect, useState } from 'react';
import { initials, roleLabel } from '../shell/Overlays';
import { PageHeader } from '../shell/ui';
import { AuthSlideForms } from './auth-forms';
import './index.less';
import { ModelSettingsCard } from './model/ModelSettingsCard';
import {
  getCurrentUser,
  requestPasswordReset,
  restoreSession,
  signIn,
  signInWithGoogle,
  signOut,
  signUp,
} from '../../lib/auth';

export type SettingsTab = 'account' | 'ai';

type SettingsProps = {
  role?: 'admin' | 'user' | 'guest';
  /** Selected tab (controlled by the shell so other screens can deep-link). */
  tab?: SettingsTab;
  onTabChange?: (tab: SettingsTab) => void;
};

function SettingsCard({
  icon,
  title,
  description,
  children,
}: {
  readonly icon: ReactNode;
  readonly title: string;
  readonly description: string;
  readonly children: ReactNode;
}) {
  return (
    <section className="panel settings-card">
      <div className="settings-card-header">
        <span className="title-icon">{icon}</span>
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
      </div>
      <div className="settings-card-body">{children}</div>
    </section>
  );
}

export function Settings({ role = 'guest', tab: controlledTab, onTabChange }: SettingsProps) {
  const [localTab, setLocalTab] = useState<SettingsTab>(controlledTab ?? 'account');
  const tab = controlledTab ?? localTab;
  const setTab = (t: SettingsTab) => {
    setLocalTab(t);
    onTabChange?.(t);
  };
  const canConfigureAi = role === 'admin' || role === 'user';
  const MIN_LOADING_MS = 800;
  const [isLoading, setIsLoading] = useState(true);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authSignupConfirmPassword, setAuthSignupConfirmPassword] = useState('');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authRememberMe, setAuthRememberMe] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(null);

  // Load settings from storage on mount
  useEffect(() => {
    const loadConfig = async () => {
      const loadingStart = Date.now();
      try {
        // Restore Supabase session (if any) and fetch current user
        await restoreSession();
        const userResult = await getCurrentUser();
        if (userResult.success && userResult.data) {
          setCurrentUserEmail(userResult.data.email ?? null);
        }
      } catch (error) {
        console.error('Failed to load account:', error);
        message.error('Failed to load settings');
      } finally {
        const elapsed = Date.now() - loadingStart;
        if (elapsed < MIN_LOADING_MS) {
          await new Promise((resolve) => setTimeout(resolve, MIN_LOADING_MS - elapsed));
        }
        setIsLoading(false);
      }
    };

    loadConfig();
  }, []);

  const handleAuthSignIn = async () => {
    if (!authEmail || !authPassword) {
      message.error('Please enter email and password.');
      return;
    }
    setAuthLoading(true);
    const result = await signIn(authEmail.trim(), authPassword);
    if (!result.success) {
      message.error(result.error || 'Failed to sign in.');
      setAuthLoading(false);
      return;
    }
    const userRes = await getCurrentUser();
    if (userRes.success) {
      setCurrentUserEmail(userRes.data?.email ?? null);
    }
    message.success('Signed in successfully.');
    setAuthLoading(false);
  };

  const handleAuthSignUp = async () => {
    if (!authEmail || !authPassword) {
      message.error('Please enter email and password.');
      return;
    }
    if (!authSignupConfirmPassword) {
      message.error('Please confirm password.');
      return;
    }
    if (authPassword !== authSignupConfirmPassword) {
      message.error('Passwords do not match.');
      return;
    }
    setAuthLoading(true);
    const result = await signUp(authEmail.trim(), authPassword);
    if (!result.success) {
      message.error(result.error || 'Failed to sign up.');
      setAuthLoading(false);
      return;
    }
    if (result.needsEmailConfirmation) {
      message.success(
        'Check your email to confirm your account. After you click the link, this extension will finish sign-in and close the tab.',
        8,
      );
    } else {
      message.success('Sign-up successful.');
      const userRes = await getCurrentUser();
      if (userRes.success) {
        setCurrentUserEmail(userRes.data?.email ?? null);
      }
    }
    setAuthLoading(false);
  };

  const handleForgotPassword = async () => {
    if (!authEmail.trim()) {
      message.error('Please enter your email first.');
      return;
    }
    setAuthLoading(true);
    const result = await requestPasswordReset(authEmail);
    if (!result.success) {
      message.error(result.error || 'Failed to send password reset email.');
      setAuthLoading(false);
      return;
    }
    message.success(
      'Password reset email sent. Open the link in Chrome (with this extension enabled); the tab should close once the reset is applied.',
      8,
    );
    setAuthLoading(false);
  };

  const handleAuthSignOut = async () => {
    setAuthLoading(true);
    const result = await signOut();
    if (!result.success) {
      message.error(result.error || 'Failed to sign out.');
      setAuthLoading(false);
      return;
    }
    setCurrentUserEmail(null);
    message.success('Signed out.');
    setAuthLoading(false);
  };

  const handleAuthGoogleSignIn = async () => {
    setAuthLoading(true);
    const result = await signInWithGoogle();
    if (!result.success) {
      message.error(result.error || 'Failed to sign in with Google.');
      setAuthLoading(false);
      return;
    }
    const userRes = await getCurrentUser();
    if (userRes.success) {
      setCurrentUserEmail(userRes.data?.email ?? null);
    }
    message.success('Signed in with Google.');
    setAuthLoading(false);
  };

  const tabs: { key: SettingsTab; label: string; icon: ReactNode }[] = [
    { key: 'account', label: 'Account', icon: <UserOutlined /> },
    { key: 'ai', label: 'AI model', icon: <ApiOutlined /> },
  ];

  return (
    <>
      <PageHeader
        title="Settings"
      />
      <div className="settings-layout">
        <div className="settings-tabs" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={`settings-tab ${tab === t.key ? 'active' : ''}`}
              onClick={() => setTab(t.key)}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>
        <div className="settings-content">
          {isLoading ? (
            <section className="panel">
              <div className="empty-state">
                <Spin />
                <p style={{ marginTop: 12 }}>Loading your account and AI settings…</p>
              </div>
            </section>
          ) : tab === 'account' ? (
            <SettingsCard
              icon={<UserOutlined />}
              title="Account"
              description="Researcher accounts also get the dataset tools."
            >
              {currentUserEmail ? (
                <div className="account-row">
                  <div className="account-avatar">{initials(currentUserEmail)}</div>
                  <div>
                    <strong>{currentUserEmail}</strong>
                    <span>{roleLabel(role)}</span>
                  </div>
                  <button
                    type="button"
                    className="button button-outline"
                    onClick={() => void handleAuthSignOut()}
                    disabled={authLoading}
                  >
                    {authLoading ? 'Logging out…' : 'Log out'}
                  </button>
                </div>
              ) : (
                <div className="auth-card">
                  <AuthSlideForms
                    mode={authMode}
                    onModeChange={setAuthMode}
                    login={{
                      email: authEmail,
                      password: authPassword,
                      rememberMe: authRememberMe,
                      loading: authLoading,
                      onEmailChange: setAuthEmail,
                      onPasswordChange: setAuthPassword,
                      onRememberMeChange: setAuthRememberMe,
                      onSubmit: handleAuthSignIn,
                      onGoogle: handleAuthGoogleSignIn,
                      onForgotPassword: handleForgotPassword,
                    }}
                    signup={{
                      email: authEmail,
                      password: authPassword,
                      confirmPassword: authSignupConfirmPassword,
                      loading: authLoading,
                      onEmailChange: setAuthEmail,
                      onPasswordChange: setAuthPassword,
                      onConfirmPasswordChange: setAuthSignupConfirmPassword,
                      onSubmit: handleAuthSignUp,
                      onGoogle: handleAuthGoogleSignIn,
                    }}
                  />
                </div>
              )}
            </SettingsCard>
          ) : canConfigureAi ? (
            <SettingsCard
              icon={<ApiOutlined />}
              title="AI analysis"
              description="Pick a provider and a model with vision."
            >
              <ModelSettingsCard />
            </SettingsCard>
          ) : (
            <SettingsCard
              icon={<LockOutlined />}
              title="AI analysis"
              description="Limited account: AI settings are available only for admin and user roles."
            >
              <p className="panel-note" style={{ margin: 0 }}>
                Sign in on the Account tab to configure the model.
              </p>
            </SettingsCard>
          )}
        </div>
      </div>
    </>
  );
}
