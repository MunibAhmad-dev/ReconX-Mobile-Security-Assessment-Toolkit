import 'package:flutter/material.dart';

import '../data/models.dart';
import '../theme/app_theme.dart';
import 'glass_card.dart';
import 'severity_badge.dart';

/// One finding with its severity, evidence and recommendation.
/// Shows the user's decision once there is one.
class FindingCard extends StatelessWidget {
  final Finding finding;
  final VoidCallback? onTap;

  const FindingCard({super.key, required this.finding, this.onTap});

  @override
  Widget build(BuildContext context) {
    final color = severityColor(finding.severity);
    return GlassCard(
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
                  color: color,
                  shape: BoxShape.circle,
                  boxShadow: [BoxShadow(color: color, blurRadius: 8)],
                ),
              ),
              Expanded(child: Text(finding.title, style: AppText.itemTitle)),
              const SizedBox(width: AppSpacing.sm),
              SeverityBadge(finding.severity.name, severity: finding.severity),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(
            finding.evidence,
            maxLines: 3,
            overflow: TextOverflow.ellipsis,
            style: AppText.body,
          ),
          if (onTap != null) ...[
            const SizedBox(height: AppSpacing.md),
            Row(
              children: [
                if (finding.reviewed) ...[
                  const Icon(
                    Icons.check_circle,
                    size: 16,
                    color: AppColors.mint,
                  ),
                  const SizedBox(width: 6),
                ],
                Expanded(
                  child: Text(
                    finding.status == 'new'
                        ? finding.category
                        : findingStatuses[finding.status]!,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: finding.reviewed
                        ? AppText.itemSub.copyWith(
                            color: AppColors.mint,
                            fontWeight: FontWeight.w700,
                          )
                        : AppText.itemSub,
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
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
    );
  }
}
