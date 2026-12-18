import React, { useEffect, useMemo, useState } from 'react';
import {
  Button,
  Card,
  Input,
  InputNumber,
  Switch,
  Toast,
  Typography,
} from '@douyinfe/semi-ui';
import {
  IconArrowLeft,
  IconArrowRight,
  IconRefresh,
  IconUserGroup,
} from '@douyinfe/semi-icons';
import { useNavigate } from 'react-router-dom';
import {
  fetchMembershipSettings,
  saveMembershipSettings,
} from '@/api/Membership';

const { Text, Title } = Typography;

const EMPTY_SETTINGS: Api.Membership.FeatureSettings = {
  freeMonthlyAuditQuota: 3,
  memberMonthlyAuditQuota: 50,
  historyFreeRetentionDays: 7,
  historyMemberRetentionDays: -1,
  imageAuditRequired: false,
  fullReportRequired: false,
  planFreeMonthlyAiQuota: 30,
  planMemberMonthlyAiQuota: -1,
  planFreeProjectLimit: 50,
  planMemberProjectLimit: -1,
  videoPlanFreeMonthlyAiQuota: 30,
  videoPlanMemberMonthlyAiQuota: -1,
  videoPlanFreeProjectLimit: 50,
  videoPlanMemberProjectLimit: -1,
  gadgetFreeDailyQuota: 5,
  gadgetMemberDailyQuota: 100,
  gadgetFreeMaxLongEdge: 1440,
  gadgetMemberMaxLongEdge: 0,
  gadgetFreeAllowZip: false,
  gadgetMemberAllowZip: true,
  gadgetFreeWatermarkEnabled: true,
  gadgetMemberWatermarkEnabled: false,
  gadgetWatermarkText: '鱼梦工具 · 免费版',
  gadgetWatermarkOpacity: 0.35,
  contractDraftRequired: false,
  dataAnalysisAiRequired: false,
  wechatArticleAiRequired: false,
  pptAiRequired: false,
  markdownAiRequired: false,
  registerVipDays: 7,
};

const SETTING_TABS = [
  { key: 'register', index: '01', label: '注册赠送', hint: '新用户 VIP' },
  { key: 'audit', index: '02', label: '合同审计', hint: '次数与报告' },
  { key: 'photo-plan', index: '03', label: '拍照策划', hint: 'AI 与项目数' },
  { key: 'video-plan', index: '04', label: '视频策划', hint: 'AI 与项目数' },
  { key: 'gadget-export', index: '05', label: '小工具导出', hint: '画质与水印' },
  { key: 'other-ai', index: '06', label: '其他 AI', hint: '会员专享开关' },
] as const;

type SettingTabKey = (typeof SETTING_TABS)[number]['key'];

const MembershipAdmin: React.FC = () => {
  const navigate = useNavigate();
  const [settings, setSettings] =
    useState<Api.Membership.FeatureSettings>(EMPTY_SETTINGS);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<SettingTabKey>('register');

  const patchSettings = (
    patch: Partial<Api.Membership.FeatureSettings>
  ) => setSettings((current) => ({ ...current, ...patch }));

  const loadSettings = async () => {
    setSettingsLoading(true);
    try {
      const response = await fetchMembershipSettings();
      if (response.error || !response.data) {
        Toast.error(requestMessage(response.error));
        return;
      }
      setSettings(response.data);
    } finally {
      setSettingsLoading(false);
    }
  };

  useEffect(() => {
    void loadSettings();
  }, []);

  const activeIndex = useMemo(
    () => Math.max(0, SETTING_TABS.findIndex((tab) => tab.key === activeTab)),
    [activeTab]
  );
  const activeTabMeta = SETTING_TABS[activeIndex] || SETTING_TABS[0];

  const moveTab = (delta: number) => {
    const next = (activeIndex + delta + SETTING_TABS.length) % SETTING_TABS.length;
    setActiveTab(SETTING_TABS[next].key);
  };

  const saveSettings = async () => {
    setSettingsSaving(true);
    try {
      const response = await saveMembershipSettings(settings);
      if (response.error || !response.data) {
        Toast.error(requestMessage(response.error));
        return;
      }
      setSettings(response.data);
      Toast.success('会员设置已保存');
    } finally {
      setSettingsSaving(false);
    }
  };

  return (
    <div className="ai-page membership-admin-page">
      <header className="ai-page-head">
        <div>
          <h1>会员设置</h1>
          <Text className="ai-page-subtitle">
            配置注册赠送、合同审计、拍照策划、视频策划、小工具导出和其他 AI 功能的免费版与会员权益。
            会员开通与到期管理已移至「会员用户」。
          </Text>
        </div>
        <div className="membership-page-actions">
          <Button
            icon={<IconUserGroup />}
            onClick={() => navigate('/admin/membership/users')}
          >
            会员用户
          </Button>
          <Button icon={<IconRefresh />} loading={settingsLoading} onClick={() => void loadSettings()}>
            刷新
          </Button>
        </div>
      </header>

      <Card loading={settingsLoading}>
        <div className="ai-section__head membership-settings-head">
          <div>
            <Title heading={5} style={{ margin: 0 }}>
              会员权益配置
            </Title>
            <Text type="tertiary" size="small">
              使用左右 Tab 切换不同功能设置；保存后全部立即生效，填写 -1 表示不限，0 表示不可用或不可创建。
            </Text>
          </div>
          <Button
            type="primary"
            loading={settingsSaving}
            onClick={() => void saveSettings()}
          >
            保存全部配置
          </Button>
        </div>

        <div className="membership-tabs-shell">
          <button
            type="button"
            className="membership-tab-arrow"
            aria-label="上一项会员设置"
            onClick={() => moveTab(-1)}
          >
            <IconArrowLeft />
          </button>
          <div
            className="membership-tab-strip"
            role="tablist"
            aria-label="会员设置分类"
          >
            {SETTING_TABS.map((tab) => {
              const selected = tab.key === activeTab;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={`membership-setting-tab ${selected ? 'is-active' : ''}`}
                  onClick={() => setActiveTab(tab.key)}
                >
                  <span>{tab.index}</span>
                  <strong>{tab.label}</strong>
                  <small>{tab.hint}</small>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="membership-tab-arrow"
            aria-label="下一项会员设置"
            onClick={() => moveTab(1)}
          >
            <IconArrowRight />
          </button>
        </div>

        <div
          className="membership-tab-panel"
          role="tabpanel"
          aria-label={activeTabMeta.label}
        >
          {activeTab === 'register' ? (
            <FeatureSection
              title="新用户注册赠送"
              description="新用户注册成功后自动开通 VIP，无需管理员手动操作。"
            >
              <div className="membership-feature-grid">
                <FeatureNumber
                  title="注册赠送 VIP 天数"
                  description="默认 7 天；填写 0 表示关闭注册赠送。"
                  max={3650}
                  value={settings.registerVipDays}
                  onChange={(value) => patchSettings({ registerVipDays: value })}
                />
              </div>
            </FeatureSection>
          ) : null}

          {activeTab === 'audit' ? (
            <FeatureSection
              title="合同智能审计"
              description="控制免费版与会员的每月审计次数、记录保留期限和会员专享能力。"
            >
              <div className="membership-feature-grid">
                <FeatureNumber
                  title="免费用户每月审计次数"
                  description="-1 不限；0 表示免费用户不能发起合同审计。"
                  min={-1}
                  value={settings.freeMonthlyAuditQuota}
                  onChange={(value) =>
                    patchSettings({ freeMonthlyAuditQuota: value })
                  }
                />
                <FeatureNumber
                  title="会员每月审计次数"
                  description="会员每月可执行的合同审计数量，-1 表示不限。"
                  min={-1}
                  value={settings.memberMonthlyAuditQuota}
                  onChange={(value) =>
                    patchSettings({ memberMonthlyAuditQuota: value })
                  }
                />
                <FeatureNumber
                  title="免费用户记录保留天数"
                  description="-1 不限；0 表示不保留记录。"
                  min={-1}
                  max={3650}
                  value={settings.historyFreeRetentionDays}
                  onChange={(value) =>
                    patchSettings({ historyFreeRetentionDays: value })
                  }
                />
                <FeatureNumber
                  title="会员记录保留天数"
                  description="-1 表示长期保留，也可设置具体天数。"
                  min={-1}
                  max={3650}
                  value={settings.historyMemberRetentionDays}
                  onChange={(value) =>
                    patchSettings({ historyMemberRetentionDays: value })
                  }
                />
                <FeatureSwitch
                  title="图片 / 扫描件审计"
                  description="开启后仅会员和超级管理员可使用。"
                  checked={settings.imageAuditRequired}
                  onChange={(checked) =>
                    patchSettings({ imageAuditRequired: checked })
                  }
                />
                <FeatureSwitch
                  title="查看完整报告"
                  description="开启后完整报告、复制和下载仅会员可用。"
                  checked={settings.fullReportRequired}
                  onChange={(checked) =>
                    patchSettings({ fullReportRequired: checked })
                  }
                />
              </div>
            </FeatureSection>
          ) : null}

          {activeTab === 'photo-plan' ? (
            <FeatureSection
              title="故事感拍照策划"
              description="控制免费版与会员每月 AI 生成次数和可保存项目数量；本地模板始终不扣 AI 次数。"
            >
              <div className="membership-feature-grid">
                <FeatureNumber
                  title="免费版每月 AI 生成次数"
                  description="-1 表示不限次数。"
                  min={-1}
                  value={settings.planFreeMonthlyAiQuota}
                  onChange={(value) =>
                    patchSettings({ planFreeMonthlyAiQuota: value })
                  }
                />
                <FeatureNumber
                  title="会员每月 AI 生成次数"
                  description="-1 表示不限次数。"
                  min={-1}
                  value={settings.planMemberMonthlyAiQuota}
                  onChange={(value) =>
                    patchSettings({ planMemberMonthlyAiQuota: value })
                  }
                />
                <FeatureNumber
                  title="免费版项目上限"
                  description="-1 表示不限项目数量，0 表示不能保存项目。"
                  min={-1}
                  value={settings.planFreeProjectLimit}
                  onChange={(value) =>
                    patchSettings({ planFreeProjectLimit: value })
                  }
                />
                <FeatureNumber
                  title="会员项目上限"
                  description="-1 表示不限项目数量。"
                  min={-1}
                  value={settings.planMemberProjectLimit}
                  onChange={(value) =>
                    patchSettings({ planMemberProjectLimit: value })
                  }
                />
              </div>
            </FeatureSection>
          ) : null}

          {activeTab === 'video-plan' ? (
            <FeatureSection
              title="视频策划"
              description="控制视频策划的 AI 故事、机位、台词生成次数与项目上限。"
            >
              <div className="membership-feature-grid">
                <FeatureNumber
                  title="免费版每月 AI 生成次数"
                  description="-1 表示不限次数。"
                  min={-1}
                  value={settings.videoPlanFreeMonthlyAiQuota}
                  onChange={(value) =>
                    patchSettings({ videoPlanFreeMonthlyAiQuota: value })
                  }
                />
                <FeatureNumber
                  title="会员每月 AI 生成次数"
                  description="-1 表示不限次数。"
                  min={-1}
                  value={settings.videoPlanMemberMonthlyAiQuota}
                  onChange={(value) =>
                    patchSettings({ videoPlanMemberMonthlyAiQuota: value })
                  }
                />
                <FeatureNumber
                  title="免费版项目上限"
                  description="-1 表示不限项目数量，0 表示不能保存项目。"
                  min={-1}
                  value={settings.videoPlanFreeProjectLimit}
                  onChange={(value) =>
                    patchSettings({ videoPlanFreeProjectLimit: value })
                  }
                />
                <FeatureNumber
                  title="会员项目上限"
                  description="-1 表示不限项目数量。"
                  min={-1}
                  value={settings.videoPlanMemberProjectLimit}
                  onChange={(value) =>
                    patchSettings({ videoPlanMemberProjectLimit: value })
                  }
                />
              </div>
            </FeatureSection>
          ) : null}

          {activeTab === 'gadget-export' ? (
            <FeatureSection
              title="小工具高清导出"
              description="控制免费版与会员的每日导出次数、画质上限、水印和 ZIP 打包权益。"
            >
              <div className="membership-feature-grid">
                <FeatureNumber
                  title="免费版每日导出次数"
                  description="0 表示免费用户不能导出。"
                  value={settings.gadgetFreeDailyQuota}
                  onChange={(value) =>
                    patchSettings({ gadgetFreeDailyQuota: value })
                  }
                />
                <FeatureNumber
                  title="会员每日导出次数"
                  description="会员每天可确认导出的总次数。"
                  value={settings.gadgetMemberDailyQuota}
                  onChange={(value) =>
                    patchSettings({ gadgetMemberDailyQuota: value })
                  }
                />
                <FeatureNumber
                  title="免费版最大输出长边"
                  description="单位 px；0 表示不限制长边，按原图输出。"
                  max={20000}
                  value={settings.gadgetFreeMaxLongEdge}
                  onChange={(value) =>
                    patchSettings({ gadgetFreeMaxLongEdge: value })
                  }
                />
                <FeatureNumber
                  title="会员最大输出长边"
                  description="单位 px；0 表示原图最高画质、不缩限。"
                  max={20000}
                  value={settings.gadgetMemberMaxLongEdge}
                  onChange={(value) =>
                    patchSettings({ gadgetMemberMaxLongEdge: value })
                  }
                />
                <FeatureSwitch
                  title="免费版导出水印"
                  description="开启后免费版导出图片会添加水印。"
                  checked={settings.gadgetFreeWatermarkEnabled}
                  onChange={(checked) =>
                    patchSettings({ gadgetFreeWatermarkEnabled: checked })
                  }
                />
                <FeatureSwitch
                  title="会员导出水印"
                  description="默认关闭；开启后会员导出也会添加水印。"
                  checked={settings.gadgetMemberWatermarkEnabled}
                  onChange={(checked) =>
                    patchSettings({ gadgetMemberWatermarkEnabled: checked })
                  }
                />
                <FeatureSwitch
                  title="免费版允许 ZIP 打包"
                  description="关闭时免费版只能逐张下载 PNG。"
                  checked={settings.gadgetFreeAllowZip}
                  onChange={(checked) =>
                    patchSettings({ gadgetFreeAllowZip: checked })
                  }
                />
                <FeatureSwitch
                  title="会员允许 ZIP 打包"
                  description="开启后会员可将九宫格一次性打包下载。"
                  checked={settings.gadgetMemberAllowZip}
                  onChange={(checked) =>
                    patchSettings({ gadgetMemberAllowZip: checked })
                  }
                />
                <FeatureNumber
                  title="水印透明度"
                  description="0 到 1 之间，例如 0.35。"
                  min={0}
                  max={1}
                  step={0.05}
                  precision={2}
                  value={settings.gadgetWatermarkOpacity}
                  onChange={(value) =>
                    patchSettings({ gadgetWatermarkOpacity: value })
                  }
                />
                <FeatureText
                  title="水印文案"
                  description="免费版或会员版启用导出水印时使用。"
                  value={settings.gadgetWatermarkText}
                  maxLength={64}
                  placeholder="例如：鱼梦工具 · 免费版"
                  onChange={(value) =>
                    patchSettings({ gadgetWatermarkText: value })
                  }
                />
              </div>
            </FeatureSection>
          ) : null}

          {activeTab === 'other-ai' ? (
            <FeatureSection
              title="其他 AI 功能权限"
              description="关闭时所有登录用户可用；开启后仅会员和超级管理员可使用，且不占用合同审计、策划或导出额度。"
            >
              <div className="membership-feature-grid">
                <FeatureSwitch
                  title="合同 AI 起草"
                  description="控制合同管理中的 AI 帮我写合同。"
                  checked={settings.contractDraftRequired}
                  onChange={(checked) =>
                    patchSettings({ contractDraftRequired: checked })
                  }
                />
                <FeatureSwitch
                  title="数据分析 AI"
                  description="控制数据看板中的 AI 深度分析。"
                  checked={settings.dataAnalysisAiRequired}
                  onChange={(checked) =>
                    patchSettings({ dataAnalysisAiRequired: checked })
                  }
                />
                <FeatureSwitch
                  title="公众号 AI 生成"
                  description="控制公众号 AI 排版的结构化文章生成。"
                  checked={settings.wechatArticleAiRequired}
                  onChange={(checked) =>
                    patchSettings({ wechatArticleAiRequired: checked })
                  }
                />
                <FeatureSwitch
                  title="PPT AI 生成"
                  description="控制上传资料后的 AI 一键生成演示文稿。"
                  checked={settings.pptAiRequired}
                  onChange={(checked) =>
                    patchSettings({ pptAiRequired: checked })
                  }
                />
                <FeatureSwitch
                  title="Markdown AI 辅助"
                  description="控制 MD 转图与 MD 转文档中的 AI 写作、润色和整理。"
                  checked={settings.markdownAiRequired}
                  onChange={(checked) =>
                    patchSettings({ markdownAiRequired: checked })
                  }
                />
              </div>
            </FeatureSection>
          ) : null}
        </div>

        <div className="membership-tab-pager">
          <Button icon={<IconArrowLeft />} onClick={() => moveTab(-1)}>
            上一项
          </Button>
          <Text type="tertiary" size="small">
            {activeIndex + 1} / {SETTING_TABS.length} · {activeTabMeta.label}
          </Text>
          <Button icon={<IconArrowRight />} onClick={() => moveTab(1)}>
            下一项
          </Button>
        </div>

        {settings.updatedAt ? (
          <Text type="tertiary" size="small" style={{ display: 'block', marginTop: 14 }}>
            上次更新：{settings.updatedBy || 'admin'} · {settings.updatedAt}
          </Text>
        ) : null}
      </Card>
    </div>
  );
};

const FeatureSwitch: React.FC<{
  title: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ title, description, checked, onChange }) => (
  <div className="membership-feature-card">
    <div>
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
    <Switch checked={checked} onChange={onChange} />
  </div>
);

const FeatureSection: React.FC<{
  title: string;
  description: string;
  children: React.ReactNode;
}> = ({ title, description, children }) => (
  <section className="membership-settings-section">
    <div className="membership-settings-section__head">
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
    {children}
  </section>
);

const FeatureNumber: React.FC<{
  title: string;
  description: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  precision?: number;
  onChange: (value: number) => void;
}> = ({
  title,
  description,
  value,
  min = 0,
  max = 100000,
  step = 1,
  precision = 0,
  onChange,
}) => (
  <div className="membership-feature-card">
    <div>
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
    <InputNumber
      value={value}
      min={min}
      max={max}
      step={step}
      precision={precision}
      onChange={(next) => onChange(Number(next) || 0)}
      style={{ width: 110, flex: '0 0 auto' }}
    />
  </div>
);

const FeatureText: React.FC<{
  title: string;
  description: string;
  value: string;
  maxLength?: number;
  placeholder?: string;
  onChange: (value: string) => void;
}> = ({ title, description, value, maxLength, placeholder, onChange }) => (
  <div className="membership-feature-card">
    <div>
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
    <Input
      value={value}
      maxLength={maxLength}
      placeholder={placeholder}
      onChange={onChange}
      style={{ width: 220, flex: '0 0 auto' }}
    />
  </div>
);

function requestMessage(error: unknown) {
  if (!error) return '请求失败';
  const candidate = error as {
    message?: string;
    response?: { data?: { msg?: string } };
  };
  return candidate.response?.data?.msg || candidate.message || '请求失败';
}

export default MembershipAdmin;
