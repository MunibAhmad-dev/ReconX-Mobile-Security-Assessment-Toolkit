import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'app_background.dart';

/// Scrollable page layout shared by every screen.
///
/// * Tab screens (inside the bottom navigation) use `standalone: false`, so
///   extra bottom space is left for the floating nav bar.
/// * Screens opened with Navigator.push use `standalone: true`, which adds
///   their own Scaffold and background.
class ScreenBody extends StatelessWidget {
  final List<Widget> children;
  final bool standalone;

  const ScreenBody({super.key, required this.children, this.standalone = false});

  @override
  Widget build(BuildContext context) {
    final list = SafeArea(
      bottom: standalone,
      child: ListView(
        padding: EdgeInsets.fromLTRB(
          AppSpacing.screen,
          AppSpacing.md,
          AppSpacing.screen,
          standalone ? AppSpacing.xxl : AppSpacing.navClearance,
        ),
        children: children,
      ),
    );

    if (!standalone) return list;
    return Scaffold(body: AppBackground(child: list));
  }
}
