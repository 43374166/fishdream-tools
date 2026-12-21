import React from "react";
import {
  IconApartment,
  IconApps,
  IconArticle,
  IconCalendarClockStroked,
  IconCode,
  IconComment,
  IconFontColor,
  IconFile,
  IconFolderOpen,
  IconGift,
  IconGridStroked,
  IconHistogram,
  IconHistory,
  IconHome,
  IconImage,
  IconKey,
  IconList,
  IconServer,
  IconSetting,
  IconUpload,
  IconUser,
  IconUserGroup,
  IconVideo,
} from "@douyinfe/semi-icons";

/**
 * 菜单没有配置 icon 时的兜底图标。
 *
 * 后端 sys_menu.icon 允许为空；桌面侧边栏与手机抽屉必须使用同一套兜底，
 * 否则会出现「电脑有图标、手机只有文字」或同一菜单两套图标的问题。
 */
export function getMenuFallbackIcon(component?: string): React.ReactNode {
  const iconMap: Record<string, React.ReactNode> = {
    Home: <IconHome />,
    Root: <IconFolderOpen />,
    Textile: <IconFolderOpen />,
    FactoryOrders: <IconList />,
    MachineMonitor: <IconServer />,
    Staff: <IconUser />,
    Ad: <IconGift />,
    Message: <IconComment />,
    Editor: <IconCode />,
    Gadgets: <IconApps />,
    GadgetsGroup: <IconApps />,
    GadgetQrCode: <IconGridStroked />,
    GadgetDateReminder: <IconCalendarClockStroked />,
    GadgetBigScreenText: <IconFontColor />,
    GadgetCutoutGrid: <IconImage />,
    WechatArticle: <IconArticle />,
    DataAnalysis: <IconHistogram />,
    PhotoPlan: <IconImage />,
    VideoPlan: <IconVideo />,
    Feedback: <IconComment />,
    Performance: <IconHistogram />,
    Setting: <IconSetting />,
    System: <IconSetting />,
    Dict: <IconList />,
    Menu: <IconList />,
    Upload: <IconUpload />,
    File: <IconFile />,
    MarkdownDocument: <IconFile />,
    MarkdownImage: <IconImage />,
    Dept: <IconApartment />,
    User: <IconUser />,
    Role: <IconUserGroup />,
    License: <IconKey />,
    OperationLog: <IconHistory />,
  };

  return (component && iconMap[component]) || <IconList />;
}
