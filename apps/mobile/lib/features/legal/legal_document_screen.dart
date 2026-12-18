import 'package:flutter/material.dart';

import '../../core/legal/legal_content.dart';
import '../../core/widgets/motion.dart';
import '../../core/widgets/premium_widgets.dart';

class LegalDocumentScreen extends StatefulWidget {
  const LegalDocumentScreen({super.key, required this.type});

  final LegalDocType type;

  @override
  State<LegalDocumentScreen> createState() => _LegalDocumentScreenState();
}

class _LegalDocumentScreenState extends State<LegalDocumentScreen> {
  final ScrollController _scrollController = ScrollController();
  double _progress = 0;

  @override
  void initState() {
    super.initState();
    _scrollController.addListener(_onScroll);
  }

  void _onScroll() {
    if (!_scrollController.hasClients) return;
    final max = _scrollController.position.maxScrollExtent;
    final next = max <= 0
        ? 0.0
        : (_scrollController.offset / max).clamp(0, 1).toDouble();
    if ((next - _progress).abs() > 0.005 && mounted) {
      setState(() => _progress = next);
    }
  }

  @override
  void dispose() {
    _scrollController
      ..removeListener(_onScroll)
      ..dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final document = legalDocumentFor(widget.type);
    final scheme = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(
        title: Text(document.title),
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(2),
          child: LinearProgressIndicator(
            value: _progress,
            minHeight: 2,
            backgroundColor: Colors.transparent,
          ),
        ),
      ),
      body: PageBackdrop(
        child: CustomScrollView(
          controller: _scrollController,
          physics: const BouncingScrollPhysics(
            parent: AlwaysScrollableScrollPhysics(),
          ),
          slivers: [
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(20, 14, 20, 12),
              sliver: SliverToBoxAdapter(
                child: Entrance(
                  child: PremiumCard(
                    padding: const EdgeInsets.all(22),
                    gradient: LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [
                        scheme.primary.withValues(alpha: 0.16),
                        scheme.surface.withValues(alpha: 0.9),
                      ],
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        AppPill(
                          label: '版本 ${document.version}',
                          color: scheme.primary,
                          icon: Icons.verified_outlined,
                        ),
                        const SizedBox(height: 16),
                        Text(
                          document.subtitle,
                          style: Theme.of(context).textTheme.headlineSmall
                              ?.copyWith(
                                fontWeight: FontWeight.w800,
                                letterSpacing: -0.4,
                              ),
                        ),
                        const SizedBox(height: 10),
                        Text(
                          '更新日期：${document.updatedAt}   ·   生效日期：${document.effectiveAt}',
                          style: Theme.of(context).textTheme.bodySmall
                              ?.copyWith(color: scheme.onSurfaceVariant),
                        ),
                        const SizedBox(height: 16),
                        for (final paragraph in document.intro) ...[
                          Text(
                            paragraph,
                            style: Theme.of(
                              context,
                            ).textTheme.bodyMedium?.copyWith(height: 1.75),
                          ),
                          if (paragraph != document.intro.last)
                            const SizedBox(height: 10),
                        ],
                      ],
                    ),
                  ),
                ),
              ),
            ),
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(20, 6, 20, 36),
              sliver: SliverList.separated(
                itemCount: document.sections.length,
                separatorBuilder: (_, _) => const SizedBox(height: 12),
                itemBuilder: (context, index) {
                  final section = document.sections[index];
                  return Entrance(
                    delay: Duration(milliseconds: 35 + index * 28),
                    child: PremiumCard(
                      padding: const EdgeInsets.fromLTRB(18, 17, 18, 18),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Container(
                                width: 4,
                                height: 18,
                                margin: const EdgeInsets.only(
                                  top: 2,
                                  right: 10,
                                ),
                                decoration: BoxDecoration(
                                  color: scheme.primary,
                                  borderRadius: BorderRadius.circular(99),
                                ),
                              ),
                              Expanded(
                                child: Text(
                                  section.title,
                                  style: Theme.of(context).textTheme.titleMedium
                                      ?.copyWith(
                                        fontWeight: FontWeight.w800,
                                        letterSpacing: -0.15,
                                      ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 11),
                          for (var i = 0; i < section.paragraphs.length; i++)
                            Padding(
                              padding: EdgeInsets.only(
                                bottom: i == section.paragraphs.length - 1
                                    ? 0
                                    : 9,
                              ),
                              child: Text(
                                section.paragraphs[i],
                                style: Theme.of(context).textTheme.bodyMedium
                                    ?.copyWith(
                                      height: 1.72,
                                      color: scheme.onSurfaceVariant,
                                    ),
                              ),
                            ),
                        ],
                      ),
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}
