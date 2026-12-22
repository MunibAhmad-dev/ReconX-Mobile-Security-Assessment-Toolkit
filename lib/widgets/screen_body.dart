import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'app_background.dart';
import 'motion.dart';

/// Scrollable page layout shared by every screen.
///
/// * Tab screens (inside the bottom navigation) use `standalone: false`, so
///   extra bottom space is left for the floating nav bar.
/// * Screens opened with Navigator.push use `standalone: true`, which adds
///   their own Scaffold and background.
///
/// Children enter with a staggered fade-and-rise. Items that scroll into view
/// later appear with a short reveal and no extra delay.
class ScreenBody extends StatefulWidget {
  final List<Widget> children;
  final bool standalone;

  /// Enables pull-to-refresh.
  final RefreshCallback? onRefresh;

  const ScreenBody({
    super.key,
    required this.children,
    this.standalone = false,
    this.onRefresh,
  });

  @override
  State<ScreenBody> createState() => _ScreenBodyState();
}

class _ScreenBodyState extends State<ScreenBody> {
  final _opened = DateTime.now();

  /// Spacing widgets do not get their own step in the stagger.
  static bool _isSpacer(Widget w) => w is SizedBox && w.child == null;

  List<Widget> _animated() {
    final initial =
        DateTime.now().difference(_opened) < const Duration(milliseconds: 900);
    var step = 0;
    return [
      for (final child in widget.children)
        if (_isSpacer(child))
          child
        else
          Reveal(
            delay: initial
                ? Motion.stagger * (step++).clamp(0, 9)
                : Duration.zero,
            child: child,
          ),
    ];
  }

  @override
  Widget build(BuildContext context) {
    Widget content = ListView(
      physics: const BouncingScrollPhysics(
        parent: AlwaysScrollableScrollPhysics(),
      ),
      padding: EdgeInsets.fromLTRB(
        AppSpacing.screen,
        AppSpacing.md,
        AppSpacing.screen,
        widget.standalone ? AppSpacing.xxl : AppSpacing.navClearance,
      ),
      children: _animated(),
    );
    if (widget.onRefresh != null) {
      content = RefreshIndicator(
        onRefresh: widget.onRefresh!,
        color: AppColors.cyan,
        backgroundColor: AppColors.surface2,
        child: content,
      );
    }
    final list = SafeArea(bottom: widget.standalone, child: content);

    if (!widget.standalone) return list;
    return Scaffold(body: AppBackground(child: list));
  }
}
