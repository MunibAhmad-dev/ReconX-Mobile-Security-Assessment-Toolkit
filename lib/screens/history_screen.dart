import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/empty_state.dart';
import '../widgets/glass_card.dart';
import '../widgets/glass_input.dart';
import '../widgets/list_item_card.dart';
import '../widgets/load_state.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';
import 'compare_screen.dart';
import 'new_assessment_screen.dart';
import 'open_assessment.dart';

/// 08 · History — searchable assessment timeline with empty states.
class HistoryScreen extends StatefulWidget {
  final bool showBack;

  /// Switches the bottom navigation (only when shown as a tab).
  final ValueChanged<int>? onOpenTab;

  const HistoryScreen({super.key, this.showBack = false, this.onOpenTab});

  @override
  State<HistoryScreen> createState() => _HistoryScreenState();
}

class _HistoryScreenState extends State<HistoryScreen> {
  final _search = TextEditingController();
  String _query = '';

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  void _startScan() {
    if (widget.onOpenTab != null) {
      widget.onOpenTab!(1);
    } else {
      Navigator.of(context).push(
        MaterialPageRoute(
          builder: (_) => const NewAssessmentScreen(showBack: true),
        ),
      );
    }
  }

  void _clearSearch() {
    _search.clear();
    setState(() => _query = '');
  }

  @override
  Widget build(BuildContext context) {
    return AssessmentsBuilder(
      builder: (context, all, notice, ready) {
        final q = _query.toLowerCase();
        final items = all
            .where(
              (a) => a.domain.contains(q) || a.number.toLowerCase().contains(q),
            )
            .toList();

        return ScreenBody(
          standalone: widget.showBack,
          onRefresh: AppStore.refresh,
          children: [
            ScreenHeader(
              showBack: widget.showBack,
              eyebrow: 'Assessment archive',
              title: 'History',
              trailing: const IconBox(icon: Icons.history, small: true),
            ),

            if (notice != null) ...[
              notice,
              const SizedBox(height: AppSpacing.md),
            ],
            if (!ready)
              const SizedBox.shrink()
            else if (all.isEmpty)
              // Empty list: explain why and offer the next action.
              EmptyState(
                icon: Icons.history_toggle_off,
                title: 'No saved assessments',
                message: 'Your history is empty. Completed scans appear here automatically.',
                actionLabel: 'Start a scan',
                actionIcon: Icons.gps_fixed,
                onAction: _startScan,
              )
            else ...[
              GlassInput(
                hint: 'Search domain or assessment…',
                icon: Icons.search,
                controller: _search,
                onChanged: (v) => setState(() => _query = v.trim()),
                suffix: _query.isEmpty
                    ? null
                    : IconButton(
                        tooltip: 'Clear search',
                        icon: const Icon(
                          Icons.close,
                          color: AppColors.text3,
                          size: 18,
                        ),
                        onPressed: _clearSearch,
                      ),
              ),
              SectionHeader(
                'Recent activity',
                trailing: '${items.length} of ${all.length}',
              ),
              if (items.isEmpty)
                EmptyState(
                  icon: Icons.search_off,
                  title: 'No matches',
                  message:
                      'No assessment matches "$_query". Check the spelling or clear the search.',
                  actionLabel: 'Clear search',
                  actionIcon: Icons.close,
                  onAction: _clearSearch,
                ),
              for (final a in items) ...[
                ListItemCard(
                  leading: IconBox(label: a.day, small: true),
                  title: a.domain,
                  subtitle: '${a.number} · ${a.subtitle}',
                  trailing: SeverityBadge(
                    a.badgeLabel,
                    severity: a.badgeSeverity,
                  ),
                  onTap: () => openAssessment(context, a),
                ),
                const SizedBox(height: AppSpacing.sm),
              ],

              const SectionHeader(
                'Compare assessments',
                trailing: 'Select two',
              ),
              GlassCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Compare two saved assessments to identify newly introduced and resolved findings.',
                      style: AppText.body,
                    ),
                    const SizedBox(height: AppSpacing.md),
                    GradientButton(
                      label: 'Choose assessments',
                      icon: Icons.compare_arrows_rounded,
                      onPressed: () => Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => const CompareScreen(),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ],
        );
      },
    );
  }
}
