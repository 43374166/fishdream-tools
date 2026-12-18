import { defineConfig, presetAttributify, presetWind3 } from 'unocss'

export default defineConfig({
  presets: [
    presetWind3(),
    presetAttributify(),
  ],
  // 自定义规则
  rules: [
    // 自定义 bg-rgba 动态工具类
    [
      /^bg-rgba-(\d+)-(\d+)-(\d+)-([\d.]+)$/, // 匹配 bg-rgba-255-100-50-0.5
      ([, r, g, b, a]) => ({
        'background-color': `rgba(${r}, ${g}, ${b}, ${a})`
      })
    ],
    // 可选的扩展：添加 text-rgba 动态工具类
    [
      /^text-rgba-(\d+)-(\d+)-(\d+)-([\d.]+)$/,
      ([, r, g, b, a]) => ({
        color: `rgba(${r}, ${g}, ${b}, ${a})`
      })
    ]
  ],
  // 自定义快捷方式
  shortcuts: {
    'btn': 'px-4 py-2 rounded bg-blue-500 text-white hover:bg-blue-600',
    'flex-center': 'flex justify-center items-center'
  }
})
