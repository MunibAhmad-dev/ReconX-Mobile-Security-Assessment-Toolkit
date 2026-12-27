import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/models.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/choice_badges.dart';
import '../widgets/form_dialog.dart';
import '../widgets/glass_card.dart';
import '../widgets/load_state.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';
import 'bug_reports_screen.dart';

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
/// copyable fixes and verification steps, plus the user's decision and note.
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
  late String _status = widget.finding.status;
  late String _note = widget.finding.note;
  bool _drafting = false;
  late String? _fix = widget.finding.fixes.keys.firstOrNull;

  Future<void> _setStatus(String value) async {
    if (value == _status) return;
    final ok = await tryAction(
      context,
      () => AppStore.api.triage(
        widget.assessment.id,
        widget.finding.id,
        status: value,
      ),
    );
    if (!ok || !mounted) return;
    setState(() => _status = value);
    widget.onChanged?.call();
    AppStore.refresh(); // the dashboard counts open findings
  }

  Future<void> _editNote() async {
    final saved = await showFormDialog(
      context,
      title: 'Your note',
      text:
          'For example how you confirmed this. It is kept for the next '
          'assessment and used in bug reports.',
      fields: [
        DialogField(
          'Note',
          Icons.notes_rounded,
          (v) => (v ?? '').length > 4000 ? 'Use at most 4000 characters' : null,
          initial: _note,
          lines: 4,
          keyboardType: TextInputType.multiline,
        ),
      ],
      action: 'Save',
      onSubmit: (v) async {
        await AppStore.api.triage(
          widget.assessment.id,
          widget.finding.id,
          note: v[0].trim(),
        );
        _note = v[0].trim();
      },
    );
    if (!saved || !mounted) return;
    setState(() {});
    widget.onChanged?.call();
  }

  Future<void> _writeReport() async {
    setState(() => _drafting = true);
    await tryAction(context, () async {
      final report = await AppStore.api.draftReport(
        widget.assessment.id,
        widget.finding.id,
      );
      if (!mounted) return;
      await Navigator.of(
        context,
      ).push(MaterialPageRoute(builder: (_) => BugReportScreen(id: report.id)));
    });
    if (mounted) setState(() => _drafting = false);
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
                if (f.ratingPriority != null)
                  'Usual bounty rating': 'P${f.ratingPriority}',
              },
              colors: {'Severity': severityColor(f.severity)},
            ),
          ),
        ),

        const SectionHeader('Your decision'),
        GlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ChoiceBadges(
                options: findingStatuses,
                value: _status,
                onChanged: _setStatus,
              ),
              const SizedBox(height: AppSpacing.sm),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      _note.isEmpty ? 'No note yet.' : _note,
                      style: AppText.body,
                    ),
                  ),
                  TextButton(
                    onPressed: _editNote,
                    child: Text(_note.isEmpty ? 'Add note' : 'Edit note'),
                  ),
                ],
              ),
            ],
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

        GradientButton(
          label: 'Write bug report',
          icon: Icons.edit_note_rounded,
          loading: _drafting,
          onPressed: _writeReport,
        ),
      ],
    );
  }
}
