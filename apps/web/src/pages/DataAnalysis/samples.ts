import type { Dataset } from './types';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function createSalesSample(): Dataset {
  const regions = ['华东', '华南', '华北'];
  const categories = ['办公用品', '数码配件'];
  const channels = ['线上', '门店'];
  const rows: Dataset['rows'] = [];
  regions.forEach((region, regionIndex) => {
    categories.forEach((category, categoryIndex) => {
      for (let month = 1; month <= 12; month++) {
        const season = [1.0, 0.86, 0.94, 1.02, 1.08, 1.2, 1.12, 1.05, 1.1, 1.16, 1.32, 1.48][month - 1];
        const base = (regionIndex === 0 ? 86000 : regionIndex === 1 ? 69000 : 56000) * (categoryIndex === 0 ? 1 : 0.72);
        const sales = Math.round(base * season + (month % 3) * 2100 + regionIndex * 900);
        const profit = Math.round(sales * (categoryIndex === 0 ? 0.23 : 0.31) - (month === 4 ? 2300 : 0));
        const orders = Math.round(sales / (categoryIndex === 0 ? 480 : 620));
        rows.push({
          月份: `2026-${pad(month)}`,
          区域: region,
          品类: category,
          渠道: month % 2 === 0 ? channels[0] : channels[1],
          销售额: sales,
          利润: profit,
          订单数: orders,
          客单价: Math.round(sales / Math.max(1, orders)),
          满意度: Number((4.1 + (month % 5) * 0.12 - regionIndex * 0.04).toFixed(2)),
        });
      }
    });
  });
  rows.push({ 月份: '2026-09', 区域: '华东', 品类: '办公用品', 渠道: '线上', 销售额: null, 利润: 15200, 订单数: 331, 客单价: 491, 满意度: 4.35 });
  rows.push(rows[14]);
  return {
    fileName: '示例_2026年区域销售数据.xlsx',
    sheetName: '销售明细',
    columns: ['月份', '区域', '品类', '渠道', '销售额', '利润', '订单数', '客单价', '满意度'],
    rows,
  };
}

export function createGrowthSample(): Dataset {
  const rows: Dataset['rows'] = [];
  const start = new Date(2026, 4, 1);
  for (let index = 0; index < 60; index++) {
    const date = new Date(start.getTime() + index * 86400_000);
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    const newUsers = Math.round(420 + index * 8.2 + Math.sin(index / 4) * 68 + (weekend ? 95 : 0));
    const activeUsers = Math.round(newUsers * (2.1 + index * 0.006) + 180);
    const retention = Number((0.34 + index * 0.0018 + Math.cos(index / 6) * 0.025).toFixed(4));
    const revenue = Math.round(activeUsers * (0.17 + (index % 7) * 0.004));
    rows.push({
      日期: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
      渠道: ['自然搜索', '内容推荐', '活动投放'][index % 3],
      新增用户: newUsers,
      活跃用户: activeUsers,
      次日留存率: retention,
      收入: revenue,
      付费率: Number((0.038 + index * 0.0005 + (index % 5) * 0.002).toFixed(4)),
    });
  }
  return {
    fileName: '示例_用户增长日报.csv',
    columns: ['日期', '渠道', '新增用户', '活跃用户', '次日留存率', '收入', '付费率'],
    rows,
  };
}

export function createOpsSample(): Dataset {
  const products = ['冷萃咖啡', '拿铁', '手冲单品', '可颂', '巴斯克蛋糕'];
  const stores = ['滨江店', '大学城店', '中心店', '社区店'];
  const rows: Dataset['rows'] = [];
  stores.forEach((store, storeIndex) => {
    products.forEach((product, productIndex) => {
      const visitors = 620 + (storeIndex + 1) * 120 - productIndex * 32;
      const conversion = Number((0.18 + (productIndex % 3) * 0.045 + storeIndex * 0.012).toFixed(3));
      const orders = Math.round(visitors * conversion);
      const price = [26, 32, 42, 18, 36][productIndex];
      rows.push({
        门店: store,
        产品: product,
        月份: ['2026-07', '2026-08', '2026-09'][storeIndex % 3],
        到店人数: visitors,
        转化率: conversion,
        订单数: orders,
        销售额: orders * price,
        评价分: Number((4.2 + (productIndex % 4) * 0.18 - storeIndex * 0.03).toFixed(2)),
      });
    });
  });
  return {
    fileName: '示例_门店运营分析.json',
    columns: ['门店', '产品', '月份', '到店人数', '转化率', '订单数', '销售额', '评价分'],
    rows,
  };
}
