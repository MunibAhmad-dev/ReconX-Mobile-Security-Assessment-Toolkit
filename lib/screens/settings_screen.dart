import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/sample_data.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/glass_card.dart';
import '../widgets/module_toggle.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';
import 'history_screen.dart';
import 'legal_screen.dart';
import 'profile_screen.dart';
import 'sign_in_screen.dart';

/// 09 · Settings — account, preferences, safety controls and app info.
class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  bool _haptics = true;
  bool _alerts = true;

  void _push(Widget screen) =>
      Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));

  Future<void> _confirmClearHistory() async {
    final count = AppStore.assessments.value.length;
    if (count == 0) {
      showPrototypeMessage(context, 'History is already empty.');
      return;
    }
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: AppColors.surface2,
        title: Text('Clear history?', style: AppText.heading3),
        content: Text(
          'This removes all $count saved assessments and their reports from this device.',
          style: AppText.body,
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Clear', style: TextStyle(color: AppColors.red)),
          ),
        ],
      ),
    );
    if (ok == true && mounted) {
      AppStore.clearHistory();
      showPrototypeMessage(
        context,
        'History cleared ($count assessments removed).',
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return ScreenBody(
      standalone: true,
      children: [
        const ScreenHeader(
          showBack: true,
          leading: Align(alignment: Alignment.centerLeft, child: BrandLogo()),
          trailing: IconBox(icon: Icons.settings_outlined, small: true),
        ),
        const Eyebrow('Preferences'),
        const SizedBox(height: 6),
        Text('Settings', style: AppText.heading1),
        const SizedBox(height: AppSpacing.xl),

        // Account
        ValueListenableBuilder<UserProfile?>(
          valueListenable: AppStore.user,
          builder: (context, user, _) {
            final u = user ?? SampleData.defaultUser;
            return GlassCard(
              onTap: () => _push(const ProfileScreen()),
              child: Row(
                children: [
                  IconBox(label: u.initials),
                  const SizedBox(width: AppSpacing.md),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(u.name, style: AppText.itemTitle),
                        const SizedBox(height: 2),
                        Text(
                          u.email,
                          overflow: TextOverflow.ellipsis,
                          style: AppText.itemSub,
                        ),
                      ],
                    ),
                  ),
                  const Chevron(),
                ],
              ),
            );
          },
        ),

        const SectionHeader('Experience'),
        GlassCard(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              const ModuleRow(
                icon: Icons.contrast,
                title: 'Appearance',
                subtitle: 'Dark glass theme',
                trailing: SeverityBadge('Dark', severity: Severity.info),
              ),
              ModuleRow(
                icon: Icons.vibration,
                title: 'Haptic feedback',
                subtitle: 'Subtle tactile confirmations',
                trailing: GlowToggle(
                  value: _haptics,
                  onChanged: (v) => setState(() => _haptics = v),
                ),
              ),
              ValueListenableBuilder<bool>(
                valueListenable: AppStore.motionEnabled,
                builder: (context, motion, _) => ModuleRow(
                  icon: Icons.radar,
                  title: 'Motion effects',
                  subtitle: motion
                      ? 'Radar sweep and transitions'
                      : 'Animations paused',
                  onTap: () => AppStore.motionEnabled.value = !motion,
                  trailing: GlowToggle(
                    value: motion,
                    onChanged: (v) => AppStore.motionEnabled.value = v,
                  ),
                ),
              ),
              ModuleRow(
                icon: Icons.notifications_active_outlined,
                title: 'Scan completion alerts',
                subtitle: 'Notify when reports are ready',
                showDivider: false,
                trailing: GlowToggle(
                  value: _alerts,
                  onChanged: (v) => setState(() => _alerts = v),
                ),
              ),
            ],
          ),
        ),

        const SectionHeader('Safety controls'),
        GlassCard(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              const ModuleRow(
                icon: Icons.timer_outlined,
                title: 'Request rate limits',
                subtitle: 'Conservative · max 10 requests',
                trailing: SeverityBadge('On', severity: Severity.pass),
              ),
              ModuleRow(
                icon: Icons.shield_outlined,
                title: 'Legal & ethics',
                subtitle: 'Authorization and scope policy',
                trailing: const Chevron(),
                onTap: () => _push(const LegalScreen()),
              ),
              ValueListenableBuilder<List<Assessment>>(
                valueListenable: AppStore.assessments,
                builder: (context, items, _) => ModuleRow(
                  icon: Icons.description_outlined,
                  title: 'Assessment history',
                  subtitle: '${items.length} local saved records',
                  showDivider: false,
                  trailing: const Chevron(),
                  onTap: () => _push(const HistoryScreen(showBack: true)),
                ),
              ),
            ],
          ),
        ),

        const SectionHeader('About ReconX'),
        GlassCard(
          child: Column(
            children: keyValueRows(const {
              'Version': '1.1.0 · Week 13 build',
              'Design system': 'ReconX Glass UI v2',
            }),
          ),
        ),
        const SizedBox(height: AppSpacing.lg),

        GhostButton(
          label: 'Clear assessment history',
          icon: Icons.delete_outline_rounded,
          danger: true,
          onPressed: _confirmClearHistory,
        ),
        const SizedBox(height: AppSpacing.sm),
        GhostButton(
          label: 'Sign out',
          icon: Icons.logout_rounded,
          onPressed: () => confirmAndSignOut(context),
        ),
        const SizedBox(height: AppSpacing.lg),
        const Eyebrow(
          'Built for authorized security work',
          align: TextAlign.center,
        ),
      ],
    );
  }
}
