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

  /// Key used to remember the reviewed state for this finding in this
  /// assessment, e.g. "RX-0248/F-02" (see [AppStore.reviewKey]).
  final String reviewKey;
  final VoidCallback? onTap;

  const FindingCard({
    super.key,
    required this.finding,
    required this.reviewKey,
    this.onTap,
  });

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
                Container(
                  width: 8,
                  height: 8,
                  margin: const EdgeInsets.only(right: 10),
                  decoration: BoxDecoration(
                    color: severityColor(finding.severity),
                    shape: BoxShape.circle,
                    boxShadow: [
                      BoxShadow(
                        color: severityColor(finding.severity),
                        blurRadius: 8,
                      ),
                    ],
                  ),
                ),
                Expanded(child: Text(finding.title, style: AppText.itemTitle)),
                SeverityBadge(
                  finding.severity.name,
                  severity: finding.severity,
                ),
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
                  if (reviewed.contains(reviewKey)) ...[
                    const Icon(
                      Icons.check_circle,
                      size: 16,
                      color: AppColors.mint,
                    ),
                    const SizedBox(width: 6),
                    Text(
                      'Reviewed',
                      style: AppText.itemSub.copyWith(
                        color: AppColors.mint,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                  const Spacer(),
                  Text(
                    'View details',
                    style: AppText.itemSub.copyWith(
                      color: AppColors.cyan,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const Icon(
                    Icons.chevron_right_rounded,
                    size: 18,
                    color: AppColors.cyan,
                  ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}
