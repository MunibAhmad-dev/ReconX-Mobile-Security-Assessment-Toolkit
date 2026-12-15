import 'package:flutter/material.dart';

import '../data/sample_data.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/glass_card.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';

/// 07 · Report view — evidence, recommendations and export actions.
class ReportScreen extends StatelessWidget {
  final Assessment? assessment;
  final bool showBack;

  const ReportScreen({super.key, this.assessment, this.showBack = false});

  @override
  Widget build(BuildContext context) {
    final a = assessment ?? SampleData.assessments.first;
    const findings = SampleData.findings;

    return ScreenBody(
      standalone: showBack,
      children: [
        ScreenHeader(
          showBack: showBack,
          eyebrow: 'Document center',
          title: 'Security report',
          trailing: const SeverityBadge('Authorized', severity: Severity.pass),
        ),

        GlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Eyebrow('Assessment target'),
              const SizedBox(height: 6),
              Text(a.domain, style: AppText.heading2),
              const SizedBox(height: AppSpacing.md),
              ...keyValueRows(
                {
                  'Assessment ID': a.id,
                  'Date': a.when,
                  'Scope': 'Approved domain',
                  'Overall score': '${a.score} / 100',
                },
                colors: const {'Overall score': AppColors.mint},
              ),
            ],
          ),
        ),

        SectionHeader('Findings & recommendations', trailing: '${findings.length} items'),
        for (final f in findings) ...[
          FindingCard(finding: f),
          const SizedBox(height: AppSpacing.sm),
        ],

        const SectionHeader('Report actions'),
        Row(
          children: [
            Expanded(
              child: GradientButton(
                label: 'Export PDF',
                icon: Icons.download_rounded,
                onPressed: () => showPrototypeMessage(
                  context,
                  'PDF export will be connected in Week 14.',
                ),
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            GhostButton(
              label: 'Share',
              icon: Icons.ios_share_rounded,
              expand: false,
              onPressed: () => showPrototypeMessage(context, 'Sharing is a prototype action.'),
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.xl),
        const Eyebrow('ReconX · Confidential assessment', align: TextAlign.center),
      ],
    );
  }
}

/// One finding with its severity, evidence and recommendation.
class FindingCard extends StatelessWidget {
  final Finding finding;

  const FindingCard({super.key, required this.finding});

  @override
  Widget build(BuildContext context) {
    return GlassCard(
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
        ],
      ),
    );
  }
}
