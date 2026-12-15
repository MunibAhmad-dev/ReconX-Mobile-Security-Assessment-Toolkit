import 'package:flutter/material.dart';

import '../widgets/app_background.dart';
import '../widgets/floating_nav.dart';
import 'history_screen.dart';
import 'home_screen.dart';
import 'new_assessment_screen.dart';
import 'reports_list_screen.dart';

/// Holds the four main tabs and the floating bottom navigation bar.
/// IndexedStack keeps each tab's state (e.g. typed text) when switching.
class MainShell extends StatefulWidget {
  const MainShell({super.key});

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  int _index = 0;

  static const _navItems = [
    NavItem(Icons.home_outlined, 'Home'),
    NavItem(Icons.travel_explore, 'Scan'),
    NavItem(Icons.history, 'History'),
    NavItem(Icons.description_outlined, 'Reports'),
  ];

  void _openTab(int i) => setState(() => _index = i);

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      extendBody: true,
      body: AppBackground(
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
      bottomNavigationBar: FloatingNavigation(
        items: _navItems,
        currentIndex: _index,
        onTap: _openTab,
      ),
    );
  }
}
