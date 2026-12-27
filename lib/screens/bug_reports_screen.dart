import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/models.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/choice_badges.dart';
import '../widgets/common.dart';
import '../widgets/empty_state.dart';
import '../widgets/form_dialog.dart';
import '../widgets/glass_card.dart';
import '../widgets/glass_input.dart';
import '../widgets/load_state.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';

Severity _statusColor(String status) => switch (status) {
  'accepted' || 'resolved' => Severity.pass,
  'submitted' => Severity.info,
  'duplicate' || 'rejected' => Severity.medium,
  _ => Severity.neutral,
};

/// All bug reports with their status and the rewards so far.
class BugReportsScreen extends StatelessWidget {
  const BugReportsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Loader<BugReports>(
      load: () => AppStore.api.bugReports(),
      layout: (context, children, reload) => ScreenBody(
        standalone: true,
        onRefresh: reload,
        children: [
          const ScreenHeader(
            showBack: true,
            eyebrow: 'Bug bounty',
            title: 'Bug reports',
            trailing: IconBox(icon: Icons.edit_note_rounded, small: true),
          ),
          ...children,
        ],
      ),
      builder: (context, data, reload) => [
        if (data.items.isEmpty)
          const EmptyState(
            icon: Icons.edit_note_rounded,
            title: 'No bug reports yet',
            message:
                'Open a finding of an assessment and tap "Write bug report".',
          )
        else ...[
          GlassCard(
            child: Column(
              children: keyValueRows({
                'Open': '${data.open}',
                'Accepted': '${data.accepted}',
                'Acceptance rate': data.acceptance == null
                    ? 'No decision yet'
                    : '${data.acceptance}%',
                'Rewards': '\$${data.rewards}',
              }),
            ),
          ),
          const SizedBox(height: AppSpacing.md),
        ],
        for (final r in data.items) ...[
          GlassCard(
            onTap: () async {
              await Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (_) => BugReportScreen(id: r.id),
                ),
              );
              await reload();
            },
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(child: Text(r.title, style: AppText.itemTitle)),
                    const SizedBox(width: AppSpacing.sm),
                    SeverityBadge(
                      reportStatuses[r.status]!,
                      severity: _statusColor(r.status),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  [
                    r.programName ?? 'No program',
                    if (r.priority != null) 'P${r.priority}',
                    if (r.reward > 0) '\$${r.reward}',
                    formatWhen(r.updatedAt),
                  ].join(' · '),
                  style: AppText.itemSub,
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
        ],
      ],
    );
  }
}

/// Edits one report. ReconX never submits it; the user copies it to the
/// platform and then keeps the status here up to date.
class BugReportScreen extends StatefulWidget {
  final String id;

  const BugReportScreen({super.key, required this.id});

  @override
  State<BugReportScreen> createState() => _BugReportScreenState();
}

class _BugReportScreenState extends State<BugReportScreen> {
  final _title = TextEditingController();
  final _body = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _title.dispose();
    _body.dispose();
    super.dispose();
  }

  Future<BugReport> _load() async {
    final report = await AppStore.api.bugReport(widget.id);
    if (mounted) {
      _title.text = report.title;
      _body.text = report.body;
    }
    return report;
  }

  /// Saves the text together with [changes], then loads the checklist again.
  Future<void> _save(
    Future<void> Function() reload, [
    Map<String, dynamic> changes = const {},
  ]) async {
    FocusScope.of(context).unfocus();
    setState(() => _busy = true);
    final ok = await tryAction(
      context,
      () => AppStore.api.updateReport(widget.id, {
        'title': _title.text,
        'body': _body.text,
        ...changes,
      }),
    );
    if (ok) await reload();
    if (!mounted) return;
    setState(() => _busy = false);
    if (ok) showMessage(context, 'Saved.');
  }

  Future<void> _outcome(BugReport r, Future<void> Function() reload) async {
    final saved = await showFormDialog(
      context,
      title: 'Reference and reward',
      text: 'What the platform shows for this report.',
      fields: [
        DialogField(
          'Reference',
          Icons.tag_rounded,
          (_) => null,
          initial: r.reference,
        ),
        DialogField(
          'Reward in US dollars',
          Icons.payments_outlined,
          (v) =>
              (int.tryParse(v ?? '') ?? -1) < 0 ? 'Enter a whole number' : null,
          initial: '${r.reward}',
          keyboardType: TextInputType.number,
        ),
      ],
      action: 'Save',
      onSubmit: (v) => AppStore.api.updateReport(widget.id, {
        'reference': v[0].trim(),
        'reward': int.parse(v[1]),
      }),
    );
    if (saved) await reload();
  }

  Future<void> _delete() async {
    final deleted = await showFormDialog(
      context,
      title: 'Delete this report?',
      text: 'The text and its status are removed from ReconX.',
      fields: const [],
      action: 'Delete',
      danger: true,
      onSubmit: (_) => AppStore.api.deleteReport(widget.id),
    );
    if (deleted && mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    return Loader<BugReport>(
      load: _load,
      layout: (context, children, _) => ScreenBody(
        standalone: true,
        children: [
          const ScreenHeader(
            showBack: true,
            eyebrow: 'Bug bounty',
            title: 'Bug report',
            trailing: IconBox(icon: Icons.edit_note_rounded, small: true),
          ),
          ...children,
        ],
      ),
      builder: (context, r, reload) => [
        const SectionHeader('Before you submit'),
        GlassCard(
          child: Column(
            children: [
              for (final (i, (ok, text)) in r.review.indexed)
                Padding(
                  padding: EdgeInsets.only(top: i == 0 ? 0 : 10),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(
                        ok ? Icons.check_circle : Icons.info_outline_rounded,
                        size: 18,
                        color: ok ? AppColors.mint : AppColors.amber,
                      ),
                      const SizedBox(width: 10),
                      Expanded(child: Text(text, style: AppText.body)),
                    ],
                  ),
                ),
            ],
          ),
        ),
        const SectionHeader('Report'),
        GlassInput(
          label: 'Title',
          hint: '',
          icon: Icons.title_rounded,
          controller: _title,
          mono: false,
        ),
        const SizedBox(height: AppSpacing.md),
        GlassInput(
          label: 'Text (Markdown)',
          hint: '',
          icon: Icons.notes_rounded,
          controller: _body,
          keyboardType: TextInputType.multiline,
          lines: 14,
        ),
        const SizedBox(height: AppSpacing.md),
        GradientButton(
          label: 'Save',
          icon: Icons.check_rounded,
          loading: _busy,
          onPressed: () => _save(reload),
        ),
        const SizedBox(height: AppSpacing.sm),
        GhostButton(
          label: 'Copy report',
          icon: Icons.copy_rounded,
          onPressed: () => copyText(
            context,
            '# ${_title.text}\n\n${_body.text}',
            'Copied. Paste it into the form of the platform.',
          ),
        ),
        const SectionHeader('Status'),
        GlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ChoiceBadges(
                options: reportStatuses,
                value: r.status,
                onChanged: (v) {
                  if (!_busy && v != r.status) _save(reload, {'status': v});
                },
              ),
              const SizedBox(height: AppSpacing.sm),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      '${r.reference.isEmpty ? 'No reference' : r.reference} · '
                      '\$${r.reward}',
                      style: AppText.body,
                    ),
                  ),
                  TextButton(
                    onPressed: () => _outcome(r, reload),
                    child: const Text('Edit'),
                  ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        Text(
          'ReconX does not send reports. You submit them on the platform.',
          textAlign: TextAlign.center,
          style: AppText.itemSub,
        ),
        const SizedBox(height: AppSpacing.lg),
        GhostButton(
          label: 'Delete report',
          icon: Icons.delete_outline_rounded,
          danger: true,
          onPressed: _delete,
        ),
      ],
    );
  }
}
