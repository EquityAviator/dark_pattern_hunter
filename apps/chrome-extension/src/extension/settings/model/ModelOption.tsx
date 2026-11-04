/** Model list entry and capability tags for the AI model settings. */

import { Tag, Typography } from 'antd';
import type { ModelInfo } from '@darkpatternhunter/configuration';

const { Text } = Typography;

function formatContext(tokens: number): string {
  return tokens >= 1000 ? `${Math.round(tokens / 1024)}K` : String(tokens);
}

/** Tags for what a model can do (unknown capabilities are simply not shown). */
export function capabilityTags(m: Partial<ModelInfo>) {
  return (
    <>
      {m.vision === true && <Tag color="purple" style={{ fontSize: 10, marginInlineEnd: 2 }}>vision</Tag>}
      {m.vision === false && <Tag style={{ fontSize: 10, marginInlineEnd: 2 }}>text only</Tag>}
      {m.tools === true && <Tag color="blue" style={{ fontSize: 10, marginInlineEnd: 2 }}>tools</Tag>}
      {m.reasoning && <Tag color="gold" style={{ fontSize: 10, marginInlineEnd: 2 }}>reasoning</Tag>}
      {m.contextTokens ? (
        <Tag style={{ fontSize: 10, marginInlineEnd: 2 }}>{formatContext(m.contextTokens)} ctx</Tag>
      ) : m.maxContextTokens ? (
        <Tag style={{ fontSize: 10, marginInlineEnd: 2 }}>up to {formatContext(m.maxContextTokens)}</Tag>
      ) : null}
      {m.free && <Tag color="green" style={{ fontSize: 10, marginInlineEnd: 2 }}>free</Tag>}
      {m.loaded && <Tag color="cyan" style={{ fontSize: 10, marginInlineEnd: 2 }}>loaded</Tag>}
    </>
  );
}

export function ModelOption({ model }: { model: ModelInfo }) {
  return (
    <div style={{ padding: '2px 0', lineHeight: 1.3 }}>
      <Text style={{ fontSize: 12, display: 'block' }} ellipsis title={model.label ?? model.id}>
        {model.id}
      </Text>
      <div style={{ marginTop: 2, whiteSpace: 'normal' }}>{capabilityTags(model)}</div>
    </div>
  );
}
