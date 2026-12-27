import 'package:flutter/material.dart';

import '../data/app_content.dart';
import '../data/app_store.dart';
import '../data/models.dart';
import '../theme/app_theme.dart';
import '../widgets/common.dart';
import '../widgets/glass_card.dart';
import '../widgets/load_state.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';

/// Every single check the server can run, grouped by module.
class ChecksScreen extends StatelessWidget {
  const ChecksScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Loader<CheckList>(
      load: AppStore.api.checks,
      layout: (context, children, reload) => ScreenBody(
        standalone: true,
        onRefresh: reload,
        children: [
          const ScreenHeader(
            showBack: true,
            eyebrow: 'Coverage',
            title: 'What is checked',
          ),
          ...children,
        ],
      ),
      builder: (context, list, _) => [
        Text(
          '${list.total} checks in ${countLabel(list.modules.length, 'module')}. '
          'Modules marked Owner run only on websites that you have verified.',
          style: AppText.body,
        ),
        const SizedBox(height: AppSpacing.md),
        for (final m in list.modules) ...[
          _ModuleChecks(m),
          const SizedBox(height: AppSpacing.sm),
        ],
      ],
    );
  }
}

class _ModuleChecks extends StatelessWidget {
  final ModuleChecks module;

  const _ModuleChecks(this.module);

  @override
  Widget build(BuildContext context) {
    final icon = AppContent.modules
        .where((m) => m.id == module.id)
        .map((m) => m.icon)
        .firstOrNull;
    return GlassCard(
      padding: EdgeInsets.zero,
      child: Theme(
        // No divider lines around the open list.
        data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
        child: ExpansionTile(
          leading: IconBox(icon: icon ?? Icons.rule_rounded, small: true),
          title: Text(module.title, style: AppText.itemTitle),
          subtitle: Text(
            countLabel(module.checks.length, 'check'),
            style: AppText.itemSub,
          ),
          trailing: module.ownerOnly
              ? const SeverityBadge('Owner', severity: Severity.info)
              : null,
          iconColor: AppColors.cyan,
          collapsedIconColor: AppColors.text3,
          childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
          children: [
            for (final c in module.checks)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 5),
                child: Row(
                  children: [
                    Expanded(child: Text(c.title, style: AppText.body)),
                    const SizedBox(width: AppSpacing.sm),
                    SeverityBadge(c.severity.name, severity: c.severity),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}
