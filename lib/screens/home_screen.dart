import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/sample_data.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/empty_state.dart';
import '../widgets/glass_card.dart';
import '../widgets/list_item_card.dart';
import '../widgets/motion.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';
import '../widgets/stat_card.dart';
import 'new_assessment_screen.dart';
import 'profile_screen.dart';
import 'results_screen.dart';
import 'settings_screen.dart';

/// 03 · Home dashboard — workspace overview.
class HomeScreen extends StatelessWidget {
  /// Lets "View all" switch the bottom navigation to another tab.
  final ValueChanged<int> onOpenTab;

  const HomeScreen({super.key, required this.onOpenTab});

  void _startRecon(BuildContext context) => Navigator.of(context).push(
    MaterialPageRoute(
      builder: (_) => const NewAssessmentScreen(showBack: true),
    ),
  );

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<UserProfile?>(
      valueListenable: AppStore.user,
      builder: (context, user, _) => ValueListenableBuilder<List<Assessment>>(
        valueListenable: AppStore.assessments,
        builder: (context, items, _) {
          final u = user ?? SampleData.defaultUser;
          final recent = items.take(2).toList();

          return ScreenBody(
            children: [
              ScreenHeader(
                leading: const Align(
                  alignment: Alignment.centerLeft,
                  child: BrandLogo(),
                ),
                trailing: Row(
                  children: [
                    IconBox(
                      label: u.initials,
                      onTap: () => Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => const ProfileScreen(),
                        ),
                      ),
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    IconBox(
                      icon: Icons.settings_outlined,
                      small: true,
                      onTap: () => Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => const SettingsScreen(),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              Eyebrow(_todayLabel()),
              const SizedBox(height: 6),
              Text(
                '${_greeting()},',
                style: AppText.heading1.copyWith(fontSize: 32),
              ),
              ShaderMask(
                blendMode: BlendMode.srcIn,
                shaderCallback: (r) =>
                    AppColors.primaryGradient.createShader(r),
                child: Text(
                  '${u.firstName}.',
                  style: AppText.heading1.copyWith(fontSize: 32),
                ),
              ),
              const SizedBox(height: AppSpacing.xl),

              // Hero card with a slowly travelling light on its border.
              GlowBorder(
                radius: AppRadius.card,
                child: GlassCard(
                  hero: true,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Row(
                        children: [
                          SeverityBadge(
                            'Workspace ready',
                            severity: Severity.pass,
                          ),
                          Spacer(),
                          Icon(
                            Icons.auto_awesome,
                            color: AppColors.cyan,
                            size: 20,
                          ),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.lg),
                      Text(
                        'Your next assessment\nstarts here.',
                        style: AppText.heading2,
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      Text(
                        'Run a controlled security review of an authorized target.',
                        style: AppText.body,
                      ),
                      const SizedBox(height: AppSpacing.lg),
                      GradientButton(
                        label: 'Start Recon',
                        icon: Icons.gps_fixed,
                        onPressed: () => _startRecon(context),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: AppSpacing.md),

              // Stats (calculated from the saved assessments)
              Row(
                children: [
                  for (final (i, stat) in _stats(items).indexed) ...[
                    if (i > 0) const SizedBox(width: AppSpacing.sm),
                    Expanded(child: StatCard(stat: stat)),
                  ],
                ],
              ),

              SectionHeader(
                'Recent assessments',
                trailing: items.isEmpty ? null : 'View all →',
                onTrailingTap: () => onOpenTab(2),
              ),
              if (recent.isEmpty)
                EmptyState(
                  icon: Icons.radar,
                  title: 'No assessments yet',
                  message:
                      'Start your first authorized scan to see results here.',
                  actionLabel: 'Start Recon',
                  actionIcon: Icons.gps_fixed,
                  onAction: () => _startRecon(context),
                ),
              for (final a in recent) ...[
                ListItemCard(
                  leading: const IconBox(icon: Icons.radar, small: true),
                  title: a.domain,
                  subtitle: a.when,
                  trailing: SeverityBadge(
                    a.badgeLabel,
                    severity: a.badgeSeverity,
                  ),
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => ResultsScreen(assessment: a),
                    ),
                  ),
                ),
                const SizedBox(height: AppSpacing.sm),
              ],
            ],
          );
        },
      ),
    );
  }

  static List<StatItem> _stats(List<Assessment> items) {
    final toReview = items
        .where((a) => a.badgeSeverity != Severity.pass)
        .length;
    final best = items.isEmpty
        ? null
        : items.map((a) => a.score).reduce((a, b) => a > b ? a : b);
    return [
      StatItem(
        items.length.toString().padLeft(2, '0'),
        'SCANS',
        'Saved locally',
        AppColors.mint,
        const [.35, .55, .45, .7, .9],
      ),
      StatItem(
        toReview.toString().padLeft(2, '0'),
        'TO REVIEW',
        toReview == 0 ? 'All clear' : 'Need action',
        AppColors.amber,
        const [.6, .8, .5, .7, .6],
      ),
      StatItem(
        best?.toString() ?? '—',
        'BEST SCORE',
        'Out of 100',
        AppColors.blue,
        const [.4, .65, .85, .6, .75],
      ),
    ];
  }

  static String _greeting() {
    final h = DateTime.now().hour;
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  }

  static String _todayLabel() {
    const days = [
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ];
    const months = [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ];
    final d = DateTime.now();
    return '${days[d.weekday - 1]}, ${d.day} ${months[d.month - 1]} ${d.year}';
  }
}
