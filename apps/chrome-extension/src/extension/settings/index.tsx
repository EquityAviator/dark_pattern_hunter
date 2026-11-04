import { SettingOutlined } from '@ant-design/icons';
import { Button, Card, ConfigProvider, Divider, Space, Spin, Typography, message, theme } from 'antd';
import { useEffect, useState } from 'react';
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

const { Text } = Typography;

type SettingsProps = {
  role?: 'admin' | 'user' | 'guest';
};

export function Settings({ role = 'guest' }: SettingsProps) {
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

  if (isLoading) {
    return (
      <Card bordered={false} style={{ textAlign: 'center', padding: '36px 0' }}>
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Spin size="large" tip="Loading your account and AI settings..." />
          <Text type="secondary">Loading settings...</Text>
        </Space>
      </Card>
    );
  }

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      {/* Supabase Authentication */}
      <ConfigProvider
        theme={{
          algorithm: theme.defaultAlgorithm,
          token: {
            colorBgBase: '#ffffff',
            colorBgContainer: '#ffffff',
          },
        }}
      >
        <Card
          title={
            <Space>
              <SettingOutlined />
              <span>Account (Supabase)</span>
            </Space>
          }
          bordered={false}
          style={{ background: '#ffffff' }}
          className="auth-card"
        >
          {currentUserEmail ? (
            <Space direction="vertical" style={{ width: '100%' }} size="small">
              <Text>
                Signed in as <Text strong>{currentUserEmail}</Text>
              </Text>
              <Button onClick={handleAuthSignOut} loading={authLoading} danger block>
                Log out
              </Button>
            </Space>
          ) : (
            <Space direction="vertical" style={{ width: '100%' }} size="small">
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
            </Space>
          )}
        </Card>
      </ConfigProvider>

      <Divider />
      {canConfigureAi ? (
        <ModelSettingsCard />
      ) : (
        <Card bordered={false}>
          <Text type="secondary">
            Limited account: AI settings are available only for admin and user roles.
          </Text>
        </Card>
      )}
    </Space>
  );
}
