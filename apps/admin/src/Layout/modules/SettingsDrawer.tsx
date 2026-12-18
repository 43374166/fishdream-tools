import React, { useState } from "react";
import { SideSheet, Radio, Divider, Typography, Dropdown, Button, Tabs, Toast } from "@douyinfe/semi-ui";
import { IconChevronDown } from "@douyinfe/semi-icons";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "@/store/store";
import { setLayoutMode, LayoutType } from "@/store/layoutSlice";
import { applyThemeModeWithTransition, applyPrimaryColor, applyBorderRadius, resetSettings, PRESET_COLORS } from "@/utils/theme";
import { ThemeMode, RadiusSize } from "@/store/themeSlice";
import { setLocale, LocaleType } from "@/store/localeSlice";
import { useI18n } from "@/utils/i18n";

const { Text, Title } = Typography;

interface Props {
  visible: boolean;
  onClose: () => void;
}

// 布局模式图形化示意图（类公司后台的布局选择器）
const LayoutDiagram: React.FC<{ mode: LayoutType }> = ({ mode }) => {
  const base = "p-0.5 w-full h-14 flex gap-0.5 border border-solid border-[var(--semi-color-border)] rounded-1 bg-[var(--semi-color-bg-1)]";
  const bar = "bg-[var(--semi-color-fill-0)] rounded-0.5";
  const content = "bg-[var(--semi-color-primary-light-hover)] rounded-0.5";
  const menu = "bg-[var(--semi-color-primary)] rounded-0.5";

  if (mode === "side") {
    return (
      <div className={base}>
        <div className={`w-1/4 ${menu}`} />
        <div className="flex-1 flex flex-col gap-0.5">
          <div className={`h-3 ${bar}`} />
          <div className={`flex-1 ${content}`} />
        </div>
      </div>
    );
  }

  if (mode === "top") {
    return (
      <div className={`${base} flex-col`}>
        <div className={`h-3 ${menu}`} />
        <div className={`flex-1 ${content}`} />
      </div>
    );
  }

  if (mode === "mix") {
    return (
      <div className={`${base} flex-col`}>
        <div className={`h-3 ${bar}`} />
        <div className="flex-1 flex gap-0.5">
          <div className={`w-1/4 ${menu}`} />
          <div className={`flex-1 ${content}`} />
        </div>
      </div>
    );
  }

  // top-mix
  return (
    <div className={`${base} flex-col`}>
      <div className={`h-3 ${bar} flex items-center gap-0.5 px-1`}>
        <div className="w-3 h-1.5 bg-[var(--semi-color-primary)] rounded-0.5" />
        <div className="w-3 h-1.5 bg-[var(--semi-color-primary)] rounded-0.5 opacity-50" />
      </div>
      <div className="flex-1 flex gap-0.5">
        <div className={`w-1/4 ${menu}`} />
        <div className={`flex-1 ${content}`} />
      </div>
    </div>
  );
};

const LAYOUT_OPTIONS: { key: LayoutType; labelKey: string }[] = [
  { key: "side", labelKey: "settings.side" },
  { key: "top", labelKey: "settings.top" },
  { key: "mix", labelKey: "settings.mix" },
  { key: "top-mix", labelKey: "settings.topMix" },
];

const SettingsDrawer: React.FC<Props> = ({ visible, onClose }) => {
  const dispatch = useDispatch();
  const { t, locale } = useI18n();
  const [tab, setTab] = useState<"appearance" | "layout">("appearance");

  const layoutMode = useSelector((state: RootState) => state.layout.mode);
  const themeMode = useSelector((state: RootState) => state.theme.mode);
  const primaryColor = useSelector((state: RootState) => state.theme.primaryColor);
  const borderRadius = useSelector((state: RootState) => state.theme.borderRadius);

  const handleThemeMode = (mode: ThemeMode) => {
    // 抽屉在右侧，圆形过渡默认从右上角扩散；与顶栏的下拉切换保持一致
    applyThemeModeWithTransition(mode, dispatch);
  };

  const handlePrimaryColor = (color: string) => {
    applyPrimaryColor(color, dispatch);
  };

  const handleLayoutMode = (mode: LayoutType) => {
    dispatch(setLayoutMode(mode));
  };

  const handleLocale = (next: LocaleType) => {
    dispatch(setLocale(next));
  };

  const handleBorderRadius = (size: RadiusSize) => {
    applyBorderRadius(size, dispatch);
  };

  const handleReset = () => {
    resetSettings(dispatch);
    Toast.success(t("settings.resetDone"));
  };

  return (
    <SideSheet
      title={t("settings.title")}
      visible={visible}
      placement="right"
      onCancel={onClose}
      width={500}
      footer={
        <div className="flex flex-col gap-2">
          <Button block theme="light" type="tertiary" onClick={handleReset}>
            {t("settings.reset")}
          </Button>
          <Text type="tertiary" size="small" className="block text-center">
            {locale === "zh-CN" ? "设置自动保存" : "Settings are saved automatically"}
          </Text>
        </div>
      }
    >
      {/* 左右切换：外观 / 布局 */}
      <Tabs
        activeKey={tab}
        onChange={(key) => setTab(key as "appearance" | "layout")}
        tabList={[
          { tab: t("settings.appearance"), itemKey: "appearance" },
          { tab: t("settings.layout"), itemKey: "layout" },
        ]}
        className="!mb-4"
      />

      {tab === "appearance" ? (
        <div className="flex flex-col gap-6">
          {/* 主题模式 */}
          <section>
            <Title heading={6} className="!mb-3">{t("settings.themeMode")}</Title>
            <Radio.Group
              type="button"
              value={themeMode}
              onChange={(e) => handleThemeMode(e.target.value as ThemeMode)}
              className="flex flex-col gap-3"
            >
              <Radio value="light">{t("settings.light")}</Radio>
              <Radio value="dark">{t("settings.dark")}</Radio>
              <Radio value="system">{t("settings.system")}</Radio>
            </Radio.Group>
          </section>

          <Divider margin="0" />

          {/* 主题色 */}
          <section>
            <Title heading={6} className="!mb-3">{t("settings.themeColor")}</Title>
            <div className="flex items-center gap-3">
              {PRESET_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => handlePrimaryColor(color)}
                  className="w-6 h-6 rounded-full cursor-pointer border-2 border-solid transition-transform duration-150 hover:scale-110"
                  style={{
                    backgroundColor: color,
                    borderColor: primaryColor === color ? "var(--semi-color-text-0)" : "transparent",
                  }}
                  aria-label={color}
                />
              ))}
            </div>
          </section>

          <Divider margin="0" />

          {/* 全局圆角 */}
          <section>
            <Title heading={6} className="!mb-3">{t("settings.radius")}</Title>
            <Radio.Group
              type="button"
              value={borderRadius}
              onChange={(e) => handleBorderRadius(e.target.value as RadiusSize)}
            >
              <Radio value="small">{t("settings.radiusSmall")}</Radio>
              <Radio value="medium">{t("settings.radiusMedium")}</Radio>
              <Radio value="large">{t("settings.radiusLarge")}</Radio>
            </Radio.Group>
          </section>

          <Divider margin="0" />

          {/* 语言（下拉选择，带选中态） */}
          <section>
            <Title heading={6} className="!mb-3">{t("settings.language")}</Title>
            <Dropdown
              trigger="click"
              position="bottomLeft"
              render={
                <Dropdown.Menu>
                  <Dropdown.Item
                    selected={locale === "zh-CN"}
                    onClick={() => handleLocale("zh-CN")}
                  >
                    简体中文
                  </Dropdown.Item>
                  <Dropdown.Item
                    selected={locale === "en-US"}
                    onClick={() => handleLocale("en-US")}
                  >
                    English
                  </Dropdown.Item>
                </Dropdown.Menu>
              }
            >
              <Button block icon={<IconChevronDown />} iconPosition="right">
                {locale === "zh-CN" ? "简体中文" : "English"}
              </Button>
            </Dropdown>
          </section>
        </div>
      ) : (
        <div>
          {/* 布局模式（图形化选择器） */}
          <div className="grid grid-cols-2 gap-3">
            {LAYOUT_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => handleLayoutMode(option.key)}
                className={`flex flex-col gap-1.5 items-center p-2 rounded-2 border-2 border-solid cursor-pointer transition-all duration-150 bg-[var(--semi-color-bg-0)] ${
                  layoutMode === option.key
                    ? "border-[var(--semi-color-primary)]"
                    : "border-transparent hover:border-[var(--semi-color-border)]"
                }`}
              >
                <LayoutDiagram mode={option.key} />
                <Text size="small" className={layoutMode === option.key ? "text-[var(--semi-color-primary)]" : ""}>
                  {t(option.labelKey)}
                </Text>
              </button>
            ))}
          </div>
        </div>
      )}
    </SideSheet>
  );
};

export default SettingsDrawer;
