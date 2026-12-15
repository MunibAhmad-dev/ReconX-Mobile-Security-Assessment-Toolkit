import 'package:flutter/material.dart';

import '../data/sample_data.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/glass_card.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';
import 'legal_screen.dart';
import 'sign_in_screen.dart';

/// 02 · Onboarding — authorization gate. The user must confirm
/// permission before entering the app.
class OnboardingScreen extends StatefulWidget {
  const OnboardingScreen({super.key});

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  bool _consent = false;

  void _continue() {
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(builder: (_) => const SignInScreen()),
    );
  }

  @override
  Widget build(BuildContext context) {
    const features = SampleData.onboardingFeatures;

    return ScreenBody(
      standalone: true,
      children: [
        const ScreenHeader(
          leading: Align(alignment: Alignment.centerLeft, child: BrandLogo()),
          trailing: Eyebrow('Step 3 / 3'),
        ),
        const Eyebrow('Before you begin'),
        const SizedBox(height: 8),
        Text('Security starts\nwith permission.', style: AppText.heading1),
        const SizedBox(height: AppSpacing.xl),

        // What ReconX does
        GlassCard(
          child: Column(
            children: [
              for (var i = 0; i < features.length; i++) ...[
                if (i > 0)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 14),
                    child: Divider(height: 1, color: AppColors.border),
                  ),
                Row(
                  children: [
                    IconBox(icon: features[i].icon),
                    const SizedBox(width: AppSpacing.md),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(features[i].title, style: AppText.heading3),
                          const SizedBox(height: 2),
                          Text(features[i].subtitle, style: AppText.body),
                        ],
                      ),
                    ),
                  ],
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.md),

        // Consent
        GlassCard(
          borderColor: const Color(0x3800E5FF),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(child: Text('Authorization consent', style: AppText.heading3)),
                  const SeverityBadge('Required', severity: Severity.pass),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                'ReconX is for systems you own or are explicitly authorized to assess. '
                'Testing without permission may be unlawful and can disrupt services.',
                style: AppText.body,
              ),
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton.icon(
                  style: TextButton.styleFrom(padding: EdgeInsets.zero, foregroundColor: AppColors.cyan),
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const LegalScreen()),
                  ),
                  icon: const Icon(Icons.gavel_rounded, size: 16),
                  label: const Text('Read the full policy'),
                ),
              ),
              ConsentCheck(
                value: _consent,
                onChanged: (v) => setState(() => _consent = v),
                boldText: 'I confirm I have permission',
                text: 'to test the target and will remain within the approved scope.',
              ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.xl),

        Row(
          children: [
            const _PageDots(count: 3, active: 2),
            const Spacer(),
            GradientButton(
              label: 'I Understand',
              icon: Icons.arrow_forward_rounded,
              expand: false,
              onPressed: _consent ? _continue : null,
            ),
          ],
        ),
      ],
    );
  }
}

class _PageDots extends StatelessWidget {
  final int count;
  final int active;

  const _PageDots({required this.count, required this.active});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        for (var i = 0; i < count; i++)
          AnimatedContainer(
            duration: const Duration(milliseconds: 200),
            margin: const EdgeInsets.only(right: 6),
            width: i == active ? 20 : 7,
            height: 7,
            decoration: BoxDecoration(
              color: i == active ? AppColors.cyan : AppColors.text3,
              borderRadius: BorderRadius.circular(99),
            ),
          ),
      ],
    );
  }
}
