/**
 * Model picker: a dropdown of the provider's listed models (with their
 * capability tags). Long lists get a search box inside the open list, so
 * the closed field stays a plain picker. Typing an id is a fallback, for
 * providers without a model list or models the list does not show.
 */

import { useEffect, useMemo, useState } from 'react';
import { Button, Divider, Empty, Input, Select, Space, Typography } from 'antd';
import { EditOutlined, ReloadOutlined, SearchOutlined, UnorderedListOutlined } from '@ant-design/icons';
import type { ModelInfo } from '@darkpatternhunter/configuration';
import { ModelOption } from './ModelOption';

const { Text } = Typography;

/** Lists longer than this get a search box at the top of the open list. */
const SEARCH_THRESHOLD = 10;

export interface ModelPickerProps {
  models: readonly ModelInfo[];
  value: string;
  /** The provider has no model-list endpoint: only manual entry is possible. */
  noList: boolean;
  loading: boolean;
  onLoad: () => void;
  onChoose: (modelId: string) => void;
}

export function ModelPicker({ models, value, noList, loading, onLoad, onChoose }: ModelPickerProps) {
  const [manual, setManual] = useState(noList);
  const [draft, setDraft] = useState(value);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => setManual(noList), [noList]);
  useEffect(() => setDraft(value), [value]);
  useEffect(() => {
    if (!open) setSearch('');
  }, [open]);

  const options = useMemo(() => {
    const q = search.trim().toLowerCase();
    const shown = q ? models.filter((m) => `${m.id} ${m.label ?? ''}`.toLowerCase().includes(q)) : models;
    // Keep the chosen model visible even when it is not in the list (typed, or listed earlier).
    const list =
      value && !models.some((m) => m.id === value) && !q
        ? [{ id: value, source: 'none' } as ModelInfo, ...shown]
        : shown;
    return list.map((m) => ({ value: m.id, label: <ModelOption model={m} /> }));
  }, [models, search, value]);

  if (manual) {
    const commit = () => draft.trim() && draft.trim() !== value && onChoose(draft.trim());
    return (
      <Space direction="vertical" size={4} style={{ width: '100%' }}>
        <Space.Compact style={{ width: '100%' }}>
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onPressEnter={commit}
            placeholder="Model id, e.g. gpt-4o-mini or qwen3.5:9b"
            style={{ fontFamily: 'monospace', fontSize: 12 }}
          />
          <Button type="primary" disabled={!draft.trim() || draft.trim() === value} onClick={commit}>
            Use
          </Button>
        </Space.Compact>
        {!noList && (
          <Button type="link" size="small" icon={<UnorderedListOutlined />} style={{ padding: 0 }} onClick={() => setManual(false)}>
            Pick from the model list
          </Button>
        )}
      </Space>
    );
  }

  return (
    <Space direction="vertical" size={4} style={{ width: '100%' }}>
      <Select
        style={{ width: '100%' }}
        open={open}
        onDropdownVisibleChange={setOpen}
        value={value || undefined}
        placeholder={models.length ? `Select a model (${models.length})` : 'Load the model list first'}
        loading={loading}
        listHeight={320}
        options={options}
        labelRender={({ value: v }) => <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{String(v)}</span>}
        onChange={(v: string) => onChoose(v)}
        notFoundContent={
          models.length ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No model matches" />
          ) : (
            <div style={{ padding: 12, textAlign: 'center' }}>
              <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>
                No models listed yet.
              </Text>
              <Button
                size="small"
                type="primary"
                icon={<ReloadOutlined />}
                loading={loading}
                onClick={() => {
                  setOpen(false);
                  onLoad();
                }}
              >
                Show available models
              </Button>
            </div>
          )
        }
        popupRender={(menu) => (
          <>
            {models.length > SEARCH_THRESHOLD && (
              <div style={{ padding: '4px 8px 8px' }}>
                <Input
                  size="small"
                  allowClear
                  autoFocus
                  prefix={<SearchOutlined />}
                  placeholder={`Search ${models.length} models`}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  // Keep typing inside the box (Select would treat keys as list navigation).
                  onKeyDown={(e) => e.stopPropagation()}
                />
              </div>
            )}
            {menu}
            <Divider style={{ margin: '4px 0' }} />
            <Button
              type="text"
              size="small"
              block
              icon={<EditOutlined />}
              style={{ textAlign: 'left', fontSize: 12 }}
              onClick={() => {
                setOpen(false);
                setManual(true);
              }}
            >
              Model not listed? Enter its id
            </Button>
          </>
        )}
      />
    </Space>
  );
}
