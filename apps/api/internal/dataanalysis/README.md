# 数据分析 AI 接口

该模块只提供可选的 AI 深度分析。Excel / CSV / TSV / JSON 的解析、列画像、统计、洞察、图表聚合和明细筛选均在浏览器本地完成。

## 接口

`POST /v1/api/data-analysis/analyze`

- 需要登录，使用平台现有的会话鉴权。
- 请求体上限 2MB，不允许直接上传原始表格文件。
- 请求包含：文件名、用户关注问题、最多 80 个字段画像、汇总指标、最多 30 行样例、最多 20 条本地发现。
- 服务端再次裁剪字符串、字段与数组长度，校验 AI 返回的固定 JSON 结构；无效 JSON 会自动重试一次。
- AI 使用后台配置的 DeepSeek 服务，API Key 不会下发到浏览器。

## 隐私边界

- 原始文件不会上传到服务器。
- AI 分析只发送字段统计摘要和最多 30 行样例，用户可以在点击 AI 分析前替换或筛选敏感数据。
- 不保存上传数据或分析结果，接口无数据库写入。
- 未配置或暂时无法访问 AI 时，本地画像、洞察、ECharts 图表、筛选和导出仍可正常使用。

## 返回结构

```json
{
  "headline": "一句话结论",
  "overview": "整体摘要",
  "keyFindings": [{ "title": "", "detail": "", "evidence": "" }],
  "risks": [{ "title": "", "detail": "", "severity": "高|中|低" }],
  "recommendations": [{ "title": "", "detail": "", "priority": "高|中|低" }],
  "chartIdeas": [{ "title": "", "type": "line|bar|pie|scatter", "x": "", "y": "", "aggregation": "sum|avg|count|none", "reason": "" }],
  "usage": { "promptTokens": 0, "completionTokens": 0, "model": "" }
}
```
