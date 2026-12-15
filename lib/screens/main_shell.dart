import 'package:flutter/material.dart';

import '../widgets/app_background.dart';
import '../widgets/floating_nav.dart';
import '../widgets/motion.dart';
import 'history_screen.dart';
import 'home_screen.dart';
import 'new_assessment_screen.dart';
import 'reports_list_screen.dart';

/// Holds the four main tabs and the floating bottom navigation bar.
/// IndexedStack keeps each tab's state (e.g. typed text) when switching;
/// a short fade-and-rise plays every time the tab changes.
class MainShell extends StatefulWidget {
  const MainShell({super.key});

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell>
    with SingleTickerProviderStateMixin {
  int _index = 0;

  late final AnimationController _switch = AnimationController(
    vsync: this,
    duration: Motion.medium,
    value: 1,
  );

  static const _navItems = [
    NavItem(
      Icons.space_dashboard_outlined,
      'Home',
      activeIcon: Icons.space_dashboard_rounded,
    ),
    NavItem(Icons.radar_outlined, 'Scan', activeIcon: Icons.radar),
    NavItem(
      Icons.history_rounded,
      'History',
      activeIcon: Icons.manage_history_rounded,
    ),
    NavItem(
      Icons.description_outlined,
      'Reports',
      activeIcon: Icons.description_rounded,
    ),
  ];

  void _openTab(int i) {
    if (i == _index) return;
    setState(() => _index = i);
    if (!Motion.reduced) _switch.forward(from: 0);
  }

  @override
  void dispose() {
    _switch.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = CurvedAnimation(parent: _switch, curve: Motion.emphasized);

    // System back on Scan / History / Reports returns to Home first;
    // only back on Home leaves the app (standard Android behaviour).
    return PopScope(
      canPop: _index == 0,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _openTab(0);
      },
      child: _buildShell(t),
    );
  }

  Widget _buildShell(Animation<double> t) {
    return Scaffold(
      extendBody: true,
      body: AppBackground(
        child: FadeTransition(
          opacity: t,
          child: SlideTransition(
            position: Tween(
              begin: const Offset(0, 0.02),
              end: Offset.zero,
            ).animate(t),
            child: IndexedStack(
              index: _index,
              children: [
                HomeScreen(onOpenTab: _openTab),
                const NewAssessmentScreen(),
                HistoryScreen(onOpenTab: _openTab),
                ReportsListScreen(onOpenTab: _openTab),
              ],
            ),
          ),
        ),
      ),
      bottomNavigationBar: FloatingNavigation(
        items: _navItems,
        currentIndex: _index,
        onTap: _openTab,
      ),
    );
  }
}
