import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/sample_data.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/empty_state.dart';
import '../widgets/finding_card.dart';
import '../widgets/glass_card.dart';
import '../widgets/list_item_card.dart';
import '../widgets/pill_tabs.dart';
import '../widgets/progress.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';
import 'finding_detail_screen.dart';
import 'report_screen.dart';

/// 06 · Assessment results — score, severity counts and tabbed findings.
class ResultsScreen extends StatefulWidget {
  final Assessment assessment;

  const ResultsScreen({super.key, required this.assessment});

  @override
  State<ResultsScreen> createState() => _ResultsScreenState();
}

class _ResultsScreenState extends State<ResultsScreen> {
  int _tab = 0;

  /// Severity chosen in the grid; null = no filter.
  Severity? _filter;

  late final List<Finding> _findings = SampleData.findingsFor(
    widget.assessment,
  );

  String get _exposure {
    final s = widget.assessment.score;
    if (s >= 80) return 'Low exposure';
    if (s >= 60) return 'Moderate exposure';
    return 'High exposure';
  }

  @override
  Widget build(BuildContext context) {
    final a = widget.assessment;
    final issues = _findings.length;
    final counts = SampleData.severityCounts(_findings);

    return ScreenBody(
      standalone: true,
      children: [
        ScreenHeader(
          showBack: true,
          leading: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Eyebrow('Results'),
              const SizedBox(height: 4),
              Text(
                a.domain,
                style: AppText.heading2,
                overflow: TextOverflow.ellipsis,
              ),
              Text(a.when, style: AppText.itemSub),
            ],
          ),
          trailing: const SeverityBadge('Complete', severity: Severity.pass),
        ),

        // Score card
        GlassCard(
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Eyebrow('Overall risk score'),
                    const SizedBox(height: 8),
                    Text(_exposure, style: AppText.heading3),
                    const SizedBox(height: 4),
                    Text(
                      issues == 0
                          ? 'No items require attention'
                          : '$issues items require attention',
                      style: AppText.body,
                    ),
                  ],
                ),
              ),
              const SizedBox(width: AppSpacing.lg),
              ScoreRing(score: a.score),
            ],
          ),
        ),

        SectionHeader(
          'By severity',
          trailing: _filter == null ? 'Tap to filter' : 'Clear filter',
          onTrailingTap: _filter == null
              ? null
              : () => setState(() => _filter = null),
        ),
        Row(
          children: [
            for (final entry in counts.entries) ...[
              if (entry.key != Severity.critical)
                const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: _SeverityTile(
                  severity: entry.key,
                  count: entry.value,
                  selected: _filter == entry.key,
                  onTap: () => setState(
                    () => _filter = _filter == entry.key ? null : entry.key,
                  ),
                ),
              ),
            ],
          ],
        ),
        if (_filter != null) ..._filteredFindings(a),
        const SizedBox(height: AppSpacing.lg),

        PillTabs(
          tabs: const ['Recon', 'Headers', 'Rate', 'Tech'],
          selected: _tab,
          onChanged: (i) => setState(() => _tab = i),
        ),
        const SizedBox(height: AppSpacing.md),
        AnimatedSwitcher(
          duration: const Duration(milliseconds: 220),
          child: KeyedSubtree(key: ValueKey(_tab), child: _tabContent(a)),
        ),
        const SizedBox(height: AppSpacing.xl),

        GradientButton(
          label: 'View full report',
          icon: Icons.description_outlined,
          onPressed: () => Navigator.of(context).push(
            MaterialPageRoute(
              builder: (_) => ReportScreen(assessment: a, showBack: true),
            ),
          ),
        ),
      ],
    );
  }

  /// Findings matching the selected severity, or an empty state.
  List<Widget> _filteredFindings(Assessment a) {
    final name = _filter!.name;
    final list = _findings.where((f) => f.severity == _filter).toList();
    return [
      SectionHeader(
        '${name[0].toUpperCase()}${name.substring(1)} findings',
        trailing: countLabel(list.length, 'item'),
      ),
      if (list.isEmpty)
        EmptyState(
          icon: Icons.verified_outlined,
          title: 'No $name findings',
          message:
              'This assessment has no findings at $name severity. Try another filter.',
          actionLabel: 'Clear filter',
          actionIcon: Icons.filter_alt_off_outlined,
          onAction: () => setState(() => _filter = null),
        ),
      for (final f in list) ...[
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
    ];
  }

  Widget _tabContent(Assessment a) {
    switch (_tab) {
      case 0:
        return _ReconTab(domain: a.domain);
      case 1:
        return const _HeadersTab();
      case 2:
        return const _RateTab();
      default:
        return const _TechTab();
    }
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

class _ReconTab extends StatelessWidget {
  final String domain;

  const _ReconTab({required this.domain});

  @override
  Widget build(BuildContext context) {
    final info = Map.of(SampleData.domainInfo)..['Domain'] = domain;

    return Column(
      children: [
        GlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(child: Text('Domain info', style: AppText.heading3)),
                  const SeverityBadge('Verified', severity: Severity.pass),
                ],
              ),
              const SizedBox(height: AppSpacing.sm),
              ...keyValueRows(
                info,
                colors: const {'Certificate': AppColors.mint},
              ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        _KvCard(title: 'DNS records', data: SampleData.dnsRecords),
        const SizedBox(height: AppSpacing.sm),
        _KvCard(
          title: 'Public files',
          data: SampleData.publicFiles,
          valueColor: AppColors.mint,
        ),
      ],
    );
  }
}

class _KvCard extends StatelessWidget {
  final String title;
  final Map<String, String> data;
  final Color? valueColor;

  const _KvCard({required this.title, required this.data, this.valueColor});

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: AppText.heading3),
          const SizedBox(height: AppSpacing.sm),
          ...keyValueRows(
            data,
            colors: valueColor == null
                ? const {}
                : {for (final k in data.keys) k: valueColor!},
          ),
        ],
      ),
    );
  }
}

class _HeadersTab extends StatelessWidget {
  const _HeadersTab();

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        for (final h in SampleData.headerChecks) ...[
          ListItemCard(
            leading: SizedBox(
              width: 76,
              child: Align(
                alignment: Alignment.centerLeft,
                child: SeverityBadge(h.label, severity: h.severity),
              ),
            ),
            title: h.header,
            subtitle: h.note,
            monoTitle: true,
          ),
          const SizedBox(height: AppSpacing.sm),
        ],
      ],
    );
  }
}

class _RateTab extends StatelessWidget {
  const _RateTab();

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        GlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text('Response time', style: AppText.heading3),
                  ),
                  const SeverityBadge('Sample data', severity: Severity.pass),
                ],
              ),
              const SizedBox(height: AppSpacing.lg),
              const MiniLineChart(points: SampleData.responseTimes),
              const SizedBox(height: AppSpacing.md),
              ...keyValueRows(
                const {
                  'HTTP 429': 'Not observed',
                  'Retry-After': 'Not returned',
                  'Verdict': 'Inconclusive',
                },
                colors: const {'Verdict': AppColors.amber},
              ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        Text(
          'A small sample cannot prove rate limiting is absent. Review server-side '
          'policy and repeat only within the approved test scope.',
          style: AppText.body,
        ),
      ],
    );
  }
}

class _TechTab extends StatelessWidget {
  const _TechTab();

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Observable technology indicators', style: AppText.heading3),
          const SizedBox(height: AppSpacing.md),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [for (final t in SampleData.techIndicators) InfoChip(t)],
          ),
          const SizedBox(height: AppSpacing.md),
          Text(
            'Fingerprinting signals are indicative, not definitive. Confidence and '
            'evidence should accompany every detection.',
            style: AppText.body,
          ),
        ],
      ),
    );
  }
}
