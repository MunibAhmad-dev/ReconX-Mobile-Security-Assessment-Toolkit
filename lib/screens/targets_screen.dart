import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/models.dart';
import '../data/validators.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/empty_state.dart';
import '../widgets/glass_card.dart';
import '../widgets/glass_input.dart';
import '../widgets/load_state.dart';
import '../widgets/progress.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';

/// Saved websites: prove ownership, then unlock owner-only modules and
/// automatic daily or weekly monitoring.
class TargetsScreen extends StatelessWidget {
  /// Adds this host right away (coming from the scan form).
  final String? addHost;

  const TargetsScreen({super.key, this.addHost});

  @override
  Widget build(BuildContext context) {
    return Loader<List<Target>>(
      load: () async {
        if (addHost != null) await AppStore.api.addTarget(addHost!);
        return AppStore.api.targets();
      },
      layout: (context, children, reload) => ScreenBody(
        standalone: true,
        onRefresh: reload,
        children: [
          const ScreenHeader(
            showBack: true,
            eyebrow: 'Ownership & monitoring',
            title: 'Targets',
            trailing: IconBox(icon: Icons.language_rounded, small: true),
          ),
          Text(
            'Prove that you own a website to unlock deeper checks and '
            'automatic monitoring.',
            style: AppText.body,
          ),
          const SizedBox(height: AppSpacing.lg),
          _AddTarget(onAdded: reload),
          const SizedBox(height: AppSpacing.lg),
          ...children,
        ],
      ),
      builder: (context, targets, reload) => [
        if (targets.isEmpty)
          const EmptyState(
            icon: Icons.language_rounded,
            title: 'No targets yet',
            message: 'Add your own website above to get started.',
          ),
        for (final t in targets) ...[
          _TargetCard(key: ValueKey(t.id), target: t, reload: reload),
          const SizedBox(height: AppSpacing.md),
        ],
      ],
    );
  }
}

class _AddTarget extends StatefulWidget {
  final Future<void> Function() onAdded;

  const _AddTarget({required this.onAdded});

  @override
  State<_AddTarget> createState() => _AddTargetState();
}

class _AddTargetState extends State<_AddTarget> {
  final _formKey = GlobalKey<FormState>();
  final _host = TextEditingController();
  bool _saving = false;

  @override
  void dispose() {
    _host.dispose();
    super.dispose();
  }

  Future<void> _add() async {
    if (_saving || !_formKey.currentState!.validate()) return;
    setState(() => _saving = true);
    final ok = await tryAction(context, () async {
      await AppStore.api.addTarget(Validators.cleanTarget(_host.text));
      await widget.onAdded();
    });
    if (!mounted) return;
    setState(() => _saving = false);
    if (ok) _host.clear();
  }

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      child: Form(
        key: _formKey,
        child: Column(
          children: [
            GlassInput(
              label: 'Add a website',
              hint: 'example.com',
              icon: Icons.add_link_rounded,
              controller: _host,
              keyboardType: TextInputType.url,
              validator: Validators.target,
            ),
            const SizedBox(height: AppSpacing.md),
            GradientButton(
              label: 'Add target',
              icon: Icons.add_rounded,
              loading: _saving,
              onPressed: _add,
            ),
          ],
        ),
      ),
    );
  }
}

class _TargetCard extends StatefulWidget {
  final Target target;
  final Future<void> Function() reload;

  const _TargetCard({super.key, required this.target, required this.reload});

  @override
  State<_TargetCard> createState() => _TargetCardState();
}

class _TargetCardState extends State<_TargetCard> {
  bool _busy = false;

  Future<void> _run(Future<void> Function() action, String done) async {
    if (_busy) return;
    setState(() => _busy = true);
    final ok = await tryAction(context, () async {
      await action();
      await widget.reload();
    });
    if (!mounted) return;
    setState(() => _busy = false);
    if (ok) showMessage(context, done);
  }

  Future<void> _remove() async {
    final t = widget.target;
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: AppColors.surface2,
        title: Text('Remove ${t.host}?', style: AppText.heading3),
        content: Text(
          'Verification and monitoring end. Past assessments are kept.',
          style: AppText.body,
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Remove', style: TextStyle(color: AppColors.red)),
          ),
        ],
      ),
    );
    if (ok == true && mounted) {
      await _run(() => AppStore.api.deleteTarget(t.id), 'Target removed.');
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.target;
    return GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text(t.host, style: AppText.heading3)),
              SeverityBadge(
                t.verified ? 'Verified' : 'Not verified',
                severity: t.verified ? Severity.pass : Severity.medium,
              ),
              IconButton(
                tooltip: 'Remove target',
                onPressed: _busy ? null : _remove,
                icon: const Icon(
                  Icons.delete_outline_rounded,
                  size: 19,
                  color: AppColors.text3,
                ),
              ),
            ],
          ),
          if (t.scores.length > 1) ...[
            const SizedBox(height: AppSpacing.sm),
            Text('Score history', style: AppText.itemSub),
            const SizedBox(height: 6),
            MiniLineChart(
              height: 48,
              points: [for (final s in t.scores) 0.95 - 0.9 * s / 100],
            ),
          ],
          const SizedBox(height: AppSpacing.md),
          if (t.verified) ..._monitoring(t) else ..._proof(t),
        ],
      ),
    );
  }

  List<Widget> _monitoring(Target t) => [
    Text(
      t.nextRunAt == null
          ? 'Automatic checks are off.'
          : 'Next check: ${_when(t.nextRunAt!)}',
      style: AppText.itemSub,
    ),
    const SizedBox(height: AppSpacing.sm),
    SegmentedButton<String>(
      segments: const [
        ButtonSegment(value: 'off', label: Text('Off')),
        ButtonSegment(value: 'daily', label: Text('Daily')),
        ButtonSegment(value: 'weekly', label: Text('Weekly')),
      ],
      selected: {t.monitor},
      showSelectedIcon: false,
      expandedInsets: EdgeInsets.zero,
      onSelectionChanged: _busy
          ? null
          : (s) => _run(
              () => AppStore.api.setMonitoring(t.id, s.first),
              s.first == 'off'
                  ? 'Monitoring turned off.'
                  : 'Monitoring is on (${s.first}).',
            ),
    ),
  ];

  static String _when(DateTime at) {
    final hours = at.difference(DateTime.now()).inHours;
    if (hours < 1) return 'in a few minutes';
    if (hours < 48) return 'in ${countLabel(hours, 'hour')}';
    return 'in ${countLabel((hours / 24).round(), 'day')}';
  }

  List<Widget> _proof(Target t) => [
    if (t.dnsName != null) ...[
      Text('Option 1 · Add a DNS TXT record', style: AppText.itemTitle),
      const SizedBox(height: 6),
      _Copyable('Name', t.dnsName!),
      _Copyable('Value', t.proof),
      const SizedBox(height: AppSpacing.md),
      Text('Option 2 · Publish a file', style: AppText.itemTitle),
      const SizedBox(height: 6),
    ],
    _Copyable('File', t.filePath),
    _Copyable('Content', t.proof),
    const SizedBox(height: AppSpacing.md),
    GradientButton(
      label: 'Check now',
      icon: Icons.verified_user_outlined,
      loading: _busy,
      onPressed: () =>
          _run(() => AppStore.api.verifyTarget(t.id), '${t.host} is verified.'),
    ),
  ];
}

class _Copyable extends StatelessWidget {
  final String label;
  final String value;

  const _Copyable(this.label, this.value);

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        SizedBox(width: 58, child: Text(label, style: AppText.itemSub)),
        Expanded(child: MonoText(value, size: 11)),
        IconButton(
          tooltip: 'Copy $label',
          visualDensity: VisualDensity.compact,
          onPressed: () => copyText(context, value, '$label copied.'),
          icon: const Icon(Icons.copy_rounded, size: 15, color: AppColors.cyan),
        ),
      ],
    );
  }
}
