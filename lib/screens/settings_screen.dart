import 'package:flutter/material.dart';

import '../data/app_content.dart';
import '../data/app_store.dart';
import '../data/models.dart';
import '../data/validators.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/form_dialog.dart';
import '../widgets/glass_card.dart';
import '../widgets/load_state.dart';
import '../widgets/module_toggle.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';
import 'activity_screen.dart';
import 'developer_screen.dart';
import 'history_screen.dart';
import 'legal_screen.dart';
import 'notifications_screen.dart';
import 'plan_screen.dart';
import 'profile_screen.dart';
import 'security_screen.dart';
import 'sign_in_screen.dart';
import 'targets_screen.dart';

/// 09 · Settings — account, preferences, safety controls and app info.
class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  void _push(Widget screen) =>
      Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));

  Future<void> _confirmClearHistory() async {
    final count = AppStore.assessments.value.length;
    if (count == 0) {
      showMessage(context, 'History is already empty.');
      return;
    }
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: AppColors.surface2,
        title: Text('Clear history?', style: AppText.heading3),
        content: Text(
          'This removes all $count saved assessments and their reports from your account. It cannot be undone.',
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
      final done = await tryAction(context, AppStore.clearHistory);
      if (done && mounted) {
        showMessage(context, 'History cleared ($count assessments removed).');
      }
    }
  }

  Future<void> _deleteAccount() async {
    final deleted = await showFormDialog(
      context,
      title: 'Delete account?',
      text:
          'This permanently deletes your profile, targets, assessments and '
          'reports. Enter your password to confirm.',
      fields: [
        DialogField(
          'Password',
          Icons.lock_outline,
          (v) => Validators.required(v, 'Password'),
          secret: true,
        ),
      ],
      action: 'Delete',
      danger: true,
      onSubmit: (v) => AppStore.deleteAccount(v[0]),
    );
    if (!deleted || !mounted) return;
    showMessage(context, 'Your account and all its data were deleted.');
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const SignInScreen()),
      (route) => false,
    );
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
            final u = user ?? const UserProfile(name: '', email: '');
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

        const SizedBox(height: AppSpacing.sm),
        ValueListenableBuilder<UserProfile?>(
          valueListenable: AppStore.user,
          builder: (context, user, _) => GlassCard(
            padding: EdgeInsets.zero,
            child: Column(
              children: [
                ModuleRow(
                  icon: Icons.shield_outlined,
                  title: 'Security',
                  subtitle: 'Password, two-factor login and devices',
                  trailing: user?.emailVerified ?? true
                      ? const Chevron()
                      : const SeverityBadge(
                          'Verify email',
                          severity: Severity.medium,
                        ),
                  onTap: () => _push(const SecurityScreen()),
                ),
                ModuleRow(
                  icon: Icons.workspace_premium_outlined,
                  title: 'Plan & usage',
                  subtitle: 'Limits and what they include',
                  trailing: SeverityBadge(
                    user?.plan ?? 'free',
                    severity: Severity.info,
                  ),
                  onTap: () => _push(const PlanScreen()),
                ),
                ModuleRow(
                  icon: Icons.code_rounded,
                  title: 'API & webhooks',
                  subtitle: 'Build pipelines and integrations',
                  trailing: const Chevron(),
                  showDivider: false,
                  onTap: () => _push(const DeveloperScreen()),
                ),
              ],
            ),
          ),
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
                trailing: ValueListenableBuilder<bool>(
                  valueListenable: AppStore.hapticsEnabled,
                  builder: (context, on, _) =>
                      GlowToggle(value: on, onChanged: AppStore.setHaptics),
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
                  showDivider: false,
                  onTap: () => AppStore.setMotion(!motion),
                  trailing: GlowToggle(
                    value: motion,
                    onChanged: AppStore.setMotion,
                  ),
                ),
              ),
            ],
          ),
        ),

        const SectionHeader('Workspace'),
        GlassCard(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              ModuleRow(
                icon: Icons.language_rounded,
                title: 'Targets & monitoring',
                subtitle: 'Ownership and automatic checks',
                trailing: const Chevron(),
                onTap: () => _push(const TargetsScreen()),
              ),
              ModuleRow(
                icon: Icons.notifications_none_rounded,
                title: 'Notifications',
                subtitle: 'What monitoring found',
                trailing: const Chevron(),
                onTap: () => _push(const NotificationsScreen()),
              ),
              ValueListenableBuilder<UserProfile?>(
                valueListenable: AppStore.user,
                builder: (context, user, _) => ModuleRow(
                  icon: Icons.mail_outline_rounded,
                  title: 'Email alerts',
                  subtitle: user?.emailVerified ?? false
                      ? 'When monitoring finds a problem'
                      : 'Verify your email address to receive them',
                  trailing: GlowToggle(
                    value: user?.emailAlerts ?? true,
                    onChanged: (on) =>
                        tryAction(context, () => AppStore.setEmailAlerts(on)),
                  ),
                ),
              ),
              ModuleRow(
                icon: Icons.receipt_long_outlined,
                title: 'Activity log',
                subtitle: 'Everything done with this account',
                showDivider: false,
                trailing: const Chevron(),
                onTap: () => _push(const ActivityScreen()),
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
                subtitle: 'At most 5 pages per second, up to your plan limit',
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
                  subtitle: countLabel(items.length, 'saved record'),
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
              'Version': AppContent.appVersion,
              'Backend': 'ReconX API · Express',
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
        const SizedBox(height: AppSpacing.sm),
        GhostButton(
          label: 'Delete account',
          icon: Icons.person_remove_outlined,
          danger: true,
          onPressed: _deleteAccount,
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
