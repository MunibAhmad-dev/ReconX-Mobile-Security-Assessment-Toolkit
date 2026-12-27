import 'package:flutter/material.dart';
import 'package:share_plus/share_plus.dart';

import '../data/app_store.dart';
import '../data/models.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/empty_state.dart';
import '../widgets/finding_card.dart';
import '../widgets/glass_card.dart';
import '../widgets/load_state.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';
import 'finding_detail_screen.dart';

/// 07 · Report view — evidence, recommendations, PDF export and share link.
class ReportScreen extends StatefulWidget {
  final Assessment assessment;

  const ReportScreen({super.key, required this.assessment});

  @override
  State<ReportScreen> createState() => _ReportScreenState();
}

class _ReportScreenState extends State<ReportScreen> {
  bool _exporting = false;
  bool _sharing = false;

  /// The server creates the file; the system share sheet saves or sends it.
  Future<void> _export({bool csv = false}) async {
    final a = widget.assessment;
    if (_exporting) return;
    setState(() => _exporting = true);
    await tryAction(context, () async {
      final bytes = csv
          ? await AppStore.api.findingsCsv(a.id)
          : await AppStore.api.reportPdf(a.id);
      final name = '${a.number}.${csv ? 'csv' : 'pdf'}';
      await SharePlus.instance.share(
        ShareParams(
          files: [
            XFile.fromData(
              bytes,
              mimeType: csv ? 'text/csv' : 'application/pdf',
              name: name,
            ),
          ],
          fileNameOverrides: [name],
        ),
      );
    });
    if (mounted) setState(() => _exporting = false);
  }

  Future<void> _share() async {
    setState(() => _sharing = true);
    String? url;
    await tryAction(context, () async {
      url = await AppStore.api.shareLink(widget.assessment.id);
    });
    if (!mounted) return;
    setState(() => _sharing = false);
    if (url != null) {
      await copyText(
        context,
        url!,
        'Read-only link copied. Anyone with it can view this report for 7 days.',
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final a = widget.assessment;

    return Loader<AssessmentDetails>(
      load: () => AppStore.api.details(a.id),
      layout: (context, children, reload) => ScreenBody(
        standalone: true,
        children: [
          const ScreenHeader(
            showBack: true,
            eyebrow: 'Document center',
            title: 'Security report',
            trailing: SeverityBadge('Authorized', severity: Severity.pass),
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
                    'Assessment ID': a.number,
                    'Date': a.when,
                    'Started by': a.source == 'monitor'
                        ? 'Automatic monitoring'
                        : 'You',
                    'Overall score': '${a.score} / 100 · Grade ${a.grade}',
                  },
                  colors: {
                    'Overall score': a.score >= 80
                        ? AppColors.mint
                        : a.score >= 60
                        ? AppColors.amber
                        : AppColors.red,
                  },
                ),
              ],
            ),
          ),
          const SectionHeader('Report actions'),
          Row(
            children: [
              Expanded(
                child: GradientButton(
                  label: 'Export PDF',
                  icon: Icons.download_rounded,
                  loading: _exporting,
                  onPressed: _export,
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              GhostButton(
                label: 'Share link',
                icon: Icons.link_rounded,
                expand: false,
                onPressed: _sharing ? null : _share,
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          GhostButton(
            label: 'Export CSV',
            icon: Icons.table_chart_outlined,
            onPressed: () => _export(csv: true),
          ),
          const SizedBox(height: AppSpacing.md),
          ...children,
          const SizedBox(height: AppSpacing.md),
          const Eyebrow(
            'ReconX · Confidential assessment',
            align: TextAlign.center,
          ),
        ],
      ),
      builder: (context, data, reload) => [
        SectionHeader(
          'Findings & recommendations',
          trailing: countLabel(data.findings.length, 'item'),
        ),
        if (data.findings.isEmpty)
          const EmptyState(
            icon: Icons.verified_outlined,
            title: 'No findings',
            message:
                'This target passed every check in the selected modules. '
                'Nothing needs fixing right now.',
          ),
        for (final f in data.findings) ...[
          FindingCard(
            finding: f,
            onTap: () => openFinding(context, f, data.assessment, reload),
          ),
          const SizedBox(height: AppSpacing.sm),
        ],
        if (data.owasp.isNotEmpty) ...[
          const SectionHeader('OWASP Top 10:2025'),
          GlassCard(
            child: Column(
              children: [
                for (final o in data.owasp)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 6),
                    child: Row(
                      children: [
                        MonoText(o.id, size: 11, color: AppColors.text3),
                        const SizedBox(width: 10),
                        Expanded(child: Text(o.name, style: AppText.itemSub)),
                        const SizedBox(width: 8),
                        SeverityBadge(
                          switch (o.status) {
                            'issues' => '${o.findings} to fix',
                            'clear' => 'None found',
                            _ => 'Manual',
                          },
                          severity: switch (o.status) {
                            'issues' => Severity.high,
                            'clear' => Severity.pass,
                            _ => Severity.neutral,
                          },
                        ),
                      ],
                    ),
                  ),
                const SizedBox(height: 6),
                Text(
                  'None found means these checks saw no problem, not that there is '
                  'none. Manual categories need a human tester.',
                  style: AppText.itemSub,
                ),
              ],
            ),
          ),
        ],
      ],
    );
  }
}
