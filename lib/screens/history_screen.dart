import 'package:flutter/material.dart';

import '../data/sample_data.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/glass_card.dart';
import '../widgets/glass_input.dart';
import '../widgets/list_item_card.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';
import 'results_screen.dart';

/// 08 · History — searchable assessment timeline.
class HistoryScreen extends StatefulWidget {
  final bool showBack;

  const HistoryScreen({super.key, this.showBack = false});

  @override
  State<HistoryScreen> createState() => _HistoryScreenState();
}

class _HistoryScreenState extends State<HistoryScreen> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final q = _query.toLowerCase();
    final items = SampleData.assessments
        .where((a) => a.domain.contains(q) || a.id.toLowerCase().contains(q))
        .toList();

    return ScreenBody(
      standalone: widget.showBack,
      children: [
        ScreenHeader(
          showBack: widget.showBack,
          eyebrow: 'Assessment archive',
          title: 'History',
          trailing: const IconBox(icon: Icons.history, small: true),
        ),
        GlassInput(
          hint: 'Search domain or assessment…',
          icon: Icons.search,
          onChanged: (v) => setState(() => _query = v.trim()),
        ),

        const SectionHeader('Recent activity', trailing: 'Nov 2026'),
        if (items.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 24),
            child: Text(
              'No assessments match "$_query".',
              textAlign: TextAlign.center,
              style: AppText.body,
            ),
          ),
        for (final a in items) ...[
          ListItemCard(
            leading: IconBox(label: a.day, small: true),
            title: a.domain,
            subtitle: '${a.when} · Score ${a.score}',
            trailing: SeverityBadge(a.badgeLabel, severity: a.badgeSeverity),
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute(builder: (_) => ResultsScreen(assessment: a)),
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
        ],

        const SectionHeader('Compare assessments', trailing: 'Select two'),
        GlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Compare two saved assessments to identify newly introduced and resolved findings.',
                style: AppText.body,
              ),
              const SizedBox(height: AppSpacing.md),
              const Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  MonoText('RX-0248'),
                  Icon(Icons.swap_horiz_rounded, color: AppColors.text3, size: 20),
                  MonoText('RX-0231'),
                ],
              ),
              const SizedBox(height: AppSpacing.md),
              GradientButton(
                label: 'Compare selected',
                icon: Icons.arrow_forward_rounded,
                onPressed: () => showPrototypeMessage(
                  context,
                  'Comparison view is planned for Week 13.',
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
