import React from 'react';
import { Tag } from '@douyinfe/semi-ui';
import type { TagColor } from '@douyinfe/semi-ui/lib/es/tag/interface';

const RISK_META: Record<string, { label: string; color: TagColor }> = {
  high: { label: '高风险', color: 'red' },
  medium: { label: '中风险', color: 'orange' },
  low: { label: '低风险', color: 'green' },
};

const RiskBadge: React.FC<{ level?: string; compact?: boolean }> = ({ level = 'medium', compact }) => {
  const meta = RISK_META[level] ?? RISK_META.medium;
  return (
    <Tag color={meta.color} size={compact ? 'small' : 'large'} shape="circle">
      {meta.label}
    </Tag>
  );
};

export default RiskBadge;
