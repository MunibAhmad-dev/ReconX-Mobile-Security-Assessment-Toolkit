import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/models.dart';
import '../data/validators.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/form_dialog.dart';
import '../widgets/glass_card.dart';
import '../widgets/load_state.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';
import 'plan_screen.dart';

typedef _Data = ({List<ApiKey> keys, List<Webhook> webhooks, Plan plan});

/// API keys for build pipelines and webhooks for other systems.
class DeveloperScreen extends StatelessWidget {
  const DeveloperScreen({super.key});

  static Future<_Data> _load() async {
    final api = AppStore.api;
    final overview = await api.plan();
    return (
      keys: await api.apiKeys(),
      webhooks: await api.webhooks(),
      plan: overview.plan,
    );
  }

  Future<void> _addKey(
    BuildContext context,
    String scope,
    Future<void> Function() reload,
  ) async {
    var key = '';
    final done = await showFormDialog(
      context,
      title: scope == 'read' ? 'New read-only key' : 'New scan key',
      text: scope == 'read'
          ? 'It can read assessments and reports.'
          : 'It can also start assessments. It can never change your account.',
      fields: [
        DialogField(
          'Name, e.g. GitHub Actions',
          Icons.label_outline,
          (v) => Validators.required(v, 'Name'),
        ),
      ],
      action: 'Create',
      onSubmit: (v) async {
        key = await AppStore.api.createApiKey(v[0].trim(), scope);
      },
    );
    if (!done || !context.mounted) return;
    await showOnce(
      context,
      title: 'Your new API key',
      text: 'Store it as a secret in your build system. It is not shown again.',
      value: key,
    );
    await reload();
  }

  Future<void> _addWebhook(
    BuildContext context,
    Future<void> Function() reload,
  ) async {
    var secret = '';
    final done = await showFormDialog(
      context,
      title: 'Add webhook',
      text:
          'ReconX sends a signed message here when an assessment ends or '
          'monitoring finds a change.',
      fields: const [
        DialogField(
          'https:// address',
          Icons.link_rounded,
          Validators.webAddress,
          keyboardType: TextInputType.url,
        ),
      ],
      action: 'Add',
      onSubmit: (v) async {
        secret = await AppStore.api.addWebhook(v[0].trim());
      },
    );
    if (!done || !context.mounted) return;
    await showOnce(
      context,
      title: 'Signing secret',
      text:
          'Use it to check that messages really come from ReconX. It is not '
          'shown again.',
      value: secret,
    );
    await reload();
  }

  Future<void> _delete(
    BuildContext context,
    String what,
    String effect,
    Future<void> Function() action,
    Future<void> Function() reload,
  ) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: AppColors.surface2,
        title: Text('Delete $what?', style: AppText.heading3),
        content: Text(effect, style: AppText.body),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Delete', style: TextStyle(color: AppColors.red)),
          ),
        ],
      ),
    );
    if (ok != true || !context.mounted) return;
    await tryAction(context, () async {
      await action();
      await reload();
    });
  }

  @override
  Widget build(BuildContext context) {
    return Loader<_Data>(
      load: _load,
      layout: (context, children, reload) => ScreenBody(
        standalone: true,
        onRefresh: reload,
        children: [
          const ScreenHeader(
            showBack: true,
            eyebrow: 'Automation',
            title: 'API & webhooks',
            trailing: IconBox(icon: Icons.code_rounded, small: true),
          ),
          Text(
            'Check every release from your build pipeline, or send results to '
            'your own systems.',
            style: AppText.body,
          ),
          const SizedBox(height: AppSpacing.lg),
          ...children,
        ],
      ),
      builder: (context, data, reload) => data.plan.apiKeys == 0
          ? [_upgrade(context, data.plan)]
          : _content(context, data, reload),
    );
  }

  Widget _upgrade(BuildContext context, Plan plan) => GlassCard(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Not included in the ${plan.name} plan', style: AppText.heading3),
        const SizedBox(height: 6),
        Text(
          'API keys and webhooks are part of the Pro and Business plans.',
          style: AppText.body,
        ),
        const SizedBox(height: AppSpacing.lg),
        GradientButton(
          label: 'See plans',
          icon: Icons.workspace_premium_outlined,
          onPressed: () => openPlans(context),
        ),
      ],
    ),
  );

  List<Widget> _content(
    BuildContext context,
    _Data data,
    Future<void> Function() reload,
  ) => [
    SectionHeader(
      'API keys',
      trailing: '${data.keys.length} of ${data.plan.apiKeys}',
    ),
    for (final k in data.keys) ...[
      _Entry(
        title: k.name,
        code: k.hint,
        note: k.lastUsedAt == null
            ? 'Never used'
            : 'Last used ${formatWhen(k.lastUsedAt!)}',
        badge: SeverityBadge(
          k.scope == 'read' ? 'Read' : 'Scan',
          severity: Severity.info,
        ),
        onDelete: () => _delete(
          context,
          k.name,
          'Anything that uses this key stops working right away.',
          () => AppStore.api.deleteApiKey(k.id),
          reload,
        ),
      ),
      const SizedBox(height: AppSpacing.sm),
    ],
    Row(
      children: [
        Expanded(
          child: GhostButton(
            label: 'Scan key',
            icon: Icons.add_rounded,
            onPressed: () => _addKey(context, 'scan', reload),
          ),
        ),
        const SizedBox(width: AppSpacing.sm),
        Expanded(
          child: GhostButton(
            label: 'Read-only key',
            icon: Icons.add_rounded,
            onPressed: () => _addKey(context, 'read', reload),
          ),
        ),
      ],
    ),
    SectionHeader(
      'Webhooks',
      trailing: '${data.webhooks.length} of ${data.plan.webhooks}',
    ),
    for (final w in data.webhooks) ...[
      _Entry(
        title: Uri.parse(w.url).host,
        code: w.url,
        note: w.lastResult ?? 'Nothing sent yet',
        badge: SeverityBadge(
          w.active ? 'On' : 'Paused',
          severity: w.active ? Severity.pass : Severity.medium,
        ),
        onTest: () => tryAction(context, () async {
          final result = await AppStore.api.testWebhook(w.id);
          if (context.mounted) showMessage(context, result.lastResult ?? '');
          await reload();
        }),
        onDelete: () => _delete(
          context,
          'this webhook',
          'No more messages are sent to ${Uri.parse(w.url).host}.',
          () => AppStore.api.deleteWebhook(w.id),
          reload,
        ),
      ),
      const SizedBox(height: AppSpacing.sm),
    ],
    GhostButton(
      label: 'Add webhook',
      icon: Icons.add_link_rounded,
      onPressed: () => _addWebhook(context, reload),
    ),
  ];
}

class _Entry extends StatelessWidget {
  final String title;
  final String code;
  final String note;
  final Widget badge;
  final VoidCallback? onTest;
  final VoidCallback onDelete;

  const _Entry({
    required this.title,
    required this.code,
    required this.note,
    required this.badge,
    required this.onDelete,
    this.onTest,
  });

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text(title, style: AppText.itemTitle)),
              badge,
            ],
          ),
          const SizedBox(height: 6),
          MonoText(code, size: 11.5),
          const SizedBox(height: 4),
          Row(
            children: [
              Expanded(child: Text(note, style: AppText.itemSub)),
              if (onTest != null)
                TextButton(onPressed: onTest, child: const Text('Test')),
              IconButton(
                tooltip: 'Delete $title',
                onPressed: onDelete,
                icon: const Icon(
                  Icons.delete_outline_rounded,
                  size: 19,
                  color: AppColors.text3,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
