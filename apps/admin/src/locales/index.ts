// locales/index.ts —— 语言包入口
import zhCN from './zh-CN';
import enUS from './en-US';
import type { LocaleType } from '@/store/localeSlice';

export const messages: Record<LocaleType, Record<string, unknown>> = {
  'zh-CN': zhCN,
  'en-US': enUS,
};

export type LocaleMessages = typeof zhCN;
export type LocaleKey = string;
