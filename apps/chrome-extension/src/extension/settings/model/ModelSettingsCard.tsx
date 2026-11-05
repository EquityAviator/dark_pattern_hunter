/**
 * Settings → AI model.
 *
 * Cloud AI / Local AI → provider (built-in list, saved custom providers, or
 * "Other") → base URL + API key → "Show available models" → model with its
 * capabilities. Everything reads the provider registry and the v2 settings
 * record (@darkpatternhunter/configuration); model lists, connection tests
 * and local-server detection go through model discovery
 * (@darkpatternhunter/inference). Changes are saved as they are made.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Input,
  Segmented,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd';
import {
  ApiOutlined,
  CloudOutlined,
  DeleteOutlined,
  DesktopOutlined,
  ReloadOutlined,
  SearchOutlined,
  ThunderboltOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import {
  type AISettings,
  type CustomProviderDef,
  type ModelInfo,
  type ProviderKind,
  type ProviderRegion,
  type ProviderSpec,
  EMPTY_AI_SETTINGS,
  OTHER_CLOUD_ID,
  OTHER_LOCAL_ID,
  PROVIDERS,
  customToSpec,
  effectiveModelInfo,
  getProviderSpec,
  loadAISettings,
  providerBaseUrl,
  saveAISettings,
  withActiveModel,
  withCustomProvider,
  withModelOverride,
  withProvider,
  withoutCustomProvider,
} from '@darkpatternhunter/configuration';
import { DiscoveryError, detectLocalServers, listModels, probeProvider } from '@darkpatternhunter/inference';
import { CustomProviderForm } from './CustomProviderForm';
import { capabilityTags } from './ModelOption';
import { JourneyModelSection } from './JourneyModelSection';
import { ModelPicker } from './ModelPicker';

const { Text } = Typography;

const REGION_LABEL: Record<ProviderRegion, string> = {
  global: 'Global',
  china: 'China',
  aggregator: 'Aggregators & inference clouds',
  local: 'Local servers',
};

function Field({ label, required, children, hint }: { label: string; required?: boolean; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <Text style={{ fontSize: 11, letterSpacing: 0.5, textTransform: 'uppercase', color: '#8c8c8c' }}>
        {label}
        {required && <span style={{ color: '#ff4d4f' }}> *</span>}
      </Text>
      <div style={{ marginTop: 4 }}>{children}</div>
      {hint && (
        <Text type="secondary" style={{ fontSize: 11, display: 'block', marginTop: 4 }}>
          {hint}
        </Text>
      )}
    </div>
  );
}

type Status = { type: 'success' | 'error' | 'info' | 'warning'; text: string; help?: string } | null;

function errorStatus(error: unknown): Status {
  if (error instanceof DiscoveryError) return { type: error.kind === 'no-model-list' ? 'info' : 'error', text: error.message, help: error.help };
  return { type: 'error', text: error instanceof Error ? error.message : String(error) };
}

export function ModelSettingsCard() {
  const [settings, setSettings] = useState<AISettings>(EMPTY_AI_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [mode, setMode] = useState<ProviderKind>('cloud');
  /** Provider shown in the form (may differ from the active one until a model is chosen). */
  const [providerId, setProviderId] = useState<string>('openai');
  const [keyDraft, setKeyDraft] = useState('');
  const [urlDraft, setUrlDraft] = useState('');
  const [modelDraft, setModelDraft] = useState('');
  const [busy, setBusy] = useState<'models' | 'test' | 'detect' | null>(null);
  const [status, setStatus] = useState<Status>(null);
  const [detected, setDetected] = useState<Awaited<ReturnType<typeof detectLocalServers>> | null>(null);
  /** Provider whose model list should load once its drafts are in place. */
  const [autoLoadFor, setAutoLoadFor] = useState<string | null>(null);

  // ── load ──
  useEffect(() => {
    void loadAISettings().then((s) => {
      setSettings(s);
      const kind = s.mode;
      setMode(kind);
      setProviderId(s.active?.providerId ?? (kind === 'local' ? 'lmstudio' : 'openai'));
      setLoaded(true);
    });
  }, []);

  const isOther = providerId === OTHER_CLOUD_ID || providerId === OTHER_LOCAL_ID;
  const spec: ProviderSpec | undefined = isOther ? undefined : getProviderSpec(providerId, settings.customProviders);
  const p = spec ? settings.providers[spec.id] : undefined;
  const models = p?.models ?? [];
  const active = settings.active;

  // Sync drafts when the provider changes.
  useEffect(() => {
    if (!spec) return;
    setKeyDraft(settings.providers[spec.id]?.apiKey ?? '');
    setUrlDraft(providerBaseUrl(settings, spec));
    // Only the active model counts as chosen; another provider starts with an empty picker.
    setModelDraft(active?.providerId === spec.id ? active.modelId : '');
    setStatus(null);
    if (loaded) setAutoLoadFor(spec.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [providerId, loaded]);

  const persist = async (next: AISettings) => {
    setSettings(next);
    await saveAISettings(next);
  };

  // ── provider list ──
  const providerOptions = useMemo(() => {
    const builtIn = PROVIDERS.filter((x) => x.kind === mode);
    const custom = settings.customProviders.filter((c) => c.kind === mode).map(customToSpec);
    const groups: { label: string; options: { value: string; label: string }[] }[] = [];
    const regions: ProviderRegion[] = mode === 'local' ? ['local'] : ['global', 'china', 'aggregator'];
    for (const r of regions) {
      const opts = builtIn.filter((x) => x.region === r).map((x) => ({ value: x.id, label: x.name }));
      if (opts.length) groups.push({ label: REGION_LABEL[r], options: opts });
    }
    if (custom.length) groups.push({ label: 'Your providers', options: custom.map((c) => ({ value: c.id, label: `${c.name} (custom)` })) });
    groups.push({
      label: 'Other',
      options: [
        mode === 'cloud'
          ? { value: OTHER_CLOUD_ID, label: 'Other (relay, gateway or any OpenAI / Anthropic-compatible API)…' }
          : { value: OTHER_LOCAL_ID, label: 'Other local server…' },
      ],
    });
    return groups;
  }, [mode, settings.customProviders]);

  const switchMode = (next: ProviderKind) => {
    setMode(next);
    setDetected(null);
    // Back to the last provider of that kind (active one, else a sensible default).
    const lastOfKind =
      active && getProviderSpec(active.providerId, settings.customProviders)?.kind === next
        ? active.providerId
        : next === 'local'
          ? 'lmstudio'
          : 'openai';
    setProviderId(lastOfKind);
  };

  // ── field saves ──
  const saveKey = async () => {
    if (!spec || keyDraft === (p?.apiKey ?? '')) return;
    // A newly entered key loads the model list (that also saves the key).
    if (!models.length && canListNow(keyDraft)) return void showModels();
    await persist(withProvider(settings, spec.id, { apiKey: keyDraft.trim() || undefined }));
  };
  const saveUrl = async (value = urlDraft) => {
    if (!spec) return;
    const v = value.trim();
    await persist(withProvider(settings, spec.id, { baseUrl: v && v !== spec.baseUrl ? v : undefined }));
  };
  const chooseModel = async (modelId: string) => {
    if (!spec || !modelId.trim()) return;
    setModelDraft(modelId);
    await persist(withActiveModel(settings, spec.id, modelId.trim()));
    message.success(`Using ${spec.name} · ${modelId}`);
  };

  /** Current form values as a discovery target (saving key / URL first). */
  const target = async () => {
    if (!spec) throw new Error('Choose a provider first.');
    let s = settings;
    if (keyDraft !== (p?.apiKey ?? '')) s = withProvider(s, spec.id, { apiKey: keyDraft.trim() || undefined });
    const url = urlDraft.trim();
    s = withProvider(s, spec.id, { baseUrl: url && url !== spec.baseUrl ? url : undefined });
    await persist(s);
    return { spec, baseUrl: providerBaseUrl(s, spec), apiKey: s.providers[spec.id]?.apiKey, settings: s };
  };

  const showModels = async () => {
    setBusy('models');
    setStatus(null);
    try {
      const t = await target();
      const list = await listModels(t);
      await persist(withProvider(t.settings, t.spec.id, { models: list, modelsFetchedAt: Date.now() }));
      const vision = list.filter((m) => m.vision).length;
      setStatus({ type: 'success', text: `${list.length} models · ${vision} with vision` });
    } catch (error) {
      setStatus(errorStatus(error));
    } finally {
      setBusy(null);
    }
  };

  /** Can the list be fetched without the user doing anything more? */
  const canListNow = (key: string) =>
    !!spec && spec.discovery !== 'none' && (!spec.keyRequired || !!key.trim());

  // Opening a provider with no cached list loads it straight away (local servers,
  // or cloud providers whose key is already saved). It is set in the same batch
  // as the drafts, so this runs with that provider's URL and key in place.
  useEffect(() => {
    if (!autoLoadFor) return;
    setAutoLoadFor(null);
    if (spec?.id === autoLoadFor && !models.length && canListNow(keyDraft)) void showModels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoLoadFor]);

  const testConnection = async () => {
    setBusy('test');
    try {
      const t = await target();
      const r = await probeProvider(t);
      setStatus(
        r.ok
          ? { type: 'success', text: `Connected · ${r.modelCount ?? '?'} models · ${(r.latencyMs / 1000).toFixed(1)} s` }
          : errorStatus(r.error),
      );
    } catch (error) {
      setStatus(errorStatus(error));
    } finally {
      setBusy(null);
    }
  };

  const detect = async () => {
    setBusy('detect');
    try {
      setDetected(await detectLocalServers());
    } finally {
      setBusy(null);
    }
  };

  const saveCustom = async (def: CustomProviderDef, apiKey: string) => {
    let s = withCustomProvider(settings, def);
    if (apiKey) s = withProvider(s, def.id, { apiKey });
    await persist(s);
    setProviderId(def.id);
    message.success(`Saved ${def.name || def.id}`);
  };

  const deleteCustom = async () => {
    if (!spec?.custom) return;
    await persist(withoutCustomProvider(settings, spec.id));
    setProviderId(mode === 'local' ? 'lmstudio' : 'openai');
  };

  // ── selected model capabilities ──
  const selected: (ModelInfo & { vlMode?: string }) | undefined =
    spec && modelDraft ? effectiveModelInfo(settings, { providerId: spec.id, modelId: modelDraft }) : undefined;
  const override = spec && modelDraft ? p?.overrides?.[modelDraft] : undefined;
  const setOverride = async (field: 'vision' | 'tools', value: 'auto' | 'yes' | 'no') => {
    if (!spec || !modelDraft) return;
    await persist(withModelOverride(settings, spec.id, modelDraft, { [field]: value === 'auto' ? undefined : value === 'yes' }));
  };
  const triState = (v: boolean | undefined) => (v === undefined ? 'auto' : v ? 'yes' : 'no');

  if (!loaded) return null;
  const activeSpec = active ? getProviderSpec(active.providerId, settings.customProviders) : undefined;

  return (
    <Card
      bordered={false}
      title={
        <Space>
          <ApiOutlined />
          <span>AI model</span>
        </Space>
      }
    >
      <Alert
        style={{ marginBottom: 16 }}
        type={active && activeSpec ? 'success' : 'warning'}
        showIcon
        message={
          active && activeSpec ? (
            <span>
              Active: <b>{activeSpec.name}</b> · {active.modelId}{' '}
              {capabilityTags(effectiveModelInfo(settings, active))}
            </span>
          ) : (
            'No model selected yet — choose a provider, show its models and pick one.'
          )
        }
        description={
          active
            ? settings.roles?.navigator
              ? "Used by Live Guard, Dataset Collection and Journey mode's screenshot checks (Journey navigates with its own model, below)."
              : 'Used by Live Guard, Dataset Collection and Journey mode.'
            : undefined
        }
      />

      <Segmented<ProviderKind>
        block
        value={mode}
        onChange={switchMode}
        style={{ marginBottom: 16 }}
        options={[
          { value: 'cloud', label: <span><CloudOutlined /> Cloud AI</span> },
          { value: 'local', label: <span><DesktopOutlined /> Local AI</span> },
        ]}
      />

      <Field label="Provider" hint={spec?.hint}>
        <Select
          style={{ width: '100%' }}
          listHeight={360}
          value={providerId}
          onChange={(v) => {
            setProviderId(v);
            setDetected(null);
          }}
          options={providerOptions}
        />
      </Field>

      {mode === 'local' && (
        <Space direction="vertical" style={{ width: '100%', marginBottom: 14 }} size={6}>
          <Button size="small" icon={<SearchOutlined />} loading={busy === 'detect'} onClick={() => void detect()}>
            Detect running servers
          </Button>
          {detected && (
            detected.length ? (
              <Space wrap size={4}>
                {detected.map((d) => (
                  <Tag
                    key={d.spec.id}
                    color={d.blocked ? 'orange' : 'green'}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setProviderId(d.spec.id)}
                  >
                    {d.spec.name} · {d.baseUrl.replace(/^https?:\/\//, '').replace(/\/v1$/, '')}
                    {d.blocked ? ' · refuses extension' : d.modelCount ? ` · ${d.modelCount} models` : ''}
                  </Tag>
                ))}
              </Space>
            ) : (
              <Text type="secondary" style={{ fontSize: 12 }}>
                No local server answered on the default ports. Start one, or choose it and set its address.
              </Text>
            )
          )}
        </Space>
      )}

      {isOther ? (
        <CustomProviderForm kind={mode} onSave={(def, key) => void saveCustom(def, key)} />
      ) : (
        spec && (
          <>
            <Field
              label="Base URL"
              required
              hint={spec.custom ? 'Your provider.' : `Default: ${spec.baseUrl}`}
            >
              <Input
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                onBlur={() => void saveUrl()}
                style={{ fontFamily: 'monospace', fontSize: 12 }}
                suffix={
                  !spec.custom && urlDraft !== spec.baseUrl ? (
                    <Tooltip title="Reset to default">
                      <UndoOutlined
                        onClick={() => {
                          setUrlDraft(spec.baseUrl);
                          void saveUrl(spec.baseUrl);
                        }}
                      />
                    </Tooltip>
                  ) : null
                }
              />
            </Field>

            {(spec.keyRequired || spec.kind === 'local') && (
              <Field
                label="API key"
                required={spec.keyRequired}
                hint={
                  spec.kind === 'local' && !spec.keyRequired
                    ? 'Only if the server was started with an API key.'
                    : spec.docsUrl && (
                        <a href={spec.docsUrl} target="_blank" rel="noopener noreferrer">
                          Get a {spec.name} key ↗
                        </a>
                      )
                }
              >
                <Input.Password
                  value={keyDraft}
                  placeholder={spec.keyPlaceholder ?? (spec.kind === 'local' ? 'optional' : '')}
                  onChange={(e) => setKeyDraft(e.target.value)}
                  onBlur={() => void saveKey()}
                  autoComplete="off"
                />
              </Field>
            )}

            {spec.kind === 'local' && spec.setupHelp && (
              <Alert type="info" showIcon style={{ marginBottom: 14, fontSize: 12 }} message={spec.setupHelp} />
            )}

            <Space wrap style={{ marginBottom: 14 }}>
              <Button
                type="primary"
                icon={<ReloadOutlined />}
                loading={busy === 'models'}
                disabled={spec.discovery === 'none'}
                onClick={() => void showModels()}
              >
                Show available models
              </Button>
              <Button icon={<ThunderboltOutlined />} loading={busy === 'test'} onClick={() => void testConnection()}>
                Test connection
              </Button>
              {spec.custom && (
                <Button danger icon={<DeleteOutlined />} onClick={() => void deleteCustom()}>
                  Remove provider
                </Button>
              )}
            </Space>

            {status && (
              <Alert
                type={status.type}
                showIcon
                style={{ marginBottom: 14, fontSize: 12, whiteSpace: 'pre-wrap' }}
                message={status.text}
                description={status.help}
              />
            )}

            <Field
              label="Model"
              required
              hint={
                models.length
                  ? `${models.length} models${p?.modelsFetchedAt ? ` · listed ${new Date(p.modelsFetchedAt).toLocaleString()}` : ''}`
                  : spec.discovery === 'none'
                    ? `${spec.name} has no model list — enter the model id from its docs.`
                    : spec.keyRequired && !keyDraft.trim()
                      ? 'Enter your API key, then the model list loads.'
                      : 'Press “Show available models” to load the list.'
              }
            >
              <ModelPicker
                models={models}
                value={modelDraft}
                noList={spec.discovery === 'none'}
                loading={busy === 'models'}
                onLoad={() => void showModels()}
                onChoose={(id) => void chooseModel(id)}
              />
            </Field>

            {selected && (
              <div style={{ background: '#fafafa', borderRadius: 8, padding: 10 }}>
                <Space direction="vertical" size={6} style={{ width: '100%' }}>
                  <Space wrap size={4}>
                    {capabilityTags(selected)}
                    {selected.source === 'hint' && <Text type="secondary" style={{ fontSize: 11 }}>(from model-name hints)</Text>}
                    {selected.source === 'none' && <Text type="secondary" style={{ fontSize: 11 }}>(capabilities unknown)</Text>}
                  </Space>
                  <Space wrap size={12}>
                    <span>
                      <Text style={{ fontSize: 12 }}>Accepts images </Text>
                      <Segmented
                        size="small"
                        value={triState(override?.vision)}
                        onChange={(v) => void setOverride('vision', v as 'auto' | 'yes' | 'no')}
                        options={['auto', 'yes', 'no']}
                      />
                    </span>
                    <span>
                      <Text style={{ fontSize: 12 }}>Tool calling </Text>
                      <Segmented
                        size="small"
                        value={triState(override?.tools)}
                        onChange={(v) => void setOverride('tools', v as 'auto' | 'yes' | 'no')}
                        options={['auto', 'yes', 'no']}
                      />
                    </span>
                  </Space>
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    Screenshot detection needs images; Journey mode needs tool calling. “auto” uses what the provider reports.
                  </Text>
                </Space>
              </div>
            )}
          </>
        )
      )}

      <JourneyModelSection settings={settings} onChange={(next) => void persist(next)} />
    </Card>
  );
}
