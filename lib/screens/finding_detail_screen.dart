import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/sample_data.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/glass_card.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';

/// Full details of one finding: description, evidence, affected asset,
/// recommendation and verification steps. Can be marked as reviewed.
class FindingDetailScreen extends StatelessWidget {
  final Finding finding;
  final Assessment assessment;

  const FindingDetailScreen({
    super.key,
    required this.finding,
    required this.assessment,
  });

  @override
  Widget build(BuildContext context) {
    final f = finding;

    return ScreenBody(
      standalone: true,
      children: [
        ScreenHeader(
          showBack: true,
          eyebrow: '${assessment.id} · ${f.id}',
          title: 'Finding',
          trailing: SeverityBadge(f.severity.name, severity: f.severity),
        ),
        Text(f.title, style: AppText.heading1.copyWith(fontSize: 26)),
        const SizedBox(height: AppSpacing.sm),
        Text(f.detail, style: AppText.body),
        const SizedBox(height: AppSpacing.lg),

        GlassCard(
          child: Column(
            children: keyValueRows(
              {
                'Target': assessment.domain,
                'Affected': f.affected,
                'Severity': f.severity.name.toUpperCase(),
              },
              colors: {'Severity': severityColor(f.severity)},
            ),
          ),
        ),

        const SectionHeader('Evidence'),
        GlassCard(child: Text(f.evidence, style: AppText.body)),

        const SectionHeader('Recommendation'),
        GlassCard(child: MonoText(f.recommendation)),

        const SectionHeader('How to verify the fix'),
        GlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (var i = 0; i < f.verifySteps.length; i++)
                Padding(
                  padding: EdgeInsets.only(
                    bottom: i == f.verifySteps.length - 1 ? 0 : 10,
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        width: 22,
                        height: 22,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: AppColors.cyan.withValues(alpha: 0.15),
                        ),
                        child: Text(
                          '${i + 1}',
                          style: AppText.badge.copyWith(color: AppColors.cyan),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(f.verifySteps[i], style: AppText.body),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.xl),

        // Toggle reviewed state — visible feedback on the button and a SnackBar.
        ValueListenableBuilder<Set<String>>(
          valueListenable: AppStore.reviewedFindings,
          builder: (context, reviewed, _) {
            final key = AppStore.reviewKey(assessment.id, f.id);
            final done = reviewed.contains(key);
            return done
                ? GhostButton(
                    label: 'Reviewed · tap to undo',
                    icon: Icons.check_circle,
                    onPressed: () {
                      AppStore.toggleReviewed(key);
                      showPrototypeMessage(context, 'Marked as not reviewed.');
                    },
                  )
                : GradientButton(
                    label: 'Mark as reviewed',
                    icon: Icons.done_all_rounded,
                    onPressed: () {
                      AppStore.toggleReviewed(key);
                      showPrototypeMessage(
                        context,
                        '"${f.title}" marked as reviewed.',
                      );
                    },
                  );
          },
        ),
      ],
    );
  }
}
