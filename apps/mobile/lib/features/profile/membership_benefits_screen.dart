import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/models/user_models.dart';
import '../../core/user/user_store.dart';
import '../../core/widgets/motion.dart';
import '../../core/widgets/premium_widgets.dart';

class MembershipBenefitsScreen extends StatefulWidget {
  const MembershipBenefitsScreen({super.key});

  @override
  State<MembershipBenefitsScreen> createState() =>
      _MembershipBenefitsScreenState();
}

class _MembershipBenefitsScreenState extends State<MembershipBenefitsScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) context.read<UserStore>().ensureLoaded();
    });
  }

  @override
  Widget build(BuildContext context) {
    final store = context.watch<UserStore>();
    final status = store.membership;
    final scheme = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(title: const Text('会员权益说明')),
      body: PageBackdrop(
        child: status == null
            ? _buildLoadingOrError(context, store)
            : RefreshIndicator(
                onRefresh: store.refresh,
                child: ListView(
                  physics: const BouncingScrollPhysics(
                    parent: AlwaysScrollableScrollPhysics(),
                  ),
                  padding: const EdgeInsets.fromLTRB(18, 8, 18, 36),
                  children: [
                    Entrance(child: _MembershipHero(status: status)),
                    const SizedBox(height: 22),
                    const SectionTitle(
                      title: '免费版与会员版对照',
                      subtitle: '以下额度与开关均由服务端会员配置实时提供',
                    ),
                    const SizedBox(height: 12),
                    ..._benefitGroups(status.features).asMap().entries.map(
                      (entry) => Padding(
                        padding: const EdgeInsets.only(bottom: 13),
                        child: Entrance(
                          delay: Duration(milliseconds: 60 + entry.key * 45),
                          child: _BenefitGroupCard(group: entry.value),
                        ),
                      ),
                    ),
                    PremiumCard(
                      padding: const EdgeInsets.all(16),
                      backgroundColor: scheme.primary.withValues(alpha: 0.07),
                      borderColor: scheme.primary.withValues(alpha: 0.18),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Icon(
                            Icons.info_outline_rounded,
                            color: scheme.primary,
                            size: 20,
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              '本地模板生成不消耗 AI 次数；会员状态、项目上限与 AI 配额以账号实际权益为准。会员权益仅限当前账号使用。',
                              style: Theme.of(context).textTheme.bodySmall
                                  ?.copyWith(
                                    color: scheme.onSurfaceVariant,
                                    height: 1.6,
                                  ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
      ),
    );
  }

  Widget _buildLoadingOrError(BuildContext context, UserStore store) {
    if (store.loading) {
      return const Center(child: CircularProgressIndicator());
    }
    return EmptyState(
      icon: Icons.workspace_premium_outlined,
      title: '暂时无法读取会员权益',
      message: store.error ?? '请检查网络连接后重试',
      action: FilledButton.icon(
        onPressed: store.refresh,
        icon: const Icon(Icons.refresh_rounded),
        label: const Text('重新加载'),
      ),
    );
  }
}

class _MembershipHero extends StatelessWidget {
  const _MembershipHero({required this.status});

  final MembershipStatus status;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.all(22),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(24),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: status.isMember
              ? [const Color(0xFF172038), const Color(0xFF304878)]
              : [
                  scheme.primary.withValues(alpha: 0.92),
                  scheme.primary.withValues(alpha: 0.68),
                ],
        ),
        boxShadow: [
          BoxShadow(
            color: scheme.primary.withValues(alpha: 0.22),
            blurRadius: 28,
            offset: const Offset(0, 12),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(
                Icons.workspace_premium_rounded,
                color: Color(0xFFFFD36E),
                size: 27,
              ),
              const SizedBox(width: 9),
              Expanded(
                child: Text(
                  status.isMember ? status.planName : '免费版',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 21,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 5,
                ),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.14),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  status.superadmin
                      ? '超级管理员'
                      : status.isMember
                      ? '已生效'
                      : '基础权益',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Text(
            status.superadmin
                ? '拥有全部功能与不限量权益'
                : status.permanent
                ? '永久有效'
                : status.isMember && status.expiresAt.isNotEmpty
                ? '有效期至 ${status.expiresAt}'
                : '升级会员可解锁更高 AI 配额与项目数量',
            style: TextStyle(
              color: Colors.white.withValues(alpha: 0.82),
              height: 1.5,
              fontSize: 13,
            ),
          ),
          if (status.monthlyQuota > 0) ...[
            const SizedBox(height: 18),
            Row(
              children: [
                const Text(
                  '本月合同审计',
                  style: TextStyle(color: Colors.white70, fontSize: 12),
                ),
                const Spacer(),
                Text(
                  '${status.monthlyUsed} / ${status.monthlyQuota}',
                  style: const TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w700,
                    fontSize: 12,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            ClipRRect(
              borderRadius: BorderRadius.circular(99),
              child: LinearProgressIndicator(
                value: (status.monthlyUsed / status.monthlyQuota).clamp(0, 1),
                minHeight: 6,
                color: const Color(0xFFFFD36E),
                backgroundColor: Colors.white.withValues(alpha: 0.18),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _BenefitGroup {
  const _BenefitGroup({
    required this.icon,
    required this.title,
    required this.description,
    required this.rows,
  });

  final IconData icon;
  final String title;
  final String description;
  final List<(String, String, String)> rows;
}

List<_BenefitGroup> _benefitGroups(MembershipFeatures f) {
  return [
    _BenefitGroup(
      icon: Icons.description_outlined,
      title: '合同智能审计',
      description: '扫描件、完整报告与历史记录保留按会员等级区分',
      rows: [
        (
          '每月审计次数',
          _quota(f.freeMonthlyAuditQuota),
          _quota(f.memberMonthlyAuditQuota),
        ),
        ('图片 / 扫描件审计', f.imageAuditRequired ? '不支持' : '可用', '可用'),
        ('完整报告', f.fullReportRequired ? '不支持' : '可用', '可用'),
        (
          '记录保留',
          _retention(f.historyFreeRetentionDays),
          _retention(f.historyMemberRetentionDays),
        ),
      ],
    ),
    _BenefitGroup(
      icon: Icons.camera_alt_outlined,
      title: '故事感拍照策划',
      description: '故事线、角色卡、场景、镜头与现场执行',
      rows: [
        (
          '每月 AI 生成',
          _quota(f.planFreeMonthlyAiQuota),
          _quota(f.planMemberMonthlyAiQuota),
        ),
        (
          '可保存项目',
          _projects(f.planFreeProjectLimit),
          _projects(f.planMemberProjectLimit),
        ),
        ('本地模板生成', '不扣 AI 次数', '不扣 AI 次数'),
      ],
    ),
    _BenefitGroup(
      icon: Icons.movie_creation_outlined,
      title: '视频策划',
      description: '分镜、站位、台词表情与现场拍摄计数',
      rows: [
        (
          '每月 AI 生成',
          _quota(f.videoPlanFreeMonthlyAiQuota),
          _quota(f.videoPlanMemberMonthlyAiQuota),
        ),
        (
          '可保存项目',
          _projects(f.videoPlanFreeProjectLimit),
          _projects(f.videoPlanMemberProjectLimit),
        ),
        ('本地模板生成', '不扣 AI 次数', '不扣 AI 次数'),
      ],
    ),
    _BenefitGroup(
      icon: Icons.image_outlined,
      title: '高清导出与 MD 转图',
      description: 'Markdown AI、图片库与高清长图导出能力',
      rows: [
        (
          '每日导出次数',
          '${f.gadgetFreeDailyQuota} 次/天',
          '${f.gadgetMemberDailyQuota} 次/天',
        ),
        (
          '最大输出画质',
          _maxEdge(f.gadgetFreeMaxLongEdge),
          _maxEdge(f.gadgetMemberMaxLongEdge),
        ),
        (
          '导出水印',
          f.gadgetFreeWatermarkEnabled ? '添加水印' : '无水印',
          f.gadgetMemberWatermarkEnabled ? '添加水印' : '无水印',
        ),
        ('Markdown AI', f.markdownAiRequired ? '会员可用' : '可用', '可用'),
      ],
    ),
    _BenefitGroup(
      icon: Icons.auto_awesome_outlined,
      title: '其他 AI 创作',
      description: '合同起草、数据分析、公众号与 PPT 生成',
      rows: [
        ('合同 AI 起草', f.contractDraftRequired ? '会员可用' : '可用', '可用'),
        ('数据分析 AI', f.dataAnalysisAiRequired ? '会员可用' : '可用', '可用'),
        ('公众号 AI', f.wechatArticleAiRequired ? '会员可用' : '可用', '可用'),
        ('PPT AI', f.pptAiRequired ? '会员可用' : '可用', '可用'),
      ],
    ),
  ];
}

String _quota(int value) => value < 0 ? '不限次数' : '$value 次/月';

String _projects(int value) {
  if (value < 0) return '不限数量';
  if (value == 0) return '不能保存';
  return '$value 个';
}

String _retention(int value) {
  if (value < 0) return '长期保留';
  if (value == 0) return '不保留';
  return '最近 $value 天';
}

String _maxEdge(int value) => value <= 0 ? '原图最高画质' : '长边 ≤ ${value}px';

class _BenefitGroupCard extends StatelessWidget {
  const _BenefitGroupCard({required this.group});

  final _BenefitGroup group;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return PremiumCard(
      padding: const EdgeInsets.all(17),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 38,
                height: 38,
                decoration: BoxDecoration(
                  color: scheme.primary.withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(group.icon, color: scheme.primary, size: 20),
              ),
              const SizedBox(width: 11),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      group.title,
                      style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 15,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      group.description,
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: scheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 15),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
            decoration: BoxDecoration(
              color: scheme.surfaceContainer,
              borderRadius: BorderRadius.circular(11),
            ),
            child: const Row(
              children: [
                Expanded(flex: 4, child: SizedBox()),
                Expanded(
                  flex: 3,
                  child: Text(
                    '免费版',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
                  ),
                ),
                Expanded(
                  flex: 3,
                  child: Text(
                    '会员版',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
                  ),
                ),
              ],
            ),
          ),
          for (var i = 0; i < group.rows.length; i++)
            Padding(
              padding: const EdgeInsets.only(top: 11, left: 4, right: 4),
              child: Row(
                children: [
                  Expanded(
                    flex: 4,
                    child: Text(
                      group.rows[i].$1,
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: scheme.onSurfaceVariant,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  Expanded(
                    flex: 3,
                    child: Text(
                      group.rows[i].$2,
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  Expanded(
                    flex: 3,
                    child: Text(
                      group.rows[i].$3,
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w800,
                        color: scheme.primary,
                      ),
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
