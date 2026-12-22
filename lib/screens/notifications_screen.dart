import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/models.dart';
import '../theme/app_theme.dart';
import '../widgets/common.dart';
import '../widgets/empty_state.dart';
import '../widgets/list_item_card.dart';
import '../widgets/load_state.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';
import 'open_assessment.dart';

/// What monitoring found: new problems, fixes and checks that failed.
class NotificationsScreen extends StatelessWidget {
  const NotificationsScreen({super.key});

  Future<List<AppNotification>> _load() async {
    final list = await AppStore.api.notifications();
    if (list.any((n) => !n.read)) {
      await AppStore.api.markNotificationsRead();
      AppStore.refresh(); // updates the counter on the home screen
    }
    return list;
  }

  Future<void> _open(BuildContext context, String scanId) async {
    await tryAction(context, () async {
      final details = await AppStore.api.details(scanId);
      if (context.mounted) openAssessment(context, details.assessment);
    });
  }

  @override
  Widget build(BuildContext context) {
    return Loader<List<AppNotification>>(
      load: _load,
      layout: (context, children, reload) => ScreenBody(
        standalone: true,
        onRefresh: reload,
        children: [
          const ScreenHeader(
            showBack: true,
            eyebrow: 'Monitoring',
            title: 'Notifications',
          ),
          ...children,
        ],
      ),
      builder: (context, items, _) => [
        if (items.isEmpty)
          const EmptyState(
            icon: Icons.notifications_none_rounded,
            title: 'Nothing new',
            message:
                'Turn on monitoring for a target to be told when its '
                'security changes.',
          ),
        for (final n in items) ...[
          ListItemCard(
            leading: Icon(
              switch (n.level) {
                'success' => Icons.trending_up_rounded,
                'warning' => Icons.warning_amber_rounded,
                _ => Icons.info_outline,
              },
              color: switch (n.level) {
                'success' => AppColors.mint,
                'warning' => AppColors.amber,
                _ => AppColors.cyan,
              },
            ),
            title: n.title,
            subtitle: '${n.body}\n${formatWhen(n.createdAt)}',
            trailing: n.read
                ? null
                : const SeverityBadge('New', severity: Severity.info),
            onTap: n.scanId == null ? null : () => _open(context, n.scanId!),
          ),
          const SizedBox(height: AppSpacing.sm),
        ],
      ],
    );
  }
}
