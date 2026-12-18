import React from "react";
import {
  IconApartment,
  IconCode,
  IconComment,
  IconFile,
  IconFolderOpen,
  IconHistory,
  IconHome,
  IconList,
  IconMail,
  IconSetting,
  IconUpload,
  IconUser,
  IconUserGroup,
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
    AIAdmin: <IconSetting />,
    AdminUsers: <IconUserGroup />,
    MailAdmin: <IconMail />,
    MembershipAdmin: <IconUser />,
    MembershipUsersAdmin: <IconUserGroup />,
    QQLoginAdmin: <IconUser />,
    Message: <IconComment />,
    Editor: <IconCode />,
    Setting: <IconSetting />,
    System: <IconSetting />,
    Dict: <IconList />,
    Menu: <IconList />,
    Upload: <IconUpload />,
    File: <IconFile />,
    Dept: <IconApartment />,
    User: <IconUser />,
    Role: <IconUserGroup />,
    OperationLog: <IconHistory />,
  };

  return (component && iconMap[component]) || <IconList />;
}
