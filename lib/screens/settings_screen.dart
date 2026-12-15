import 'package:flutter/material.dart';

import '../data/sample_data.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/glass_card.dart';
import '../widgets/module_toggle.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';
import 'history_screen.dart';

/// 09 · Settings — preferences, safety controls and app info.
class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  bool _darkGlass = true;
  bool _haptics = true;
  bool _motion = true;
  bool _alerts = true;

  void _showEthicsPolicy() {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: AppColors.surface2,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(AppRadius.card)),
      ),
      builder: (context) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.xl),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Legal & ethics', style: AppText.heading2),
              const SizedBox(height: AppSpacing.md),
              Text(
                '• Only assess systems you own or have written permission to test.\n'
                '• Stay inside the approved scope and request caps.\n'
                '• Stop immediately if a service is disrupted.\n'
                '• Store evidence securely and share reports only with the owner.',
                style: AppText.body.copyWith(height: 1.9),
              ),
              const SizedBox(height: AppSpacing.lg),
              GradientButton(label: 'Got it', onPressed: () => Navigator.of(context).pop()),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _confirmClearHistory() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: AppColors.surface2,
        title: Text('Clear history?', style: AppText.heading3),
        content: Text(
          'This removes all saved assessments from this device.',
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
      showPrototypeMessage(context, 'History cleared (sample data — nothing was deleted).');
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

        // Appearance
        GlassCard(
          padding: EdgeInsets.zero,
          child: ModuleRow(
            icon: Icons.contrast,
            title: 'Appearance',
            subtitle: _darkGlass ? 'Dark glass · Tap to toggle' : 'Light glass · Week 13',
            showDivider: false,
            onTap: () => setState(() => _darkGlass = !_darkGlass),
            trailing: GlowToggle(
              value: _darkGlass,
              onChanged: (v) => setState(() => _darkGlass = v),
            ),
          ),
        ),

        const SectionHeader('Experience'),
        GlassCard(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              ModuleRow(
                icon: Icons.vibration,
                title: 'Haptic feedback',
                subtitle: 'Subtle tactile confirmations',
                trailing: GlowToggle(value: _haptics, onChanged: (v) => setState(() => _haptics = v)),
              ),
              ModuleRow(
                icon: Icons.radar,
                title: 'Motion effects',
                subtitle: 'Radar sweep and transitions',
                trailing: GlowToggle(value: _motion, onChanged: (v) => setState(() => _motion = v)),
              ),
              ModuleRow(
                icon: Icons.notifications_active_outlined,
                title: 'Scan completion alerts',
                subtitle: 'Notify when reports are ready',
                showDivider: false,
                trailing: GlowToggle(value: _alerts, onChanged: (v) => setState(() => _alerts = v)),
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
                onTap: _showEthicsPolicy,
              ),
              ModuleRow(
                icon: Icons.description_outlined,
                title: 'Assessment history',
                subtitle: 'Local saved records',
                showDivider: false,
                trailing: const Chevron(),
                onTap: () => Navigator.of(context).push(
                  MaterialPageRoute(builder: (_) => const HistoryScreen(showBack: true)),
                ),
              ),
            ],
          ),
        ),

        const SectionHeader('About ReconX'),
        GlassCard(
          child: Column(
            children: keyValueRows(const {
              'Version': '1.0.0 · Semester build',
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
        const SizedBox(height: AppSpacing.lg),
        const Eyebrow('Built for authorized security work', align: TextAlign.center),
      ],
    );
  }
}
