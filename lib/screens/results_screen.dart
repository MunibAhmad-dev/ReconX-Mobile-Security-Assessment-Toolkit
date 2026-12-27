import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/models.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/empty_state.dart';
import '../widgets/finding_card.dart';
import '../widgets/glass_card.dart';
import '../widgets/load_state.dart';
import '../widgets/pill_tabs.dart';
import '../widgets/progress.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';
import 'finding_detail_screen.dart';
import 'report_screen.dart';
import 'coverage_section.dart';
import 'result_sections.dart';

/// 06 · Assessment results — score, areas, severity counts, findings and the
/// technical data each module collected.
class ResultsScreen extends StatelessWidget {
  final Assessment assessment;

  const ResultsScreen({super.key, required this.assessment});

  @override
  Widget build(BuildContext context) {
    return Loader<AssessmentDetails>(
      load: () => AppStore.api.details(assessment.id),
      layout: (context, children, reload) => ScreenBody(
        standalone: true,
        onRefresh: reload,
        children: [
          ScreenHeader(
            showBack: true,
            leading: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Eyebrow('Results · ${assessment.number}'),
                const SizedBox(height: 4),
                Text(
                  assessment.domain,
                  style: AppText.heading2,
                  overflow: TextOverflow.ellipsis,
                ),
                Text(assessment.when, style: AppText.itemSub),
              ],
            ),
            trailing: const SeverityBadge('Complete', severity: Severity.pass),
          ),
          ...children,
        ],
      ),
      builder: (context, data, reload) => [
        _ResultsView(data: data, reload: reload),
      ],
    );
  }
}

class _ResultsView extends StatefulWidget {
  final AssessmentDetails data;
  final Future<void> Function() reload;

  const _ResultsView({required this.data, required this.reload});

  @override
  State<_ResultsView> createState() => _ResultsViewState();
}

class _ResultsViewState extends State<_ResultsView> {
  static const _severities = [
    Severity.critical,
    Severity.high,
    Severity.medium,
    Severity.low,
  ];

  int _tab = 0;

  /// Severity chosen in the grid; null = no filter.
  Severity? _filter;

  void _select(Severity? severity) => setState(() {
    _filter = _filter == severity ? null : severity;
    _tab = 0;
  });

  @override
  Widget build(BuildContext context) {
    final a = widget.data.assessment;
    final exposure = a.score >= 80
        ? 'Low exposure'
        : a.score >= 60
        ? 'Moderate exposure'
        : 'High exposure';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        GlassCard(
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Eyebrow('Security grade ${a.grade}'),
                    const SizedBox(height: 8),
                    Text(exposure, style: AppText.heading3),
                    const SizedBox(height: 4),
                    Text(
                      a.issues == 0
                          ? 'No items require attention'
                          : a.issues == 1
                          ? '1 item requires attention'
                          : '${a.issues} items require attention',
                      style: AppText.body,
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${countLabel(widget.data.requests, 'request')} sent',
                      style: AppText.itemSub,
                    ),
                  ],
                ),
              ),
              const SizedBox(width: AppSpacing.lg),
              ScoreRing(score: a.score),
            ],
          ),
        ),

        if (widget.data.categories.isNotEmpty) ...[
          const SectionHeader('Score by area'),
          GlassCard(
            child: Column(
              children: [
                for (final (i, c) in widget.data.categories.indexed)
                  Padding(
                    padding: EdgeInsets.only(top: i == 0 ? 0 : 14),
                    child: _AreaBar(name: c.$1, score: c.$2),
                  ),
              ],
            ),
          ),
        ],

        SectionHeader(
          'By severity',
          trailing: _filter == null ? 'Tap to filter' : 'Clear filter',
          onTrailingTap: _filter == null ? null : () => _select(null),
        ),
        Row(
          children: [
            for (final s in _severities) ...[
              if (s != _severities.first) const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: _SeverityTile(
                  severity: s,
                  count: a.counts[s] ?? 0,
                  selected: _filter == s,
                  onTap: () => _select(s),
                ),
              ),
            ],
          ],
        ),
        const SizedBox(height: AppSpacing.lg),

        PillTabs(
          tabs: const ['Findings', 'Pages', 'DNS', 'Web', 'Tech'],
          selected: _tab,
          onChanged: (i) => setState(() => _tab = i),
        ),
        const SizedBox(height: AppSpacing.md),
        AnimatedSwitcher(
          duration: const Duration(milliseconds: 220),
          child: KeyedSubtree(
            key: ValueKey((_tab, _filter)),
            child: switch (_tab) {
              0 => _findings(),
              1 => CoverageSection(widget.data.sections),
              2 => DnsSection(widget.data.sections),
              3 => WebSection(widget.data.sections),
              _ => TechSection(widget.data.sections),
            },
          ),
        ),
        const SizedBox(height: AppSpacing.lg),

        GradientButton(
          label: 'View full report',
          icon: Icons.description_outlined,
          onPressed: () => Navigator.of(context).push(
            MaterialPageRoute(builder: (_) => ReportScreen(assessment: a)),
          ),
        ),
      ],
    );
  }

  Widget _findings() {
    final list = widget.data.findings
        .where((f) => _filter == null || f.severity == _filter)
        .toList();
    if (list.isEmpty) {
      return _filter == null
          ? const EmptyState(
              icon: Icons.verified_outlined,
              title: 'No findings',
              message: 'This target passed every check that was run.',
            )
          : EmptyState(
              icon: Icons.verified_outlined,
              title: 'No ${_filter!.name} findings',
              message: 'Nothing was found at this severity.',
              actionLabel: 'Clear filter',
              actionIcon: Icons.filter_alt_off_outlined,
              onAction: () => _select(null),
            );
    }
    return Column(
      children: [
        for (final f in list) ...[
          FindingCard(
            finding: f,
            onTap: () =>
                openFinding(context, f, widget.data.assessment, widget.reload),
          ),
          const SizedBox(height: AppSpacing.sm),
        ],
      ],
    );
  }
}

class _AreaBar extends StatelessWidget {
  final String name;
  final int score;

  const _AreaBar({required this.name, required this.score});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(child: Text(name, style: AppText.itemSub)),
            MonoText(
              '$score',
              size: 12,
              color: score >= 80
                  ? AppColors.mint
                  : score >= 60
                  ? AppColors.amber
                  : AppColors.red,
            ),
          ],
        ),
        const SizedBox(height: 6),
        GradientProgressBar(value: score / 100, height: 5),
      ],
    );
  }
}

class _SeverityTile extends StatelessWidget {
  final Severity severity;
  final int count;
  final bool selected;
  final VoidCallback onTap;

  const _SeverityTile({
    required this.severity,
    required this.count,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final name = severity.name[0].toUpperCase() + severity.name.substring(1);

    return GlassCard(
      radius: AppRadius.item,
      padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 4),
      borderColor: selected ? severityColor(severity) : null,
      onTap: onTap,
      child: Column(
        children: [
          Text(
            '$count',
            style: AppText.heading2.copyWith(
              fontWeight: FontWeight.w900,
              color: severityColor(severity),
            ),
          ),
          const SizedBox(height: 2),
          Text(name, style: AppText.itemSub.copyWith(fontSize: 10.5)),
        ],
      ),
    );
  }
}
