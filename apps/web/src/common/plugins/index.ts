import type { PluginOption } from 'vite';
import react from '@vitejs/plugin-react'
import progress from 'vite-plugin-progress';
import { setupUnocss } from './unocss';
import { performanceMonitorPlugin } from '../performanceMonitor';

/**
 * Vite 插件集合。
 *
 * 注意：Monaco 与 HTML/CDN 相关的插件在 vite.config.ts 里注册
 * （因为需要用到计算后的 `base`，见 build/plugin-monaco-workers.ts 的说明）。
 */
export function setupVitePlugins() {
  const plugins: PluginOption = [
    react(),
    progress(),
    setupUnocss(),
    performanceMonitorPlugin(),
  ];

  return plugins;
}
