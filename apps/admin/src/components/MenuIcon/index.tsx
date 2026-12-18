// MenuIcon 菜单图标统一渲染：semi:IconXxx -> 系统图标；/uploads|http -> 图片；其余兼容旧 SVG 字符串
import React from "react";
import { Icon } from "@douyinfe/semi-ui";
import {
  IconHome,
  IconUser,
  IconUserGroup,
  IconSetting,
  IconServer,
  IconFolderOpen,
  IconUpload,
  IconFile,
  IconImage,
  IconVideo,
  IconMusic,
  IconCode,
  IconHistogram,
  IconList,
  IconCloud,
  IconEdit,
  IconDelete,
  IconSearch,
  IconBell,
  IconLanguage,
  IconCalendar,
  IconLock,
  IconKey,
  IconComment,
  IconStar,
  IconCart,
  IconComponent,
  IconDescend,
  IconRefresh,
  IconPlus,
  IconSave,
  IconDownload,
  IconCopy,
  IconCamera,
  IconGlobe,
  IconHelpCircle,
  IconMail,
  IconLink,
  IconPieChart2Stroked,
  IconBookmark,
  IconGift,
  IconOrderedList,
  IconHistory,
  IconShield,
  IconMapPin,
  IconHeartStroked,
  IconTreeTriangleDown,
  IconApps,
} from "@douyinfe/semi-icons";

// 系统图标注册表（菜单图标选择器与侧边栏渲染共用）
export const SYSTEM_ICONS: { key: string; label: string; component: React.ComponentType<any> }[] = [
  { key: "IconHome", label: "首页", component: IconHome },
  { key: "IconUser", label: "用户", component: IconUser },
  { key: "IconUserGroup", label: "用户组", component: IconUserGroup },
  { key: "IconSetting", label: "设置", component: IconSetting },
  { key: "IconServer", label: "服务器", component: IconServer },
  { key: "IconFolderOpen", label: "文件夹", component: IconFolderOpen },
  { key: "IconUpload", label: "上传", component: IconUpload },
  { key: "IconFile", label: "文件", component: IconFile },
  { key: "IconImage", label: "图片", component: IconImage },
  { key: "IconVideo", label: "视频", component: IconVideo },
  { key: "IconMusic", label: "音乐", component: IconMusic },
  { key: "IconCode", label: "代码", component: IconCode },
  { key: "IconHistogram", label: "柱状图", component: IconHistogram },
  { key: "IconPieChart2Stroked", label: "饼图", component: IconPieChart2Stroked },
  { key: "IconList", label: "列表", component: IconList },
  { key: "IconOrderedList", label: "有序列表", component: IconOrderedList },
  { key: "IconApps", label: "应用", component: IconApps },
  { key: "IconCloud", label: "云", component: IconCloud },
  { key: "IconEdit", label: "编辑", component: IconEdit },
  { key: "IconDelete", label: "删除", component: IconDelete },
  { key: "IconSearch", label: "搜索", component: IconSearch },
  { key: "IconBell", label: "通知", component: IconBell },
  { key: "IconLanguage", label: "语言", component: IconLanguage },
  { key: "IconCalendar", label: "日历", component: IconCalendar },
  { key: "IconLock", label: "锁定", component: IconLock },
  { key: "IconKey", label: "钥匙", component: IconKey },
  { key: "IconComment", label: "评论", component: IconComment },
  { key: "IconStar", label: "收藏", component: IconStar },
  { key: "IconHeartStroked", label: "爱心", component: IconHeartStroked },
  { key: "IconCart", label: "购物车", component: IconCart },
  { key: "IconComponent", label: "组件", component: IconComponent },
  { key: "IconDescend", label: "展开", component: IconDescend },
  { key: "IconTreeTriangleDown", label: "树形", component: IconTreeTriangleDown },
  { key: "IconRefresh", label: "刷新", component: IconRefresh },
  { key: "IconPlus", label: "新增", component: IconPlus },
  { key: "IconSave", label: "保存", component: IconSave },
  { key: "IconDownload", label: "下载", component: IconDownload },
  { key: "IconCopy", label: "复制", component: IconCopy },
  { key: "IconCamera", label: "相机", component: IconCamera },
  { key: "IconGlobe", label: "全球", component: IconGlobe },
  { key: "IconHelpCircle", label: "帮助", component: IconHelpCircle },
  { key: "IconMail", label: "邮件", component: IconMail },
  { key: "IconLink", label: "链接", component: IconLink },
  { key: "IconBookmark", label: "书签", component: IconBookmark },
  { key: "IconGift", label: "礼物", component: IconGift },
  { key: "IconShield", label: "盾牌", component: IconShield },
  { key: "IconMapPin", label: "定位", component: IconMapPin },
  { key: "IconHistory", label: "历史/日志", component: IconHistory },
];

const systemIconMap = Object.fromEntries(
  SYSTEM_ICONS.map((item) => [item.key, item.component])
);

const ICON_PREFIX = "semi:";

export const encodeSystemIcon = (key: string) => `${ICON_PREFIX}${key}`;
export const isSystemIcon = (icon?: string) => !!icon && icon.startsWith(ICON_PREFIX);
export const isImageIcon = (icon?: string) =>
  !!icon && (icon.startsWith("/uploads/") || icon.startsWith("http"));

interface MenuIconProps {
  icon?: string;
  size?: "default" | "small" | "large" | "extra-large";
}

/** 菜单图标统一渲染入口（侧边栏 / 顶栏 / 菜单管理预览共用） */
export const MenuIcon: React.FC<MenuIconProps> = ({ icon, size = "default" }) => {
  if (!icon) return null;

  if (isSystemIcon(icon)) {
    const Comp = systemIconMap[icon.slice(ICON_PREFIX.length)];
    if (Comp) return <Comp size={size} />;
    return <IconList size={size} />;
  }

  if (isImageIcon(icon)) {
    return <img src={icon} alt="" className="w-4 h-4 object-contain inline-block align-middle" />;
  }

  // 兼容旧的 SVG 字符串
  return <Icon svg={icon} size={size} />;
};

export default MenuIcon;
