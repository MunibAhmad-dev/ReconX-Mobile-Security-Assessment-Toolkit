import 'package:flutter/material.dart';

import '../data/app_content.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/glass_card.dart';
import '../widgets/screen_body.dart';

/// Legal & ethics policy — opened from Settings and Onboarding.
class LegalScreen extends StatelessWidget {
  const LegalScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return ScreenBody(
      standalone: true,
      children: [
        const ScreenHeader(
          showBack: true,
          eyebrow: 'Safety controls',
          title: 'Legal & ethics',
        ),
        Text(
          'ReconX is built for authorized security work. These rules apply to every assessment.',
          style: AppText.body,
        ),
        const SizedBox(height: AppSpacing.lg),
        for (final s in AppContent.legalSections) ...[
          GlassCard(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                IconBox(icon: s.icon, small: true),
                const SizedBox(width: AppSpacing.md),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(s.title, style: AppText.heading3),
                      const SizedBox(height: 4),
                      Text(s.body, style: AppText.body),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
        ],
        const SizedBox(height: AppSpacing.md),
        GradientButton(
          label: 'I understand',
          icon: Icons.check_rounded,
          onPressed: () => Navigator.of(context).pop(),
        ),
        const SizedBox(height: AppSpacing.md),
        const Eyebrow(
          'Testing without permission may be unlawful',
          align: TextAlign.center,
        ),
      ],
    );
  }
}
