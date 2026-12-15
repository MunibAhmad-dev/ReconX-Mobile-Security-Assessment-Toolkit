import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/sample_data.dart';
import '../theme/app_theme.dart';
import 'common.dart';
import 'glass_card.dart';
import 'severity_badge.dart';

/// One finding with its severity, evidence and recommendation.
/// Shows a "Reviewed" mark once the user has reviewed it.
class FindingCard extends StatelessWidget {
  final Finding finding;
  final VoidCallback? onTap;

  const FindingCard({super.key, required this.finding, this.onTap});

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<Set<String>>(
      valueListenable: AppStore.reviewedFindings,
      builder: (context, reviewed, _) => GlassCard(
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(child: Text(finding.title, style: AppText.itemTitle)),
                SeverityBadge(finding.severity.name, severity: finding.severity),
              ],
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(finding.evidence, style: AppText.body),
            const SizedBox(height: AppSpacing.sm),
            MonoText(finding.recommendation),
            if (onTap != null) ...[
              const SizedBox(height: AppSpacing.md),
              Row(
                children: [
                  if (reviewed.contains(finding.id)) ...[
                    const Icon(Icons.check_circle, size: 16, color: AppColors.mint),
                    const SizedBox(width: 6),
                    Text(
                      'Reviewed',
                      style: AppText.itemSub.copyWith(color: AppColors.mint, fontWeight: FontWeight.w700),
                    ),
                  ],
                  const Spacer(),
                  Text(
                    'View details',
                    style: AppText.itemSub.copyWith(color: AppColors.cyan, fontWeight: FontWeight.w700),
                  ),
                  const Icon(Icons.chevron_right_rounded, size: 18, color: AppColors.cyan),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}
