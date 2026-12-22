import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/models.dart';
import '../theme/app_theme.dart';
import '../widgets/common.dart';
import '../widgets/list_item_card.dart';
import '../widgets/load_state.dart';
import '../widgets/screen_body.dart';

/// Audit trail of the account, recorded by the server.
class ActivityScreen extends StatelessWidget {
  const ActivityScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Loader<List<ActivityEntry>>(
      load: AppStore.api.activity,
      layout: (context, children, reload) => ScreenBody(
        standalone: true,
        onRefresh: reload,
        children: [
          const ScreenHeader(
            showBack: true,
            eyebrow: 'Accountability',
            title: 'Activity log',
          ),
          ...children,
        ],
      ),
      builder: (context, items, _) => [
        for (final e in items) ...[
          ListItemCard(
            leading: IconBox(
              small: true,
              icon: switch (e.action.split('.').first) {
                'scan' => Icons.radar,
                'target' => Icons.language_rounded,
                'report' => Icons.link_rounded,
                'plan' => Icons.workspace_premium_outlined,
                'key' || 'webhook' => Icons.code_rounded,
                _ => Icons.person_outline,
              },
            ),
            title: e.title,
            subtitle: [
              if (e.detail.isNotEmpty) e.detail,
              formatWhen(e.createdAt),
            ].join(' · '),
          ),
          const SizedBox(height: AppSpacing.sm),
        ],
      ],
    );
  }
}
