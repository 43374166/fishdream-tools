import React, { useEffect, useState } from 'react';
import {
  Button,
  Card,
  Checkbox,
  Input,
  InputNumber,
  Select,
  Spin,
  Tabs,
  Tag,
  TextArea,
  Toast,
  Typography,
} from '@douyinfe/semi-ui';
import {
  IconTickCircle,
  IconKey,
  IconRefresh,
  IconSend,
  IconSetting,
} from '@douyinfe/semi-icons';
import {
  fetchAIAdminSettings,
  saveAIAdminSettings,
  testAIConnection,
} from '@/api/AI';

const { Text, Title } = Typography;

const DEFAULT_FORM: Api.AI.AdminSettings = {
  provider: 'deepseek',
  baseUrl: 'https://api.deepseek.com',
  model: 'deepseek-chat',
  apiKeyConfigured: false,
  apiKeySource: 'none',
  timeoutSeconds: 180,
  maxInputChars: 72000,
  contractSystemPrompt: '',
  ocrSystemPrompt: '',
  contractDraftPrompt: '',
  markdownImagePrompt: '',
  markdownDocumentPrompt: '',
  photoPlanStageOnePrompt: '',
  photoPlanStageTwoPrompt: '',
  videoPlanStageOnePrompt: '',
  videoPlanStageTwoPrompt: '',
  pptGeneratePrompt: '',
  wechatArticlePrompt: '',
  dataAnalysisPrompt: '',
  defaultContractPrompt: '',
  defaultOCRPrompt: '',
  defaultContractDraftPrompt: '',
  defaultMarkdownImagePrompt: '',
  defaultMarkdownDocumentPrompt: '',
  defaultPhotoPlanStageOnePrompt: '',
  defaultPhotoPlanStageTwoPrompt: '',
  defaultVideoPlanStageOnePrompt: '',
  defaultVideoPlanStageTwoPrompt: '',
  defaultPptGeneratePrompt: '',
  defaultWechatArticlePrompt: '',
  defaultDataAnalysisPrompt: '',
  updatedAt: '',
  updatedBy: '',
};

type PromptValueKey =
  | 'contractSystemPrompt'
  | 'ocrSystemPrompt'
  | 'contractDraftPrompt'
  | 'markdownImagePrompt'
  | 'markdownDocumentPrompt'
  | 'photoPlanStageOnePrompt'
  | 'photoPlanStageTwoPrompt'
  | 'videoPlanStageOnePrompt'
  | 'videoPlanStageTwoPrompt'
  | 'pptGeneratePrompt'
  | 'wechatArticlePrompt'
  | 'dataAnalysisPrompt';

type PromptDefaultKey =
  | 'defaultContractPrompt'
  | 'defaultOCRPrompt'
  | 'defaultContractDraftPrompt'
  | 'defaultMarkdownImagePrompt'
  | 'defaultMarkdownDocumentPrompt'
  | 'defaultPhotoPlanStageOnePrompt'
  | 'defaultPhotoPlanStageTwoPrompt'
  | 'defaultVideoPlanStageOnePrompt'
  | 'defaultVideoPlanStageTwoPrompt'
  | 'defaultPptGeneratePrompt'
  | 'defaultWechatArticlePrompt'
  | 'defaultDataAnalysisPrompt';

interface PromptItem {
  key: PromptValueKey;
  defaultKey: PromptDefaultKey;
  title: string;
  description: string;
  hint?: string;
}

type PromptCategoryKey =
  | 'contract'
  | 'markdown'
  | 'photoPlan'
  | 'videoPlan'
  | 'content';

const PROMPT_CATEGORIES: Array<{
  key: PromptCategoryKey;
  title: string;
  description: string;
  items: PromptItem[];
}> = [
  {
    key: 'contract',
    title: '合同与 OCR',
    description: '合同审阅、OCR 后处理与 AI 合同起草的提示词。',
    items: [
      {
        key: 'contractSystemPrompt',
        defaultKey: 'defaultContractPrompt',
        title: '合同审计系统提示词',
        description: '控制合同风险识别、原文引用和结构化审查结果的输出边界。',
      },
      {
        key: 'ocrSystemPrompt',
        defaultKey: 'defaultOCRPrompt',
        title: 'OCR 后处理提示词',
        description: '用于识别文字纠错、要点提取与 OCR 结构化整理。',
      },
      {
        key: 'contractDraftPrompt',
        defaultKey: 'defaultContractDraftPrompt',
        title: '合同 AI 起草提示词',
        description: '控制合同起草的条款完整度、缺失信息占位和合规边界。',
      },
    ],
  },
  {
    key: 'markdown',
    title: 'MD 工具',
    description: 'MD 转图与 MD 转文档的 AI 助手提示词。',
    items: [
      {
        key: 'markdownImagePrompt',
        defaultKey: 'defaultMarkdownImagePrompt',
        title: 'MD 转图 AI 助手提示词',
        description: '控制知识卡片与社交图片 Markdown 的生成、润色和结构。',
      },
      {
        key: 'markdownDocumentPrompt',
        defaultKey: 'defaultMarkdownDocumentPrompt',
        title: 'MD 转文档 AI 助手提示词',
        description: '控制 Word / PDF 正式文档 Markdown 的完整度与专业表达。',
      },
    ],
  },
  {
    key: 'photoPlan',
    title: '拍照策划',
    description: '拍照策划第一阶段故事骨架与第二阶段镜头拆解提示词。',
    items: [
      {
        key: 'photoPlanStageOnePrompt',
        defaultKey: 'defaultPhotoPlanStageOnePrompt',
        title: '拍照策划 · 故事骨架提示词',
        description: '第一阶段：根据主题生成角色、场景和故事节拍。',
      },
      {
        key: 'photoPlanStageTwoPrompt',
        defaultKey: 'defaultPhotoPlanStageTwoPrompt',
        title: '拍照策划 · 镜头拆解提示词',
        description: '第二阶段：根据故事骨架拆解角色驱动镜头。',
        hint: '系统会用动作库替换 {{ACTION_CATALOG}}，建议保留该占位符。',
      },
    ],
  },
  {
    key: 'videoPlan',
    title: '视频策划',
    description: '视频策划第一阶段故事骨架与第二阶段分镜调度提示词。',
    items: [
      {
        key: 'videoPlanStageOnePrompt',
        defaultKey: 'defaultVideoPlanStageOnePrompt',
        title: '视频策划 · 故事骨架提示词',
        description: '第一阶段：生成角色、场景、光线、声音与时长规划。',
      },
      {
        key: 'videoPlanStageTwoPrompt',
        defaultKey: 'defaultVideoPlanStageTwoPrompt',
        title: '视频策划 · 分镜调度提示词',
        description: '第二阶段：生成机位、站位、动作、表情、台词与运镜。',
      },
    ],
  },
  {
    key: 'content',
    title: 'PPT 与内容',
    description: 'PPT、公众号 AI 排版与数据分析 AI 洞察的系统提示词。',
    items: [
      {
        key: 'pptGeneratePrompt',
        defaultKey: 'defaultPptGeneratePrompt',
        title: 'PPT 生成提示词',
        description: '控制幻灯片页型、要点提炼、数据引用和演讲备注。',
      },
      {
        key: 'wechatArticlePrompt',
        defaultKey: 'defaultWechatArticlePrompt',
        title: '公众号 AI 排版提示词',
        description: '控制文章结构、可用块类型、主题模板与禁止输出 HTML 的约束。',
      },
      {
        key: 'dataAnalysisPrompt',
        defaultKey: 'defaultDataAnalysisPrompt',
        title: '数据分析 AI 洞察提示词',
        description: '控制数据证据、风险建议和图表方案的输出要求。',
      },
    ],
  },
];

const AdminAISettings: React.FC = () => {
  const [settings, setSettings] = useState<Api.AI.AdminSettings>(DEFAULT_FORM);
  const [apiKey, setAPIKey] = useState('');
  const [clearAPIKey, setClearAPIKey] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<Api.AI.TestConnectionResult | null>(null);
  const [tab, setTab] = useState<'model' | 'prompts'>('model');
  const [promptCategory, setPromptCategory] = useState<PromptCategoryKey>('contract');
  const activePromptCategory =
    PROMPT_CATEGORIES.find((category) => category.key === promptCategory) ??
    PROMPT_CATEGORIES[0];

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const response = await fetchAIAdminSettings();
      if (response.error || !response.data) {
        Toast.error(requestMessage(response.error));
        return;
      }
      setSettings(response.data);
      setAPIKey('');
      setClearAPIKey(false);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const update = <K extends keyof Api.AI.AdminSettings>(
    key: K,
    value: Api.AI.AdminSettings[K]
  ) => {
    setSettings((current) => ({ ...current, [key]: value }));
    setTestResult(null);
  };

  const save = async () => {
    setSaving(true);
    try {
      const response = await saveAIAdminSettings(buildPayload());
      if (response.error || !response.data) {
        Toast.error(requestMessage(response.error));
        return;
      }
      setSettings(response.data);
      setAPIKey('');
      setClearAPIKey(false);
      Toast.success('AI 配置已保存');
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const saveResponse = await saveAIAdminSettings(buildPayload());
      if (saveResponse.error || !saveResponse.data) {
        Toast.error(requestMessage(saveResponse.error));
        return;
      }
      setSettings(saveResponse.data);
      setAPIKey('');
      setClearAPIKey(false);
      const response = await testAIConnection();
      if (response.error || !response.data) {
        Toast.error(requestMessage(response.error));
        return;
      }
      setTestResult(response.data);
      Toast.success('DeepSeek 连接正常');
    } finally {
      setTesting(false);
    }
  };

  const buildPayload = (): Api.AI.UpdateAdminSettings => ({
    provider: settings.provider,
    baseUrl: settings.baseUrl,
    model: settings.model,
    apiKey: apiKey.trim() || undefined,
    clearApiKey: clearAPIKey,
    timeoutSeconds: Number(settings.timeoutSeconds),
    maxInputChars: Number(settings.maxInputChars),
    contractSystemPrompt: settings.contractSystemPrompt,
    ocrSystemPrompt: settings.ocrSystemPrompt,
    contractDraftPrompt: settings.contractDraftPrompt,
    markdownImagePrompt: settings.markdownImagePrompt,
    markdownDocumentPrompt: settings.markdownDocumentPrompt,
    photoPlanStageOnePrompt: settings.photoPlanStageOnePrompt,
    photoPlanStageTwoPrompt: settings.photoPlanStageTwoPrompt,
    videoPlanStageOnePrompt: settings.videoPlanStageOnePrompt,
    videoPlanStageTwoPrompt: settings.videoPlanStageTwoPrompt,
    pptGeneratePrompt: settings.pptGeneratePrompt,
    wechatArticlePrompt: settings.wechatArticlePrompt,
    dataAnalysisPrompt: settings.dataAnalysisPrompt,
  });

  return (
    <div className="ai-page">
      <header className="ai-page-head">
        <div>
          <h1>AI 管理与提示词</h1>
          <Text className="ai-page-subtitle">
            集中管理本软件所有用户端 AI 能力的模型服务、API Key 和系统提示词。保存后下一条请求立即生效。
          </Text>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button icon={<IconRefresh />} onClick={() => load()}>
            刷新
          </Button>
          <Button type="primary" loading={saving} onClick={save}>
            保存配置
          </Button>
        </div>
      </header>

      <Spin spinning={loading}>
        <Card bodyStyle={{ padding: 0 }}>
          <Tabs
            activeKey={tab}
            onChange={(key) => setTab(key as 'model' | 'prompts')}
            tabList={[
              { tab: '模型与 API', itemKey: 'model' },
              { tab: '用户端提示词', itemKey: 'prompts' },
            ]}
            className="admin-ai-tabs"
          />

          {tab === 'model' ? (
            <div className="admin-ai-section">
              <section className="admin-ai-panel">
                <div className="admin-ai-panel__head">
                  <div>
                    <Title heading={5} style={{ margin: 0 }}>
                      模型服务
                    </Title>
                    <Text type="tertiary" size="small">
                      所有用户端 AI 请求通过后端转发，客户端不接触 API Key。
                    </Text>
                  </div>
                  <Tag
                    color={settings.apiKeyConfigured ? 'green' : 'orange'}
                    prefixIcon={settings.apiKeyConfigured ? <IconTickCircle /> : <IconKey />}
                  >
                    {settings.apiKeyConfigured ? 'API Key 已配置' : 'API Key 未配置'}
                  </Tag>
                </div>

                <div className="admin-ai-grid">
                  <Field label="服务商">
                    <Select<string>
                      value={settings.provider}
                      optionList={[{ label: 'DeepSeek', value: 'deepseek' }]}
                      onChange={(value) => update('provider', String(value))}
                      style={{ width: '100%' }}
                    />
                  </Field>
                  <Field label="模型名称">
                    <Input
                      value={settings.model}
                      onChange={(value) => update('model', value)}
                      placeholder="deepseek-chat"
                    />
                  </Field>
                  <Field label="API Base URL">
                    <Input
                      value={settings.baseUrl}
                      onChange={(value) => update('baseUrl', value)}
                      placeholder="https://api.deepseek.com"
                    />
                  </Field>
                  <Field label="请求超时（秒）">
                    <InputNumber
                      value={settings.timeoutSeconds}
                      min={10}
                      max={600}
                      onChange={(value) => update('timeoutSeconds', Number(value) || 180)}
                      style={{ width: '100%' }}
                    />
                  </Field>
                  <Field label="最大输入字符数">
                    <InputNumber
                      value={settings.maxInputChars}
                      min={1000}
                      max={200000}
                      step={1000}
                      onChange={(value) => update('maxInputChars', Number(value) || 72000)}
                      style={{ width: '100%' }}
                    />
                  </Field>
                  <Field label="配置来源">
                    <div className="admin-ai-key-status">
                      <Tag color="blue">
                        {settings.apiKeySource === 'admin'
                          ? '后台数据库'
                          : settings.apiKeySource === 'environment'
                            ? '服务端环境变量'
                            : '未配置'}
                      </Tag>
                      {settings.updatedAt ? (
                        <Text type="tertiary" size="small">
                          {settings.updatedBy || 'admin'} · {settings.updatedAt}
                        </Text>
                      ) : null}
                    </div>
                  </Field>
                </div>

                <div className="admin-ai-key-box">
                  <Field label="DeepSeek API Key">
                    <Input
                      mode="password"
                      value={apiKey}
                      onChange={setAPIKey}
                      placeholder={
                        settings.apiKeyConfigured
                          ? '已加密保存；留空表示不修改'
                          : '输入 sk-...'
                      }
                      prefix={<IconKey />}
                      disabled={clearAPIKey}
                    />
                  </Field>
                  <Checkbox
                    checked={clearAPIKey}
                    onChange={(event) => {
                      setClearAPIKey(Boolean(event.target.checked));
                      if (event.target.checked) setAPIKey('');
                    }}
                  >
                    清除后台保存的 API Key，并回退环境变量
                  </Checkbox>
                  <Text type="tertiary" size="small">
                    API Key 使用 AES-256-GCM 加密保存，管理接口只返回配置状态，不返回密钥内容。
                  </Text>
                </div>

                <div className="admin-ai-test">
                  <Button
                    icon={<IconSend />}
                    loading={testing}
                    onClick={test}
                    disabled={!settings.apiKeyConfigured && !apiKey.trim()}
                  >
                    保存并测试当前配置
                  </Button>
                  {testResult ? (
                    <Tag color="green" prefixIcon={<IconTickCircle />}>
                      {testResult.model} · {testResult.latencyMs}ms ·{' '}
                      {testResult.promptTokens + testResult.completionTokens} token
                    </Tag>
                  ) : null}
                </div>
              </section>

              <aside className="admin-ai-note">
                <IconSetting size="extra-large" />
                <Title heading={6}>生效顺序</Title>
                <Text>
                  后台数据库配置优先；清除后台 Key 后才回退到环境变量。保存后下一条 AI
                  请求立即生效，无需重启服务。
                </Text>
                <Title heading={6}>安全建议</Title>
                <Text>
                  定期轮换 API Key，限制额度与来源；不要将 Key 写入前端环境变量、截图或聊天记录。
                </Text>
              </aside>
            </div>
          ) : (
            <div className="admin-ai-prompts">
              <div className="admin-ai-prompt-intro">
                <div>
                  <Title heading={5} style={{ margin: 0 }}>
                    用户端 AI 提示词
                  </Title>
                  <Text type="tertiary" size="small">
                    以下提示词均由后端统一读取，修改并保存后无需发版或重启服务。
                    请保留各能力要求的 JSON 输出结构，否则前端会因结构校验失败而提示重试。
                  </Text>
                </div>
                <Tag color="blue">
                  共 {PROMPT_CATEGORIES.reduce((sum, category) => sum + category.items.length, 0)} 项
                </Tag>
              </div>
              <div
                className="admin-ai-prompt-nav"
                role="tablist"
                aria-label="提示词分类"
              >
                {PROMPT_CATEGORIES.map((category) => {
                  const active = category.key === activePromptCategory.key;
                  return (
                    <button
                      key={category.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`admin-ai-prompt-tab${active ? ' is-active' : ''}`}
                      onClick={() => setPromptCategory(category.key)}
                    >
                      <span>{category.title}</span>
                      <small>{category.items.length}</small>
                    </button>
                  );
                })}
              </div>
              <section
                key={activePromptCategory.key}
                className="admin-ai-prompt-group"
                role="tabpanel"
                aria-label={activePromptCategory.title}
              >
                <header>
                  <div>
                    <Title heading={5} style={{ margin: 0 }}>
                      {activePromptCategory.title}
                    </Title>
                    <Text type="tertiary" size="small">
                      {activePromptCategory.description}
                    </Text>
                  </div>
                </header>
                <div className="admin-ai-prompt-list">
                  {activePromptCategory.items.map((item) => (
                    <PromptEditor
                      key={item.key}
                      title={item.title}
                      description={item.description}
                      value={settings[item.key]}
                      defaultValue={settings[item.defaultKey]}
                      onChange={(value) => update(item.key, value)}
                      hint={item.hint}
                    />
                  ))}
                </div>
              </section>
            </div>
          )}
        </Card>
      </Spin>
    </div>
  );
};

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <div className="admin-ai-field">
    <Text strong size="small">
      {label}
    </Text>
    {children}
  </div>
);

const PromptEditor: React.FC<{
  title: string;
  description: string;
  value: string;
  defaultValue: string;
  hint?: string;
  onChange: (value: string) => void;
}> = ({ title, description, value, defaultValue, hint, onChange }) => (
  <section className="admin-ai-prompt-card">
    <div className="admin-ai-panel__head">
      <div>
        <Title heading={5} style={{ margin: 0 }}>
          {title}
        </Title>
        <Text type="tertiary" size="small">
          {description}
        </Text>
      </div>
      <Button theme="borderless" onClick={() => onChange(defaultValue)}>
        恢复默认
      </Button>
    </div>
    {hint ? (
      <div className="admin-ai-prompt-hint">
        <Text type="warning" size="small">
          {hint}
        </Text>
      </div>
    ) : null}
    <TextArea
      value={value}
      onChange={onChange}
      autosize={{ minRows: 14, maxRows: 28 }}
      style={{ width: '100%', fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace' }}
    />
  </section>
);

function requestMessage(error: unknown) {
  if (!error) return '请求失败';
  const candidate = error as {
    message?: string;
    response?: { data?: { msg?: string } };
  };
  return candidate.response?.data?.msg || candidate.message || '请求失败';
}

export default AdminAISettings;
