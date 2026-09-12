import {
  ApiOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ReloadOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import {
  discoverLMStudioModels,
  isLMStudioServerRunning,
} from '@darkpatternhunter/inference';
import {
  Button,
  Card,
  ConfigProvider,
  Divider,
  Input,
  Radio,
  Select,
  Spin,
  Space,
  Tag,
  Typography,
  message,
  theme,
} from 'antd';
import { useEffect, useState } from 'react';
import { AuthSlideForms } from './auth-forms';
import './index.less';
import {
  type AIConfig,
  type AIProvider,
  AI_DEFAULTS,
  AI_STORAGE_KEYS,
  getAIConfig,
  isLocalServerReachable,
  saveAIConfig,
} from '../../utils/aiConfig';
import {
  getCurrentUser,
  requestPasswordReset,
  restoreSession,
  signIn,
  signInWithGoogle,
  signOut,
  signUp,
} from '../../lib/auth';

const { Title, Text, Paragraph } = Typography;

type SettingsProps = {
  role?: 'admin' | 'user' | 'guest';
};

export function Settings({ role = 'guest' }: SettingsProps) {
  const canConfigureAi = role === 'admin' || role === 'user';
  const MIN_LOADING_MS = 800;
  const [config, setConfig] = useState<AIConfig>({
    provider: AI_DEFAULTS.AI_PROVIDER,
    openaiApiKey: '',
    openrouterApiKey: '',
    openrouterModel: 'google/gemma-4-31b-it:free',
    localAiEnabled: false,
    localAiHost: AI_DEFAULTS.LOCAL_AI_HOST,
    selectedModel: undefined,
  });
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [isServerOnline, setIsServerOnline] = useState<boolean | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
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

        const loadedConfig = await getAIConfig();
        setConfig(loadedConfig);

        // Check server status if local AI is enabled
        if (loadedConfig.localAiEnabled) {
          checkServerStatus(loadedConfig.localAiHost);
        }
      } catch (error) {
        console.error('Failed to load AI config:', error);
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

  // Check server status when local AI is enabled
  useEffect(() => {
    if (config.localAiEnabled) {
      checkServerStatus(config.localAiHost);
    } else {
      setIsServerOnline(null);
      setAvailableModels([]);
      setConfig((prev) => ({ ...prev, selectedModel: undefined }));
    }
  }, [config.localAiEnabled, config.localAiHost]);

  // Auto-detect model if only one is available
  useEffect(() => {
    if (availableModels.length === 1 && !config.selectedModel) {
      const model = availableModels[0];
      setConfig((prev) => ({ ...prev, selectedModel: model }));
      saveAIConfig({ selectedModel: model });
    }
  }, [availableModels]);

  const checkServerStatus = async (host: string) => {
    const online = await isLMStudioServerRunning(host);
    setIsServerOnline(online);
    if (online) {
      // Auto-refresh models when server comes online
      refreshModels();
    }
  };

  const refreshModels = async () => {
    setIsRefreshing(true);
    try {
      const result = await discoverLMStudioModels(config.localAiHost);
      if (result.success) {
        const modelIds = result.models.map((m: { id: string }) => m.id);
        setAvailableModels(modelIds);
        setIsServerOnline(true);
        message.success(`Found ${modelIds.length} model(s)`);

        // Auto-select if only one model
        if (modelIds.length === 1 && !config.selectedModel) {
          const model = modelIds[0];
          setConfig((prev) => ({ ...prev, selectedModel: model }));
          saveAIConfig({ selectedModel: model });
        }
      } else {
        setIsServerOnline(false);
        setAvailableModels([]);
        message.error(`Failed to fetch models: ${result.error}`);
      }
    } catch (error) {
      setIsServerOnline(false);
      setAvailableModels([]);
      message.error('Failed to connect to LM Studio server');
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleProviderChange = async (provider: AIProvider) => {
    const newConfig = { ...config, provider };
    setConfig(newConfig);
    await saveAIConfig({ provider });

    // If switching to local, enable local AI
    if (provider === 'local') {
      await saveAIConfig({ localAiEnabled: true });
      setConfig((prev) => ({ ...prev, localAiEnabled: true }));
    }
  };

  const handleApiKeyChange = async (apiKey: string) => {
    const newConfig = { ...config, openaiApiKey: apiKey };
    setConfig(newConfig);
    await saveAIConfig({ openaiApiKey: apiKey });
  };

  const handleOpenRouterApiKeyChange = async (apiKey: string) => {
    const newConfig = { ...config, openrouterApiKey: apiKey };
    setConfig(newConfig);
    await saveAIConfig({ openrouterApiKey: apiKey });
  };

  const handleOpenRouterModelChange = async (model: string) => {
    const newConfig = { ...config, openrouterModel: model };
    setConfig(newConfig);
    await saveAIConfig({ openrouterModel: model });
  };

  const handleLocalAiToggle = async (enabled: boolean) => {
    const newConfig = { ...config, localAiEnabled: enabled };
    setConfig(newConfig);
    await saveAIConfig({ localAiEnabled: enabled });

    // Update provider based on toggle
    if (enabled) {
      await saveAIConfig({ provider: 'local' });
      setConfig((prev) => ({ ...prev, provider: 'local' }));
    } else {
      await saveAIConfig({ provider: 'openai' });
      setConfig((prev) => ({ ...prev, provider: 'openai' }));
    }
  };

  const handleHostChange = async (host: string) => {
    const newConfig = { ...config, localAiHost: host };
    setConfig(newConfig);
    await saveAIConfig({ localAiHost: host });
  };

  const handleModelChange = async (model: string) => {
    const newConfig = { ...config, selectedModel: model };
    setConfig(newConfig);
    await saveAIConfig({ selectedModel: model });
  };

  const saveApiKey = async () => {
    try {
      await saveAIConfig({ openaiApiKey: config.openaiApiKey });
      message.success('API key saved');
    } catch (e) {
      console.error('Failed to save API key:', e);
      message.error('Failed to save API key');
    }
  };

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
      {!canConfigureAi && (
        <Card bordered={false}>
          <Text type="secondary">
            Limited account: AI settings are available only for admin and user roles.
          </Text>
        </Card>
      )}
      {/* Provider Selection */}
      {canConfigureAi && (
      <Card
        title={
          <Space>
            <SettingOutlined />
            <span>AI Provider</span>
          </Space>
        }
        bordered={false}
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <div>
            <Text strong>Select AI Provider:</Text>
            <br />
            <Text type="secondary" style={{ fontSize: '12px' }}>
              Choose between OpenAI cloud API or local LM Studio
            </Text>
          </div>
          <Radio.Group
            value={config.provider}
            onChange={(e) => handleProviderChange(e.target.value)}
            style={{ width: '100%' }}
          >
            <Space direction="vertical">
              <Radio value="openai">
                <Space>
                  <ApiOutlined />
                  <span>OpenAI (Cloud)</span>
                </Space>
              </Radio>
              <Radio value="openrouter">
                <Space>
                  <ApiOutlined />
                  <span>OpenRouter (Free Models)</span>
                </Space>
              </Radio>
              <Radio value="local">
                <Space>
                  <SettingOutlined />
                  <span>Local AI (LM Studio)</span>
                </Space>
              </Radio>
            </Space>
          </Radio.Group>
        </Space>
      </Card>
      )}

      {canConfigureAi && <Divider />}

      {/* OpenRouter Configuration */}
      {config.provider === 'openrouter' && (
        <Card
          title={
            <Space>
              <ApiOutlined />
              <span>OpenRouter Configuration</span>
            </Space>
          }
          bordered={false}
        >
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <div>
              <p style={{ marginBottom: 8 }}>OpenRouter API Key:</p>
              <Input.Password
                placeholder="sk-or-..."
                value={config.openrouterApiKey}
                onChange={(e) => handleOpenRouterApiKeyChange(e.target.value)}
                style={{ marginBottom: 12 }}
              />
              <Button
                type="primary"
                onClick={async () => {
                  await saveAIConfig({ openrouterApiKey: config.openrouterApiKey });
                  message.success('API key saved');
                }}
                block
              >
                Save Configuration
              </Button>
            </div>

            <div>
              <p style={{ marginBottom: 8 }}>Select Model:</p>
              <Select
                value={config.openrouterModel}
                onChange={handleOpenRouterModelChange}
                style={{ width: '100%' }}
                placeholder="Select a model"
              >
                <Select.Option value="google/gemma-4-31b-it:free">
                  Google Gemma 4 (31B) - Free
                </Select.Option>
                <Select.Option value="google/gemma-3-27b-it:free">
                  Google Gemma 3 (27B) - Free
                </Select.Option>
                <Select.Option value="qwen/qwen-2.5-72b-instruct:free">
                  Qwen 2.5 (72B) - Free
                </Select.Option>
                <Select.Option value="meta-llama/llama-3.2-11b-vision-instruct:free">
                  Llama 3.2 (11B Vision) - Free
                </Select.Option>
                <Select.Option value="anthropic/claude-3.5-sonnet:free">
                  Claude 3.5 Sonnet - Free
                </Select.Option>
                <Select.Option value="openai/gpt-4o-mini:free">
                  GPT-4o Mini - Free
                </Select.Option>
              </Select>
            </div>

            {config.openrouterModel && (
              <div
                style={{
                  padding: '8px 12px',
                  background: '#f6ffed',
                  border: '1px solid #b7eb8f',
                  borderRadius: '4px',
                }}
              >
                <Text strong style={{ color: '#389e0d' }}>
                  Active Model:
                </Text>
                <br />
                <Text style={{ color: '#389e0d' }}>{config.openrouterModel}</Text>
              </div>
            )}

            <div style={{ fontSize: '12px', color: '#666' }}>
              <Paragraph>
                <strong>About OpenRouter:</strong>
                <ul style={{ paddingLeft: '20px', margin: '8px 0' }}>
                  <li>Free credits available for new accounts</li>
                  <li>Access to Google, Meta, Anthropic models</li>
                  <li>No setup required - just get an API key</li>
                </ul>
                Get your key at:{' '}
                <a
                  href="https://openrouter.ai/settings"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  openrouter.ai
                </a>
              </Paragraph>
            </div>
          </Space>
        </Card>
      )}

      {config.provider === 'openrouter' && <Divider />}

      {/* OpenAI Configuration */}
      {canConfigureAi && config.provider === 'openai' && (
        <Card
          title={
            <Space>
              <ApiOutlined />
              <span>OpenAI Configuration</span>
            </Space>
          }
          bordered={false}
        >
          <div style={{ marginBottom: 16 }}>
            <p style={{ marginBottom: 8 }}>OpenAI API Key:</p>
            <Input.Password
              placeholder="sk-..."
              value={config.openaiApiKey}
              onChange={(e) => handleApiKeyChange(e.target.value)}
              style={{ marginBottom: 12 }}
            />
            <Button type="primary" onClick={saveApiKey} block>
              Save Configuration
            </Button>
          </div>
          <div style={{ fontSize: '12px', color: '#666' }}>
            <p>
              The API key is stored locally in your browser and used to
              communicate directly with OpenAI API for dark pattern analysis.
            </p>
          </div>
        </Card>
      )}

      {/* Local AI Configuration */}
      {canConfigureAi && config.provider === 'local' && (
        <Card
          title={
            <Space>
              <SettingOutlined />
              <span>Local AI (LM Studio)</span>
            </Space>
          }
          bordered={false}
        >
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            {/* Server Host */}
            <div>
              <p style={{ marginBottom: 8 }}>LM Studio Server Host:</p>
              <Input
                placeholder="http://localhost:1234"
                value={config.localAiHost}
                onChange={(e) => handleHostChange(e.target.value)}
                onBlur={() => saveAIConfig({ localAiHost: config.localAiHost })}
              />
            </div>

            {/* Server Status */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '8px 12px',
                background: '#f5f5f5',
                borderRadius: '4px',
              }}
            >
              <Text strong>Server Status:</Text>
              {isServerOnline === null ? (
                <Tag color="default">Checking...</Tag>
              ) : isServerOnline ? (
                <Tag icon={<CheckCircleOutlined />} color="success">
                  Online
                </Tag>
              ) : (
                <Tag icon={<CloseCircleOutlined />} color="error">
                  ❌ Local Server Offline
                </Tag>
              )}
            </div>

            {/* Refresh Models Button */}
            <Button
              icon={<ReloadOutlined />}
              onClick={refreshModels}
              loading={isRefreshing}
              disabled={!isServerOnline}
              block
            >
              Refresh Models
            </Button>

            {/* Model Selection Dropdown */}
            {availableModels.length > 0 && (
              <div>
                <p style={{ marginBottom: 8 }}>Select Model:</p>
                <Select
                  value={config.selectedModel}
                  onChange={handleModelChange}
                  style={{ width: '100%' }}
                  placeholder="Select a model"
                  loading={isRefreshing}
                >
                  {availableModels.map((model) => (
                    <Select.Option key={model} value={model}>
                      {model}
                    </Select.Option>
                  ))}
                </Select>
              </div>
            )}

            {/* Selected Model Info */}
            {config.selectedModel && (
              <div
                style={{
                  padding: '8px 12px',
                  background: '#f6ffed',
                  border: '1px solid #b7eb8f',
                  borderRadius: '4px',
                }}
              >
                <Text strong style={{ color: '#389e0d' }}>
                  Active Model:
                </Text>
                <br />
                <Text style={{ color: '#389e0d' }}>{config.selectedModel}</Text>
              </div>
            )}

            {/* Instructions */}
            <div style={{ fontSize: '12px', color: '#666' }}>
              <Paragraph>
                <strong>Instructions:</strong>
                <ol style={{ paddingLeft: '20px', margin: '8px 0' }}>
                  <li>Start LM Studio on your computer</li>
                  <li>Load a model in LM Studio</li>
                  <li>
                    Enable the server in LM Studio (default: localhost:1234)
                  </li>
                  <li>Click "Refresh Models" to discover available models</li>
                  <li>Select a model from the dropdown</li>
                </ol>
              </Paragraph>
            </div>
          </Space>
        </Card>
      )}
    </Space>
  );
}
