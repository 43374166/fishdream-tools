import React, { useEffect, useMemo, useState } from 'react';
import {
  Button,
  Modal,
  SideSheet,
  Tag,
  TextArea,
  Toast,
  Typography,
} from '@douyinfe/semi-ui';
import {
  IconChecklistStroked,
  IconEdit,
  IconFile,
  IconShrink,
  IconStar,
  IconText,
} from '@douyinfe/semi-icons';
import { assistMarkdown } from '@/api/MarkdownAI';
import MarkdownView from '@/components/AI/MarkdownView';
import { AiEntitlementHint } from '@/components/MembershipEntitlement';
import { useLoginGuard } from '@/hooks/useLoginGuard';
import './markdown-ai.scss';

const { Text } = Typography;

interface MarkdownAIAssistantProps {
  target: Api.MarkdownAI.Target;
  markdown: string;
  onApply: (markdown: string) => void;
}

const MODES: Array<{
  value: Api.MarkdownAI.Mode;
  label: string;
  description: string;
  icon: React.ReactNode;
}> = [
  {
    value: 'generate',
    label: 'AI 帮我写',
    description: '输入主题或简单想法，生成完整 Markdown',
    icon: <IconStar />,
  },
  {
    value: 'polish',
    label: '智能润色',
    description: '优化表达、语病、节奏和可读性',
    icon: <IconEdit />,
  },
  {
    value: 'structure',
    label: '结构化整理',
    description: '整理标题层级、列表、表格和重点',
    icon: <IconChecklistStroked />,
  },
  {
    value: 'expand',
    label: '扩写丰富',
    description: '补充解释、细节和行动建议',
    icon: <IconText />,
  },
  {
    value: 'shorten',
    label: '精简提炼',
    description: '压缩冗余内容，只保留关键信息',
    icon: <IconShrink />,
  },
  {
    value: 'custom',
    label: '自定义指令',
    description: '按你的具体要求处理当前内容',
    icon: <IconStar />,
  },
];

const MarkdownAIAssistant: React.FC<MarkdownAIAssistantProps> = ({
  target,
  markdown,
  onApply,
}) => {
  const [visible, setVisible] = useState(false);
  const [mode, setMode] = useState<Api.MarkdownAI.Mode>('generate');
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Api.MarkdownAI.AssistResponse | null>(null);
  const { requireLogin } = useLoginGuard();

  const hasContent = Boolean(markdown.trim());
  const targetLabel = target === 'image' ? '图片卡片' : 'Word / PDF 文档';
  const charCount = useMemo(
    () => Array.from(markdown.replace(/\s/g, '')).length,
    [markdown]
  );

  useEffect(() => {
    if (!visible) return;
    setMode(hasContent ? 'polish' : 'generate');
    setPrompt('');
    setResult(null);
  }, [visible]);

  const openPanel = () => {
    if (!requireLogin('使用 AI 辅助')) return;
    setVisible(true);
  };

  const selectMode = (next: Api.MarkdownAI.Mode) => {
    if (next !== 'generate' && !hasContent) {
      Toast.warning('请先在编辑器中输入一些 Markdown 内容');
      return;
    }
    setMode(next);
    setResult(null);
  };

  const runAssist = async () => {
    if (!requireLogin('使用 AI 辅助')) return;
    if (mode === 'generate' && !prompt.trim()) {
      Toast.warning('请告诉 AI 你想生成什么内容');
      return;
    }
    if (mode === 'custom' && !prompt.trim()) {
      Toast.warning('请填写自定义 AI 指令');
      return;
    }
    if (mode !== 'generate' && !hasContent) {
      Toast.warning('请先输入需要处理的 Markdown 内容');
      return;
    }
    setLoading(true);
    setResult(null);
    try {
      const response = await assistMarkdown({
        mode,
        prompt: prompt.trim(),
        content: mode === 'generate' ? '' : markdown,
        target,
      });
      if (!response.data) throw new Error(errorText(response.error, 'AI 辅助失败'));
      setResult(response.data);
    } catch (error) {
      Toast.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const applyResult = () => {
    if (!result) return;
    const apply = () => {
      onApply(result.markdown);
      setVisible(false);
      Toast.success('AI 内容已应用到编辑器');
    };
    if (hasContent) {
      Modal.confirm({
        title: '使用 AI 结果替换当前内容？',
        content: '应用后会替换编辑器中的现有 Markdown，如需保留请先复制当前内容。',
        okText: '替换当前内容',
        cancelText: '暂不替换',
        onOk: apply,
      });
      return;
    }
    apply();
  };

  const promptPlaceholder =
    mode === 'generate'
      ? target === 'image'
        ? '例如：做一张关于“时间管理四象限”的知识卡片，适合小红书发布，重点突出可执行方法。'
        : '例如：写一份季度经营复盘文档，包含关键成果、问题分析、下季度计划和风险提示。'
      : mode === 'custom'
        ? '例如：把内容改写成面向非专业读者的版本，并增加一个检查清单。'
        : '可以补充风格、受众、篇幅或希望重点优化的内容（可选）。';

  return (
    <>
      <Button
        className="md-ai-trigger"
        size="small"
        theme="borderless"
        icon={<IconStar />}
        onClick={openPanel}
      >
        AI 辅助
      </Button>

      <SideSheet
        title="AI 辅助 Markdown"
        visible={visible}
        onCancel={() => !loading && setVisible(false)}
        width={580}
        className="md-ai-sheet"
        footer={
          result ? (
            <div className="md-ai-sheet-footer">
              <Button
                onClick={() => {
                  setResult(null);
                }}
              >
                返回修改
              </Button>
              <Button type="primary" icon={<IconChecklistStroked />} onClick={applyResult}>
                应用到编辑器
              </Button>
            </div>
          ) : (
            <div className="md-ai-sheet-footer">
              <Button disabled={loading} onClick={() => setVisible(false)}>
                取消
              </Button>
              <Button
                type="primary"
                icon={<IconStar />}
                loading={loading}
                onClick={runAssist}
              >
                {loading ? 'AI 正在处理…' : '开始生成'}
              </Button>
            </div>
          )
        }
      >
        {result ? (
          <div className="md-ai-result">
            <div className="md-ai-result__hero">
              <div className="md-ai-result__icon">
                <IconStar />
              </div>
              <div>
                <span>
                  {result.cached
                    ? '已复用之前结果，未重复调用 AI'
                    : 'AI 已完成'}
                </span>
                <h3>{result.title || '未命名内容'}</h3>
                <p>{result.summary || '内容已经整理完成，可以应用到编辑器。'}</p>
              </div>
            </div>
            {result.suggestions.length > 0 ? (
              <div className="md-ai-suggestions">
                <strong>继续优化建议</strong>
                <div>
                  {result.suggestions.map((item) => (
                    <Tag key={item}>{item}</Tag>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="md-ai-result__preview">
              <div className="md-ai-result__preview-head">
                <span>效果预览</span>
                <Text type="tertiary" size="small">
                  {result.markdown.length.toLocaleString()} 字符
                </Text>
              </div>
              <div className="md-ai-markdown-preview">
                <MarkdownView content={result.markdown} />
              </div>
            </div>
          </div>
        ) : loading ? (
          <div className="md-ai-loading">
            <div className="md-ai-loading__orb">
              <IconStar />
              <i />
              <i />
            </div>
            <h3>AI 正在理解你的内容</h3>
            <p>
              {mode === 'generate'
                ? `正在为${targetLabel}创作完整 Markdown`
                : `正在基于当前 ${charCount.toLocaleString()} 字内容进行处理`}
            </p>
            <div className="md-ai-loading__steps">
              <Tag color="blue">理解意图</Tag>
              <Tag color="cyan">组织内容</Tag>
              <Tag color="green">优化 Markdown</Tag>
            </div>
          </div>
        ) : (
          <div className="md-ai-form">
            <div className="md-ai-context">
              <div className="md-ai-context__icon">
                {target === 'image' ? <IconStar /> : <IconFile />}
              </div>
              <div>
                <strong>{targetLabel}</strong>
                <span>
                  {hasContent
                    ? `当前正文 ${charCount.toLocaleString()} 字，可直接交给 AI 处理`
                    : '当前编辑器为空，可以先用 AI 从零创作'}
                </span>
              </div>
            </div>

            <AiEntitlementHint
              className="md-ai-entitlement"
              feature="Markdown AI 辅助"
              featureKey="markdownAiRequired"
              note="当前不占用合同审计、拍照策划或视频策划的免费 AI 次数。"
            />

            <div className="md-ai-section-title">
              <div>
                <strong>选择辅助方式</strong>
                <span>不同模式会采用不同的内容策略</span>
              </div>
            </div>
            <div className="md-ai-mode-grid">
              {MODES.map((item) => {
                const disabled = item.value !== 'generate' && !hasContent;
                return (
                  <button
                    type="button"
                    key={item.value}
                    disabled={disabled}
                    className={mode === item.value ? 'is-active' : ''}
                    onClick={() => selectMode(item.value)}
                  >
                    <span className="md-ai-mode-icon">{item.icon}</span>
                    <span>
                      <strong>{item.label}</strong>
                      <small>{item.description}</small>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="md-ai-prompt">
              <div className="md-ai-section-title">
                <div>
                  <strong>
                    {mode === 'generate'
                      ? '告诉 AI 你想生成什么'
                      : mode === 'custom'
                        ? '填写自定义指令'
                        : '补充要求'}
                  </strong>
                  <span>
                    {mode === 'generate'
                      ? '主题、受众、重点和风格越具体，结果越符合预期'
                      : '不填写时，AI 会按所选模式自动优化'}
                  </span>
                </div>
              </div>
              <TextArea
                value={prompt}
                onChange={setPrompt}
                placeholder={promptPlaceholder}
                autosize={{ minRows: 6, maxRows: 11 }}
                maxCount={6000}
              />
            </div>
          </div>
        )}
      </SideSheet>
    </>
  );
};

function errorText(error: unknown, fallback: string) {
  if (!error) return fallback;
  const candidate = error as {
    message?: string;
    response?: { data?: { msg?: string } };
  };
  return candidate.response?.data?.msg || candidate.message || fallback;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : errorText(error, 'AI 辅助失败');
}

export default MarkdownAIAssistant;
