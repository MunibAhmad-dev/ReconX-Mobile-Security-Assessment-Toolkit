import 'package:flutter/material.dart';

import '../data/models.dart';
import '../theme/app_theme.dart';
import '../widgets/common.dart';
import '../widgets/empty_state.dart';
import '../widgets/glass_card.dart';
import '../widgets/severity_badge.dart';

/// Every page and API endpoint that was checked, problems first.
class CoverageSection extends StatelessWidget {
  final Map<String, Json> sections;

  const CoverageSection(this.sections, {super.key});

  @override
  Widget build(BuildContext context) {
    final pages = sections['pages'];
    final apis = sections['apis'];
    if (pages == null && apis == null) {
      return const EmptyState(
        icon: Icons.toggle_off_outlined,
        title: 'Not checked',
        message:
            'Turn on All pages or API endpoints to check more than the '
            'start page.',
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (pages != null) _pages(pages),
        if (pages != null && apis != null)
          const SizedBox(height: AppSpacing.sm),
        if (apis != null) _apis(apis),
      ],
    );
  }

  Widget _pages(Json p) {
    final left = p['notChecked'] as int? ?? 0;
    final byRobots = p['skippedByRobots'] as int? ?? 0;
    final outside = p['outOfScope'] as int? ?? 0;
    return _ListCard(
      title: 'Pages',
      badge: InfoChip('${p['checked']} checked'),
      note: p['note'] as String?,
      facts: {
        'Found': '${p['found']}',
        if (left > 0) 'Not reached': '$left',
        if (byRobots > 0) 'Skipped, robots.txt': '$byRobots',
        if (outside > 0) 'Out of scope': '$outside',
        'Broken links': '${p['broken'] ?? 0}',
      },
      rows: [
        for (final page in ((p['pages'] as List?) ?? const []).cast<Map>())
          _Row(
            '${page['path']}',
            badge: switch (page) {
              {'issues': final int n} when n > 0 => SeverityBadge(
                countLabel(n, 'issue'),
                severity: Severity.medium,
              ),
              {'status': final int s} when s != 200 => SeverityBadge(
                '$s',
                severity: Severity.info,
              ),
              _ => const SeverityBadge('OK', severity: Severity.pass),
            },
          ),
      ],
    );
  }

  Widget _apis(Json a) {
    if (a['spec'] == null) {
      return _ListCard(title: 'API endpoints', note: a['note'] as String?);
    }
    const order = ['open', 'error', 'public', 'protected', 'other'];
    int rank(Map e) {
      final i = order.indexOf('${e['result']}');
      return i < 0 ? order.length : i;
    }

    final endpoints = ((a['endpoints'] as List?) ?? const [])
        .cast<Map>()
        .toList();
    final sorted = [
      for (var r = 0; r <= order.length; r++)
        ...endpoints.where((e) => rank(e) == r),
    ];
    return _ListCard(
      title: 'API endpoints',
      badge: InfoChip('${a['called']} of ${a['total']} called'),
      note: a['note'] as String?,
      facts: {'API': '${a['title']}'},
      footer:
          'Only GET endpoints are called. The others could change data, so '
          'they are listed but never called.',
      rows: [
        for (final e in sorted)
          _Row(
            '${e['method']} ${e['path']}',
            detail: e['note'] as String?,
            badge: switch (e['result']) {
              'open' => const SeverityBadge(
                'No sign-in',
                severity: Severity.high,
              ),
              'error' => const SeverityBadge(
                'Error',
                severity: Severity.medium,
              ),
              'public' => const SeverityBadge(
                'Public',
                severity: Severity.info,
              ),
              'protected' => const SeverityBadge(
                'Protected',
                severity: Severity.pass,
              ),
              'other' => SeverityBadge(
                '${e['status']}',
                severity: Severity.info,
              ),
              _ => const SeverityBadge(
                'Not called',
                severity: Severity.neutral,
              ),
            },
          ),
      ],
    );
  }
}

class _Row extends StatelessWidget {
  final String text;
  final String? detail;
  final Widget badge;

  const _Row(this.text, {required this.badge, this.detail});

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 5),
    child: Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              MonoText(text, size: 12),
              if (detail != null) Text(detail!, style: AppText.itemSub),
            ],
          ),
        ),
        const SizedBox(width: AppSpacing.sm),
        badge,
      ],
    ),
  );
}

/// A long list starts short, so the rest of the screen stays reachable.
class _ListCard extends StatefulWidget {
  final String title;
  final Widget? badge;
  final String? note;
  final String? footer;
  final Map<String, String> facts;
  final List<Widget> rows;

  const _ListCard({
    required this.title,
    this.badge,
    this.note,
    this.footer,
    this.facts = const {},
    this.rows = const [],
  });

  @override
  State<_ListCard> createState() => _ListCardState();
}

class _ListCardState extends State<_ListCard> {
  static const _step = 20;
  int _shown = _step;

  @override
  Widget build(BuildContext context) {
    final left = widget.rows.length - _shown;
    return GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text(widget.title, style: AppText.heading3)),
              ?widget.badge,
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          if (widget.note != null) ...[
            Text(widget.note!, style: AppText.body),
            const SizedBox(height: AppSpacing.sm),
          ],
          ...keyValueRows(widget.facts),
          if (widget.rows.isNotEmpty) const SizedBox(height: AppSpacing.sm),
          ...widget.rows.take(_shown),
          if (left > 0)
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton(
                onPressed: () => setState(() => _shown += 100),
                child: Text('Show more ($left)'),
              ),
            ),
          if (widget.footer != null) ...[
            const SizedBox(height: AppSpacing.sm),
            Text(widget.footer!, style: AppText.itemSub),
          ],
        ],
      ),
    );
  }
}
