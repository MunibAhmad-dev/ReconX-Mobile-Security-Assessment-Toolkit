import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../theme/app_theme.dart';
import '../widgets/common.dart';
import '../widgets/empty_state.dart';
import '../widgets/glass_card.dart';
import '../widgets/list_item_card.dart';
import '../widgets/load_state.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';
import 'report_screen.dart';

/// Reports tab — one report per saved assessment.
class ReportsListScreen extends StatelessWidget {
  /// Switches the bottom navigation (used by the empty-state button).
  final ValueChanged<int> onOpenTab;

  const ReportsListScreen({super.key, required this.onOpenTab});

  @override
  Widget build(BuildContext context) {
    return AssessmentsBuilder(
      builder: (context, all, notice, ready) {
        final items = all.where((a) => a.isComplete).toList();
        final total = items.fold(0, (sum, a) => sum + a.issues);
        final avg = items.isEmpty
            ? 0
            : (items.fold(0, (sum, a) => sum + a.score) / items.length).round();

        return ScreenBody(
          onRefresh: AppStore.refresh,
          children: [
            const ScreenHeader(
              eyebrow: 'Document center',
              title: 'Reports',
              trailing: IconBox(icon: Icons.description_outlined, small: true),
            ),
            if (notice != null) ...[
              notice,
              const SizedBox(height: AppSpacing.md),
            ],
            if (!ready)
              const SizedBox.shrink()
            else if (items.isEmpty)
              EmptyState(
                icon: Icons.description_outlined,
                title: 'No reports yet',
                message: 'A report is created automatically when an assessment finishes.',
                actionLabel: 'Start an assessment',
                actionIcon: Icons.gps_fixed,
                onAction: () => onOpenTab(1),
              )
            else ...[
              GlassCard(
                hero: true,
                child: Row(
                  children: [
                    Expanded(child: _summary('${items.length}', 'Reports')),
                    Expanded(child: _summary('$total', 'Findings')),
                    Expanded(child: _summary('$avg', 'Avg score')),
                  ],
                ),
              ),
              SectionHeader('Saved reports', trailing: '${items.length} total'),
              for (final a in items) ...[
                ListItemCard(
                  leading: const IconBox(
                    icon: Icons.picture_as_pdf_outlined,
                    small: true,
                  ),
                  title: a.domain,
                  subtitle: '${a.number} · ${a.subtitle}',
                  trailing: SeverityBadge(
                    a.badgeLabel,
                    severity: a.badgeSeverity,
                  ),
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => ReportScreen(assessment: a),
                    ),
                  ),
                ),
                const SizedBox(height: AppSpacing.sm),
              ],
            ],
          ],
        );
      },
    );
  }

  Widget _summary(String value, String label) => Column(
    children: [
      Text(value, style: AppText.heading2),
      const SizedBox(height: 2),
      Eyebrow(label),
    ],
  );
}
