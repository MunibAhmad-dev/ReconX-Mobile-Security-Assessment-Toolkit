import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/models.dart';
import '../theme/app_theme.dart';
import '../widgets/common.dart';
import '../widgets/glass_card.dart';
import '../widgets/load_state.dart';
import '../widgets/progress.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';

void openPlans(BuildContext context) =>
    Navigator.of(context)
        .push(MaterialPageRoute<void>(builder: (_) => const PlanScreen()));

/// Current plan, what is used of it, and what the other plans include.
class PlanScreen extends StatelessWidget {
  const PlanScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Loader<PlanOverview>(
      load: () async {
        await AppStore.reloadUser(); // keeps the plan shown in settings correct
        return AppStore.api.plan();
      },
      layout: (context, children, reload) => ScreenBody(
        standalone: true,
        onRefresh: reload,
        children: [
          const ScreenHeader(
            showBack: true,
            eyebrow: 'Subscription',
            title: 'Plan & usage',
            trailing: IconBox(
              icon: Icons.workspace_premium_outlined,
              small: true,
            ),
          ),
          ...children,
        ],
      ),
      builder: (context, data, _) => [
        GlassCard(
          hero: true,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Eyebrow('Your plan'),
              const SizedBox(height: 6),
              Text(data.plan.name, style: AppText.heading1),
              if (data.expiresAt != null)
                Text(
                  'Active until ${formatWhen(data.expiresAt!).split(' · ').first}',
                  style: AppText.itemSub,
                ),
              const SizedBox(height: AppSpacing.lg),
              _Usage(
                'Assessments this month',
                data.usage['scans']!,
                data.plan.scansPerMonth,
              ),
              _Usage(
                'Saved targets',
                data.usage['targets']!,
                data.plan.targets,
              ),
              _Usage(
                'Bug bounty programs',
                data.usage['programs']!,
                data.plan.programs,
              ),
              if (data.plan.apiKeys > 0)
                _Usage('API keys', data.usage['apiKeys']!, data.plan.apiKeys),
              if (data.plan.webhooks > 0)
                _Usage('Webhooks', data.usage['webhooks']!, data.plan.webhooks),
            ],
          ),
        ),
        const SectionHeader('Compare plans'),
        for (final p in data.plans) ...[
          _PlanCard(p, current: p.id == data.current),
          const SizedBox(height: AppSpacing.sm),
        ],
        const SizedBox(height: AppSpacing.sm),
        Text(
          'Online payment is not available yet. Contact the ReconX team to '
          'change your plan.',
          textAlign: TextAlign.center,
          style: AppText.itemSub,
        ),
      ],
    );
  }
}

class _Usage extends StatelessWidget {
  final String label;
  final int used;
  final int limit;

  const _Usage(this.label, this.used, this.limit);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.sm),
      child: Column(
        children: [
          Row(
            children: [
              Expanded(child: Text(label, style: AppText.itemSub)),
              MonoText(
                '$used / $limit',
                size: 12,
                color: used >= limit ? AppColors.amber : AppColors.text2,
              ),
            ],
          ),
          const SizedBox(height: 6),
          GradientProgressBar(
            value: (used / limit).clamp(0, 1).toDouble(),
            height: 5,
          ),
        ],
      ),
    );
  }
}

class _PlanCard extends StatelessWidget {
  final Plan plan;
  final bool current;

  const _PlanCard(this.plan, {required this.current});

  @override
  Widget build(BuildContext context) {
    final features = [
      '${plan.scansPerMonth} assessments per month',
      'Up to ${plan.pagesPerScan} pages and endpoints per assessment',
      countLabel(plan.targets, 'saved target'),
      countLabel(plan.programs, 'bug bounty program'),
      plan.dailyMonitoring ? 'Daily or weekly monitoring' : 'Weekly monitoring',
      if (plan.apiKeys > 0) '${countLabel(plan.apiKeys, 'API key')} for CI/CD',
      if (plan.webhooks > 0) countLabel(plan.webhooks, 'signed webhook'),
      if (plan.whiteLabel) 'Your company name on PDF reports',
    ];
    return GlassCard(
      borderColor: current ? AppColors.cyan : null,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text(plan.name, style: AppText.heading3)),
              if (current)
                const SeverityBadge('Current', severity: Severity.info)
              else if (plan.price != null)
                Text(plan.price!, style: AppText.itemTitle),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          for (final f in features)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 3),
              child: Row(
                children: [
                  const Icon(
                    Icons.check_rounded,
                    size: 16,
                    color: AppColors.mint,
                  ),
                  const SizedBox(width: 8),
                  Expanded(child: Text(f, style: AppText.body)),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
