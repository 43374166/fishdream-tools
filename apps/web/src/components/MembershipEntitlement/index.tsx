import React, { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  IconArrowRight,
  IconCrownStroked,
  IconGiftStroked,
  IconInfoCircle,
  IconLockStroked,
} from '@douyinfe/semi-icons';
import { refreshMembershipStatus } from '@/store/membershipSlice';
import type { AppDispatch, RootState } from '@/store/store';
import './index.scss';

export type MembershipEntitlementTone = 'member' | 'free' | 'info' | 'warning';

export interface MembershipEntitlementItem {
  label: string;
  value: React.ReactNode;
  accent?: boolean;
}

interface MembershipEntitlementCardProps {
  tone?: MembershipEntitlementTone;
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  items?: MembershipEntitlementItem[];
  notice?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
  className?: string;
}

function toneIcon(tone: MembershipEntitlementTone) {
  switch (tone) {
    case 'member':
      return <IconCrownStroked />;
    case 'free':
      return <IconGiftStroked />;
    case 'warning':
      return <IconLockStroked />;
    default:
      return <IconInfoCircle />;
  }
}

export const MembershipEntitlementCard: React.FC<
  MembershipEntitlementCardProps
> = ({
  tone = 'info',
  eyebrow = '会员权益',
  title,
  description,
  items,
  notice,
  actionLabel,
  onAction,
  compact = false,
  className = '',
}) => (
  <section
    className={`membership-entitlement membership-entitlement--${tone} ${
      compact ? 'is-compact' : ''
    } ${className}`.trim()}
  >
    <div className="membership-entitlement__head">
      <span className="membership-entitlement__icon">
        {toneIcon(tone)}
      </span>
      <div className="membership-entitlement__heading">
        <span className="membership-entitlement__eyebrow">{eyebrow}</span>
        <strong>{title}</strong>
      </div>
      {actionLabel && onAction ? (
        <button
          type="button"
          className="membership-entitlement__action"
          onClick={onAction}
        >
          {actionLabel}
          <IconArrowRight />
        </button>
      ) : null}
    </div>

    {description ? (
      <p className="membership-entitlement__description">{description}</p>
    ) : null}

    {items?.length ? (
      <div className="membership-entitlement__items">
        {items.map((item) => (
          <div
            key={item.label}
            className={`membership-entitlement__item ${
              item.accent ? 'is-accent' : ''
            }`}
          >
            <span>{item.label}</span>
            <strong>{item.value}</strong>
          </div>
        ))}
      </div>
    ) : null}

    {notice ? (
      <div className="membership-entitlement__notice">{notice}</div>
    ) : null}
  </section>
);

interface AiEntitlementHintProps {
  feature: string;
  featureKey?: keyof Api.Membership.Features;
  note?: React.ReactNode;
  className?: string;
  compact?: boolean;
}

export interface PlanQuotaSnapshot {
  member: boolean;
  superAdmin?: boolean;
  freeMonthlyAiLimit: number;
  memberMonthlyAiLimit?: number;
  monthlyAiLimit?: number;
  monthlyAiUsed?: number;
  remainingAi: number;
  projectLimit: number;
  freeProjectLimit?: number;
  memberProjectLimit?: number;
  projectsUsed: number;
}

function planAiLimit(quota: PlanQuotaSnapshot): number {
  if (typeof quota.monthlyAiLimit === 'number') return quota.monthlyAiLimit;
  if (quota.member) return quota.memberMonthlyAiLimit ?? -1;
  return quota.freeMonthlyAiLimit;
}

export function getPlanQuotaChipText(
  quota: PlanQuotaSnapshot | null
): string {
  if (!quota) return '正在读取账号额度';
  const aiLimit = planAiLimit(quota);
  const aiValue =
    aiLimit < 0 ? '不限' : `剩余 ${Math.max(0, quota.remainingAi)}/${aiLimit}`;
  if (quota.member) return `会员 · AI ${aiValue}`;
  return `免费版 · AI ${aiValue}`;
}

export function getPlanQuotaWorkspaceText(
  quota: PlanQuotaSnapshot
): string {
  const aiLimit = planAiLimit(quota);
  const projectLimit = quota.projectLimit;
  const aiText =
    aiLimit < 0
      ? '不限'
      : quota.remainingAi <= 0
        ? `剩余 0/${aiLimit}`
        : `剩余 ${quota.remainingAi}/${aiLimit}`;
  const projectText =
    projectLimit < 0
      ? '不限'
      : `${quota.projectsUsed}/${projectLimit}`;
  if (quota.member && aiLimit < 0 && projectLimit < 0) {
    return '会员账号 · AI 生成与项目数量不限';
  }
  return `${
    quota.member ? '会员账号' : '免费账号'
  } · 本月 AI ${aiText} · 项目 ${projectText}`;
}

interface PlanQuotaEntitlementCardProps {
  quota: PlanQuotaSnapshot | null;
  featureLabel: string;
  onOpenMembership: () => void;
  className?: string;
  compact?: boolean;
  guest?: boolean;
}

export const PlanQuotaEntitlementCard: React.FC<
  PlanQuotaEntitlementCardProps
> = ({
  quota,
  featureLabel,
  onOpenMembership,
  className = '',
  compact = true,
  guest = false,
}) => {
  if (guest) {
    return (
      <MembershipEntitlementCard
        compact={compact}
        className={className}
        tone="info"
        eyebrow="游客模式"
        title="本地创作已开放"
        description="可直接使用本地模板生成与编辑；AI 生成、云端保存、导出与分享需登录。"
        actionLabel="登录后解锁"
        onAction={onOpenMembership}
      />
    );
  }
  if (!quota) {
    return (
      <MembershipEntitlementCard
        compact={compact}
        className={className}
        tone="info"
        eyebrow="AI 权益"
        title="正在读取本月 AI 权益"
        description="正在同步免费额度、项目数量与会员状态…"
        actionLabel="查看会员权益"
        onAction={onOpenMembership}
      />
    );
  }

  const aiLimit = planAiLimit(quota);
  const projectLimit = quota.projectLimit;
  const aiExhausted = aiLimit >= 0 && quota.remainingAi <= 0;
  const projectExhausted =
    projectLimit >= 0 && quota.projectsUsed >= projectLimit;
  const warnings: string[] = [];
  if (aiExhausted) {
    warnings.push(
      quota.member
        ? '本月会员 AI 生成次数已用完，仍可使用本地模板创建；可联系管理员调整会员额度。'
        : '本月免费 AI 生成次数已用完，仍可使用本地模板创建；开通会员后可提升 AI 生成次数。'
    );
  }
  if (projectExhausted) {
    warnings.push(
      quota.member
        ? `会员项目数量已达 ${quota.projectsUsed}/${projectLimit} 个，请联系管理员调整额度，已有项目仍可继续编辑。`
        : `项目数量已达 ${quota.projectsUsed}/${projectLimit} 个，开通会员后可提升项目数量，已有项目仍可继续编辑。`
    );
  }

  const freeAiLimit = quota.freeMonthlyAiLimit;
  const freeProjectLimit = quota.freeProjectLimit ?? projectLimit;
  const freeProjectDescription =
    freeProjectLimit < 0
      ? '项目数量不限'
      : freeProjectLimit === 0
        ? '当前不能保存项目'
        : `最多保存 ${freeProjectLimit} 个项目`;
  const freeDescription = `免费版每月 AI 生成 ${
    freeAiLimit < 0 ? '不限次数' : `${freeAiLimit} 次`
  }，${freeProjectDescription}；本地模板生成不消耗 AI 次数。`;
  const memberDescription = `会员当前权益：本月 AI 生成 ${
    aiLimit < 0 ? '不限次数' : `剩余 ${quota.remainingAi}/${aiLimit} 次`
  }，项目数量 ${
    projectLimit < 0
      ? '不限数量'
      : `${quota.projectsUsed}/${projectLimit} 个`
  }；本地模板同样不扣 AI 次数。`;
  const memberUnlimited = aiLimit < 0 && projectLimit < 0;

  return (
    <MembershipEntitlementCard
      compact={compact}
      className={className}
      tone={
        aiExhausted || projectExhausted
          ? 'warning'
          : quota.member
            ? 'member'
            : 'free'
      }
      eyebrow="AI 权益"
      title={
        quota.member
          ? quota.superAdmin
            ? `管理员账号 · ${featureLabel} AI 与项目不限`
            : memberUnlimited
              ? `${featureLabel} · AI 生成与项目数量不限`
              : `${featureLabel} · 会员权益已生效`
          : `免费版 · ${featureLabel} AI ${
              aiLimit < 0 ? '不限次数' : `剩余 ${Math.max(0, quota.remainingAi)} 次`
            }`
      }
      description={quota.member ? memberDescription : freeDescription}
      items={[
        {
          label: '本月 AI 生成',
          value:
            aiLimit < 0
              ? '不限次数'
              : `剩余 ${Math.max(0, quota.remainingAi)}/${aiLimit} 次`,
          accent: true,
        },
        {
          label: '项目数量',
          value:
            projectLimit < 0
              ? '不限数量'
              : `${quota.projectsUsed}/${projectLimit} 个`,
        },
      ]}
      notice={warnings.length ? warnings.join(' ') : undefined}
      actionLabel="查看会员权益"
      onAction={onOpenMembership}
    />
  );
};

/**
 * 用于当前对所有登录用户开放、不占用其它模块 AI 配额的 AI 功能。
 * 文案始终与后端实际校验保持一致，避免把免费可用的功能误标成会员专享。
 */
export const AiEntitlementHint: React.FC<AiEntitlementHintProps> = ({
  feature,
  featureKey,
  note,
  className = '',
  compact = true,
}) => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { status: membership, loading, error } = useSelector(
    (state: RootState) => state.membership
  );

  useEffect(() => {
    if (!membership && !loading) {
      dispatch(refreshMembershipStatus() as any);
    }
  }, [dispatch, loading, membership]);

  const active = Boolean(membership?.active || membership?.superadmin);
  const pending = !membership && (loading || !error);
  const featureMemberOnly = Boolean(
    featureKey && membership?.features?.[featureKey]
  );
  let tone: MembershipEntitlementTone = active
    ? 'member'
    : featureMemberOnly
      ? 'warning'
      : 'info';

  let title = `${feature} · 当前向所有登录用户开放`;
  let description: React.ReactNode =
    '使用当前功能不占用合同审计、拍照策划或视频策划的免费 AI 额度。';

  if (pending) {
    title = `正在读取 ${feature} 的 AI 权益`;
    description = '读取完成后会显示会员状态与可用范围。';
  } else if (active) {
    title = membership?.superadmin
      ? `管理员账号 · ${feature}可直接使用`
      : `会员权益已生效 · ${feature}可直接使用`;
    description =
      '会员账号可使用全部已解锁功能，合同审计、拍照策划、视频策划与小工具导出按各自会员规则执行。';
  } else if (featureMemberOnly) {
    title = `${feature} · 会员专享功能`;
    description = '当前账号为免费版，开通会员后可解锁该 AI 功能。';
  } else if (!membership && error) {
    title = `${feature} · 当前可直接使用`;
    description = '会员状态暂未读取成功，当前功能仍可使用；完整权益以会员页面为准。';
  }

  return (
    <MembershipEntitlementCard
      compact={compact}
      className={`ai-entitlement-hint ${className}`.trim()}
      tone={tone}
      eyebrow="AI 权益"
      title={title}
      description={
        <>
          {description}
          {note ? <> {note}</> : null}
        </>
      }
      actionLabel="查看会员权益"
      onAction={() => navigate('/profile?tab=membership')}
    />
  );
};

export default MembershipEntitlementCard;
