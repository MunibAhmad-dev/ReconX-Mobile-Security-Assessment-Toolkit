import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/models.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/glass_card.dart';
import '../widgets/load_state.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';

/// Opens a finding and calls [onChanged] afterwards if its state changed.
Future<void> openFinding(
  BuildContext context,
  Finding finding,
  Assessment assessment,
  VoidCallback onChanged,
) async {
  var changed = false;
  await Navigator.of(context).push(
    MaterialPageRoute(
      builder: (_) => FindingDetailScreen(
        finding: finding,
        assessment: assessment,
        onChanged: () => changed = true,
      ),
    ),
  );
  if (changed && context.mounted) onChanged();
}

/// Full details of one finding: description, evidence, recommendation,
/// copyable fixes and verification steps. Can be marked as reviewed.
class FindingDetailScreen extends StatefulWidget {
  final Finding finding;
  final Assessment assessment;
  final VoidCallback? onChanged;

  const FindingDetailScreen({
    super.key,
    required this.finding,
    required this.assessment,
    this.onChanged,
  });

  @override
  State<FindingDetailScreen> createState() => _FindingDetailScreenState();
}

class _FindingDetailScreenState extends State<FindingDetailScreen> {
  late bool _reviewed = widget.finding.reviewed;
  bool _saving = false;
  late String? _fix = widget.finding.fixes.keys.firstOrNull;

  Future<void> _setReviewed(bool value) async {
    setState(() => _saving = true);
    final ok = await tryAction(
      context,
      () => AppStore.api.setReviewed(
        widget.assessment.id,
        widget.finding.id,
        value,
      ),
    );
    if (!mounted) return;
    setState(() {
      _saving = false;
      if (ok) _reviewed = value;
    });
    if (!ok) return;
    widget.onChanged?.call();
    AppStore.refresh(); // the dashboard counts unreviewed findings
    showMessage(
      context,
      value ? 'Marked as reviewed.' : 'Marked as not reviewed.',
    );
  }

  Future<void> _copyFix() => copyText(
    context,
    widget.finding.fixes[_fix]!,
    'Copied to the clipboard.',
  );

  @override
  Widget build(BuildContext context) {
    final f = widget.finding;

    return ScreenBody(
      standalone: true,
      children: [
        ScreenHeader(
          showBack: true,
          eyebrow: '${widget.assessment.number} · ${f.category}',
          title: 'Finding',
          trailing: SeverityBadge(f.severity.name, severity: f.severity),
        ),
        Text(f.title, style: AppText.heading1.copyWith(fontSize: 26)),
        const SizedBox(height: AppSpacing.sm),
        Text(f.detail, style: AppText.body),
        const SizedBox(height: AppSpacing.lg),

        GlassCard(
          child: Column(
            children: keyValueRows(
              {
                'Target': widget.assessment.domain,
                'Affected': f.affected,
                'Severity': f.severity.name.toUpperCase(),
                if (f.reference.isNotEmpty) 'Reference': f.reference,
              },
              colors: {'Severity': severityColor(f.severity)},
            ),
          ),
        ),

        const SectionHeader('Evidence'),
        GlassCard(child: MonoText(f.evidence)),

        if (f.vulnerabilities.isNotEmpty) ...[
          const SectionHeader('Most urgent vulnerabilities'),
          for (final v in f.vulnerabilities)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.sm),
              child: GlassCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(child: Text(v.id, style: AppText.itemTitle)),
                        SeverityBadge(v.severity.name, severity: v.severity),
                      ],
                    ),
                    if (v.risk.isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text(
                        v.risk,
                        style: AppText.itemSub.copyWith(
                          color: v.exploited ? AppColors.red : AppColors.amber,
                        ),
                      ),
                    ],
                    const SizedBox(height: 6),
                    Text(v.summary, style: AppText.body),
                  ],
                ),
              ),
            ),
        ],

        const SectionHeader('Recommendation'),
        GlassCard(child: Text(f.recommendation, style: AppText.body)),

        if (_fix != null) ...[
          const SectionHeader('Ready-to-use fix'),
          GlassCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          for (final name in f.fixes.keys)
                            GestureDetector(
                              onTap: () => setState(() => _fix = name),
                              child: SeverityBadge(
                                name,
                                severity: name == _fix
                                    ? Severity.info
                                    : Severity.neutral,
                              ),
                            ),
                        ],
                      ),
                    ),
                    IconButton(
                      tooltip: 'Copy fix',
                      onPressed: _copyFix,
                      icon: const Icon(
                        Icons.copy_rounded,
                        size: 18,
                        color: AppColors.cyan,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.sm),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: const Color(0x47000000),
                    borderRadius: BorderRadius.circular(AppRadius.field),
                  ),
                  child: SelectableText(
                    f.fixes[_fix]!,
                    style: AppText.mono.copyWith(fontSize: 12),
                  ),
                ),
              ],
            ),
          ),
        ],

        const SectionHeader('How to verify the fix'),
        GlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (final (i, step) in f.verifySteps.indexed)
                Padding(
                  padding: EdgeInsets.only(top: i == 0 ? 0 : 10),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        width: 22,
                        height: 22,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: AppColors.cyan.withValues(alpha: 0.15),
                        ),
                        child: Text(
                          '${i + 1}',
                          style: AppText.badge.copyWith(color: AppColors.cyan),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(child: Text(step, style: AppText.body)),
                    ],
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.xl),

        if (_reviewed)
          GhostButton(
            label: 'Reviewed · tap to undo',
            icon: Icons.check_circle,
            onPressed: _saving ? null : () => _setReviewed(false),
          )
        else
          GradientButton(
            label: 'Mark as reviewed',
            icon: Icons.done_all_rounded,
            loading: _saving,
            onPressed: () => _setReviewed(true),
          ),
      ],
    );
  }
}
