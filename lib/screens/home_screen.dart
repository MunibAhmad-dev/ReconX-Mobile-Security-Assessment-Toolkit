import '../data/app_store.dart';
import '../data/models.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/empty_state.dart';
import '../widgets/glass_card.dart';
import '../widgets/list_item_card.dart';
import '../widgets/load_state.dart';
import '../widgets/module_toggle.dart';
import '../widgets/motion.dart';
import '../widgets/progress.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';
import '../widgets/stat_card.dart';
import 'bug_reports_screen.dart';
import 'new_assessment_screen.dart';
import 'notifications_screen.dart';
import 'open_assessment.dart';

import 'package:flutter/material.dart';

import 'profile_screen.dart';
import 'programs_screen.dart';
import 'settings_screen.dart';
import 'setup_screen.dart';
import 'targets_screen.dart';

/// 03 · Home dashboard — workspace overview.
class HomeScreen extends StatelessWidget {
  /// Lets "View all" switch the bottom navigation to another tab.
  final ValueChanged<int> onOpenTab;

  const HomeScreen({super.key, required this.onOpenTab});

  void _push(BuildContext context, Widget screen) =>
      Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));

  void _startRecon(BuildContext context) => Navigator.of(context).push(
    MaterialPageRoute(
      builder: (_) => const NewAssessmentScreen(showBack: true),
    ),
  );

  @override
  Widget build(BuildContext context) {
    return AssessmentsBuilder(
      builder: (context, items, notice, ready) {
        final u = AppStore.user.value ?? const UserProfile(name: '', email: '');
        final board = AppStore.dashboard.value;
        final recent = items.take(3).toList();

        return ScreenBody(
          onRefresh: AppStore.refresh,
          children: [
            ScreenHeader(
              leading: const Align(
                alignment: Alignment.centerLeft,
                child: BrandLogo(),
              ),
              trailing: Row(
                children: [
                  Badge(
                    isLabelVisible: board.unread > 0,
                    label: Text('${board.unread}'),
                    backgroundColor: AppColors.red,
                    child: IconBox(
                      icon: Icons.notifications_none_rounded,
                      small: true,
                      onTap: () => Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => const NotificationsScreen(),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  IconBox(
                    small: true,
                    label: u.initials,
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute(builder: (_) => const ProfileScreen()),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  IconBox(
                    icon: Icons.settings_outlined,
                    small: true,
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute(builder: (_) => const SettingsScreen()),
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
              shaderCallback: (r) => AppColors.primaryGradient.createShader(r),
              // Room for letters such as p and g, which the mask would cut off.
              child: Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: Text(
                  '${u.firstName}.',
                  style: AppText.heading1.copyWith(fontSize: 32),
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.xl - 6),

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

            if (notice != null) ...[
              notice,
              const SizedBox(height: AppSpacing.md),
            ],

            // Stats (calculated by the server)
            Row(
              children: [
                for (final (i, stat) in _stats(items, board).indexed) ...[
                  if (i > 0) const SizedBox(width: AppSpacing.sm),
                  Expanded(child: StatCard(stat: stat)),
                ],
              ],
            ),

            const SectionHeader('Bug bounty'),
            GlassCard(
              padding: EdgeInsets.zero,
              child: Column(
                children: [
                  if (!u.emailVerified || !u.rulesAccepted)
                    ModuleRow(
                      icon: Icons.checklist_rounded,
                      title: 'Finish setting up',
                      subtitle: u.emailVerified
                          ? 'Accept the rules of use'
                          : 'Verify your email to add programs',
                      trailing: const Chevron(),
                      onTap: () => _push(context, const SetupScreen()),
                    ),
                  ModuleRow(
                    icon: Icons.flag_outlined,
                    title: 'Programs',
                    subtitle: 'Scope, rules and scope check',
                    trailing: const Chevron(),
                    onTap: () => _push(context, const ProgramsScreen()),
                  ),
                  ModuleRow(
                    icon: Icons.edit_note_rounded,
                    title: 'Bug reports',
                    subtitle: 'Drafts, status and rewards',
                    showDivider: false,
                    trailing: const Chevron(),
                    onTap: () => _push(context, const BugReportsScreen()),
                  ),
                ],
              ),
            ),

            if (board.trend.length > 1) ...[
              SectionHeader(
                'Security trend',
                trailing: 'Last ${board.trend.length} scans',
              ),
              GlassCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    MiniLineChart(
                      points: [
                        for (final s in board.trend) 0.95 - 0.9 * s / 100,
                      ],
                    ),
                    const SizedBox(height: AppSpacing.md),
                    Row(
                      children: [
                        for (final s in const [
                          Severity.critical,
                          Severity.high,
                          Severity.medium,
                          Severity.low,
                        ])
                          Expanded(
                            child: Row(
                              children: [
                                Container(
                                  width: 7,
                                  height: 7,
                                  decoration: BoxDecoration(
                                    color: severityColor(s),
                                    shape: BoxShape.circle,
                                  ),
                                ),
                                const SizedBox(width: 5),
                                Flexible(
                                  child: Text(
                                    '${board.open[s] ?? 0} ${s.name}',
                                    overflow: TextOverflow.ellipsis,
                                    style: AppText.itemSub,
                                  ),
                                ),
                              ],
                            ),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: AppSpacing.md),
            ListItemCard(
              leading: const IconBox(
                icon: Icons.verified_user_outlined,
                small: true,
              ),
              title: 'Targets & monitoring',
              subtitle: 'Verify your websites and check them automatically',
              trailing: const Chevron(),
              onTap: () => Navigator.of(
                context,
              ).push(MaterialPageRoute(builder: (_) => const TargetsScreen())),
            ),

            SectionHeader(
              'Recent assessments',
              trailing: items.isEmpty ? null : 'View all →',
              onTrailingTap: () => onOpenTab(2),
            ),
            if (recent.isEmpty && ready)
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
                subtitle: a.subtitle,
                trailing: SeverityBadge(
                  a.badgeLabel,
                  severity: a.badgeSeverity,
                ),
                onTap: () => openAssessment(context, a),
              ),
              const SizedBox(height: AppSpacing.sm),
            ],
          ],
        );
      },
    );
  }

  static List<StatItem> _stats(List<Assessment> items, Dashboard board) {
    // Bars: scans per day over the last five days.
    final now = DateTime.now();
    final perDay = [
      for (var back = 4; back >= 0; back--)
        items.where((a) {
          final d = a.createdAt.toLocal();
          final day = DateTime(now.year, now.month, now.day - back);
          return d.year == day.year && d.month == day.month && d.day == day.day;
        }).length,
    ];
    final busiest = perDay.fold(1, (a, b) => a > b ? a : b);
    final open = [
      for (final s in const [
        Severity.low,
        Severity.medium,
        Severity.high,
        Severity.critical,
      ])
        board.open[s] ?? 0,
    ];
    final most = open.fold(1, (a, b) => a > b ? a : b);
    final recent = board.trend.length > 5
        ? board.trend.sublist(board.trend.length - 5)
        : board.trend;

    // A small minimum keeps empty bars visible.
    double bar(num part) => part < 0.08 ? 0.08 : part.toDouble();
    return [
      StatItem(
        board.scans.toString().padLeft(2, '0'),
        'SCANS',
        countLabel(board.targets, 'target'),
        AppColors.mint,
        [for (final n in perDay) bar(n / busiest)],
      ),
      StatItem(
        board.openIssues.toString().padLeft(2, '0'),
        'OPEN ISSUES',
        board.scans == 0
            ? 'No data yet'
            : board.openIssues == 0
            ? 'All clear'
            : 'Need action',
        AppColors.amber,
        [for (final n in open) bar(n / most)],
      ),
      StatItem(
        board.averageScore?.toString() ?? '—',
        'AVG SCORE',
        'Out of 100',
        AppColors.blue,
        [for (final s in recent) bar(s / 100)],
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
