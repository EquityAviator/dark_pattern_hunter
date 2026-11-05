/**
 * Settings → AI model → Journey mode model.
 *
 * Journey mode's navigator needs tool calling; the detection model (often a
 * vision model) may not have it. This section lets the navigator use the
 * active model ("Same as above") or its own provider + model, chosen from
 * providers whose model list is already loaded. Stored as `roles.navigator`.
 */

import { useEffect, useMemo, useState } from 'react';
import { Alert, Segmented, Select, Space, Typography } from 'antd';
import { CompassOutlined } from '@ant-design/icons';
import {
  type AISettings,
  PROVIDERS,
  assessAISettings,
  customToSpec,
  effectiveModelInfo,
  getProviderSpec,
  withRoleModel,
} from '@darkpatternhunter/configuration';
import { capabilityTags } from './ModelOption';
import { ModelPicker } from './ModelPicker';

const { Text } = Typography;

export function JourneyModelSection({
  settings,
  onChange,
}: {
  settings: AISettings;
  onChange: (next: AISettings) => void;
}) {
  const nav = settings.roles?.navigator;
  const [separate, setSeparate] = useState(!!nav);
  const [providerId, setProviderId] = useState<string | undefined>(nav?.providerId);
  useEffect(() => {
    setSeparate(!!nav);
    if (nav) setProviderId(nav.providerId);
  }, [nav?.providerId, nav?.modelId]);

  /** Providers that are set up (key saved or local) and have a model list loaded. */
  const providerOptions = useMemo(() => {
    const all = [...PROVIDERS, ...settings.customProviders.map(customToSpec)];
    return all
      .filter((spec) => {
        const p = settings.providers[spec.id];
        return (p?.models?.length ?? 0) > 0 && (!spec.keyRequired || !!p?.apiKey);
      })
      .map((spec) => ({ value: spec.id, label: `${spec.name}${spec.kind === 'local' ? ' (local)' : ''}` }));
  }, [settings.providers, settings.customProviders]);

  // Tool-capable models first; models known to lack tools are left out.
  const models = useMemo(() => {
    const list = providerId ? (settings.providers[providerId]?.models ?? []) : [];
    return list
      .map((m) => effectiveModelInfo(settings, { providerId: providerId!, modelId: m.id }))
      .filter((m) => m.tools !== false)
      .sort((a, b) => Number(b.tools === true) - Number(a.tools === true));
  }, [settings, providerId]);

  const sameAssessment = assessAISettings(settings);
  const navAssessment = nav ? assessAISettings(settings, 'navigator') : undefined;

  const useSame = () => {
    setSeparate(false);
    if (nav) onChange(withRoleModel(settings, 'navigator', undefined));
  };

  return (
    <div style={{ marginTop: 18, borderTop: '1px solid #f0f0f0', paddingTop: 14 }}>
      <Space style={{ marginBottom: 8 }}>
        <CompassOutlined />
        <Text strong>Journey mode model</Text>
      </Space>
      <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 10 }}>
        The Journey agent clicks through pages with tool calls. Use the model above, or a separate tool-capable
        model to navigate while the model above checks the screenshots.
      </Text>
      <Segmented
        block
        value={separate ? 'separate' : 'same'}
        onChange={(v) => (v === 'same' ? useSame() : setSeparate(true))}
        options={[
          { value: 'same', label: 'Same as above' },
          { value: 'separate', label: 'Separate model' },
        ]}
        style={{ marginBottom: 12 }}
      />

      {!separate && sameAssessment.configured && !sameAssessment.canUseTools && (
        <Alert
          type="warning"
          showIcon
          style={{ fontSize: 12 }}
          message="The model above has no tool calling, so Journey mode cannot use it. Choose a separate Journey model."
        />
      )}

      {separate && (
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          {providerOptions.length ? (
            <Select
              style={{ width: '100%' }}
              placeholder="Provider"
              value={providerId}
              options={providerOptions}
              onChange={(v: string) => setProviderId(v)}
            />
          ) : (
            <Alert
              type="info"
              showIcon
              style={{ fontSize: 12 }}
              message="Load a provider's model list above first (choose the provider and press “Show available models”); it then appears here."
            />
          )}
          {providerId && (
            <ModelPicker
              models={models}
              value={nav?.providerId === providerId ? nav.modelId : ''}
              noList={false}
              loading={false}
              onLoad={() => undefined}
              onChoose={(modelId) => onChange(withRoleModel(settings, 'navigator', { providerId, modelId }))}
            />
          )}
          {nav && navAssessment && (
            <Alert
              type={navAssessment.configured && navAssessment.canUseTools ? 'success' : 'warning'}
              showIcon
              style={{ fontSize: 12 }}
              message={
                <span>
                  Journey navigates with <b>{getProviderSpec(nav.providerId, settings.customProviders)?.name ?? nav.providerId}</b> ·{' '}
                  {nav.modelId} {navAssessment.model && capabilityTags(navAssessment.model)}
                </span>
              }
              description={navAssessment.configured ? undefined : navAssessment.reason}
            />
          )}
        </Space>
      )}
    </div>
  );
}
