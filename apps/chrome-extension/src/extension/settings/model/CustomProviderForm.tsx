/**
 * "Other" provider: a relay, gateway, self-hosted or any OpenAI- or
 * Anthropic-compatible endpoint. Saved providers appear in the provider list
 * like built-in ones (with their own key, model list and overrides).
 */

import { useState } from 'react';
import { Button, Input, Select, Typography } from 'antd';
import { SaveOutlined } from '@ant-design/icons';
import {
  type CustomProviderDef,
  type ProviderKind,
  type ProviderProtocol,
  validateBaseUrl,
  validateProviderId,
} from '@darkpatternhunter/configuration';

const { Text } = Typography;

function Label({ children, required }: { children: string; required?: boolean }) {
  return (
    <Text style={{ fontSize: 11, letterSpacing: 0.5, textTransform: 'uppercase', color: '#8c8c8c' }}>
      {children}
      {required && <span style={{ color: '#ff4d4f' }}> *</span>}
    </Text>
  );
}

function Hint({ children, error }: { children: string; error?: boolean }) {
  return (
    <Text type={error ? 'danger' : 'secondary'} style={{ fontSize: 11, display: 'block', margin: '4px 0 12px' }}>
      {children}
    </Text>
  );
}

export function CustomProviderForm({
  kind,
  onSave,
}: {
  kind: ProviderKind;
  onSave: (def: CustomProviderDef, apiKey: string) => void;
}) {
  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [protocol, setProtocol] = useState<ProviderProtocol>('openai');
  const [baseUrl, setBaseUrl] = useState(kind === 'local' ? 'http://localhost:8080/v1' : '');
  const [apiKey, setApiKey] = useState('');
  const [touched, setTouched] = useState(false);

  const idError = validateProviderId(id);
  const urlError = validateBaseUrl(baseUrl);
  const keyError = kind === 'cloud' && !apiKey.trim() ? 'API key is required.' : null;
  const valid = !idError && !urlError && !keyError;

  return (
    <div>
      <Label required>Provider ID</Label>
      <Input value={id} placeholder={kind === 'local' ? 'my-server' : 'acme-gateway'} onChange={(e) => setId(e.target.value.trim())} />
      <Hint error={touched && !!idError}>
        {touched && idError ? idError : 'Lowercase identifier, starting with a letter, that names this provider.'}
      </Hint>

      <Label>Display name</Label>
      <Input value={name} placeholder="Acme Gateway" onChange={(e) => setName(e.target.value)} />
      <Hint>Shown in the provider list.</Hint>

      <Label required>API protocol</Label>
      <Select
        style={{ width: '100%' }}
        value={protocol}
        onChange={setProtocol}
        options={[
          { value: 'openai', label: 'OpenAI Chat Completions' },
          { value: 'anthropic', label: 'Anthropic Messages' },
        ]}
      />
      <Hint>
        {protocol === 'openai'
          ? 'Posts to {base}/chat/completions. Most vendors and local servers support this.'
          : 'Posts to {base}/messages with x-api-key. For Anthropic-compatible gateways.'}
      </Hint>

      <Label required>Base URL</Label>
      <Input
        value={baseUrl}
        placeholder="https://gateway.example.com/v1"
        onChange={(e) => setBaseUrl(e.target.value)}
        style={{ fontFamily: 'monospace', fontSize: 12 }}
      />
      <Hint error={touched && !!urlError}>{touched && urlError ? urlError : 'Models are listed from {base}/models.'}</Hint>

      <Label required={kind === 'cloud'}>API key</Label>
      <Input.Password value={apiKey} onChange={(e) => setApiKey(e.target.value)} autoComplete="off" placeholder={kind === 'local' ? 'optional' : ''} />
      <Hint error={touched && !!keyError}>{touched && keyError ? keyError : 'Stored only in this browser.'}</Hint>

      <Button
        type="primary"
        icon={<SaveOutlined />}
        onClick={() => {
          setTouched(true);
          if (!valid) return;
          onSave(
            { id, name: name.trim() || id, kind, protocol, baseUrl: baseUrl.trim(), keyRequired: kind === 'cloud' },
            apiKey.trim(),
          );
        }}
      >
        Save provider
      </Button>
    </div>
  );
}
