import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/sample_data.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/empty_state.dart';
import '../widgets/finding_card.dart';
import '../widgets/glass_card.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';
import 'finding_detail_screen.dart';

/// 07 · Report view — evidence, recommendations and export actions.
class ReportScreen extends StatefulWidget {
  final Assessment? assessment;
  final bool showBack;

  const ReportScreen({super.key, this.assessment, this.showBack = false});

  @override
  State<ReportScreen> createState() => _ReportScreenState();
}

class _ReportScreenState extends State<ReportScreen> {
  bool _exporting = false;

  Future<void> _export(Assessment a) async {
    setState(() => _exporting = true);
    await Future<void>.delayed(const Duration(milliseconds: 1200));
    if (!mounted) return;
    setState(() => _exporting = false);
    showPrototypeMessage(
      context,
      'Report ${a.id} prepared. Real PDF download arrives in Week 14.',
    );
  }

  @override
  Widget build(BuildContext context) {
    final a =
        widget.assessment ??
        AppStore.assessments.value.firstOrNull ??
        SampleData.assessments.first;
    final findings = SampleData.findingsFor(a);

    return ScreenBody(
      standalone: widget.showBack,
      children: [
        ScreenHeader(
          showBack: widget.showBack,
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

        SectionHeader(
          'Findings & recommendations',
          trailing: countLabel(findings.length, 'item'),
        ),
        if (findings.isEmpty)
          const EmptyState(
            icon: Icons.verified_outlined,
            title: 'No findings',
            message:
                'This target passed every check in the selected modules. '
                'Nothing needs fixing right now.',
          ),
        for (final f in findings) ...[
          FindingCard(
            reviewKey: AppStore.reviewKey(a.id, f.id),
            finding: f,
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute(
                builder: (_) => FindingDetailScreen(finding: f, assessment: a),
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
        ],

        const SectionHeader('Report actions'),
        Row(
          children: [
            Expanded(
              child: GradientButton(
                label: 'Export PDF',
                icon: Icons.download_rounded,
                loading: _exporting,
                onPressed: () => _export(a),
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            GhostButton(
              label: 'Share',
              icon: Icons.ios_share_rounded,
              expand: false,
              onPressed: () =>
                  showPrototypeMessage(context, 'Share link copied (sample).'),
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.xl),
        const Eyebrow(
          'ReconX · Confidential assessment',
          align: TextAlign.center,
        ),
      ],
    );
  }
}
