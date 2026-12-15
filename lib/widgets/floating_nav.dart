import 'dart:ui';

import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'motion.dart';

class NavItem {
  final IconData icon;
  final IconData activeIcon;
  final String label;

  const NavItem(this.icon, this.label, {IconData? activeIcon})
    : activeIcon = activeIcon ?? icon;
}

/// Frosted floating bottom navigation bar.
/// A glowing pill slides behind the active tab; its icon fills in and lifts.
class FloatingNavigation extends StatelessWidget {
  final List<NavItem> items;
  final int currentIndex;
  final ValueChanged<int> onTap;

  const FloatingNavigation({
    super.key,
    required this.items,
    required this.currentIndex,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    const radius = 26.0;

    return SafeArea(
      top: false,
      minimum: const EdgeInsets.fromLTRB(16, 0, 16, 14),
      child: DecoratedBox(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(radius),
          boxShadow: const [
            BoxShadow(
              color: Color(0x80000000),
              blurRadius: 30,
              offset: Offset(0, 12),
            ),
          ],
        ),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(radius),
          child: BackdropFilter(
            filter: ImageFilter.blur(sigmaX: 26, sigmaY: 26),
            child: Container(
              height: 70,
              padding: const EdgeInsets.all(6),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Color(0xD915181F), Color(0xF00D0F14)],
                ),
                borderRadius: BorderRadius.circular(radius),
                border: Border.all(color: const Color(0x2994A3B8)),
              ),
              child: LayoutBuilder(
                builder: (context, c) {
                  final w = c.maxWidth / items.length;
                  return Stack(
                    children: [
                      // Sliding active pill.
                      AnimatedPositioned(
                        duration: Motion.slow,
                        curve: Curves.easeOutBack,
                        left: w * currentIndex,
                        top: 0,
                        bottom: 0,
                        width: w,
                        child: const _ActivePill(),
                      ),
                      Row(
                        children: [
                          for (var i = 0; i < items.length; i++)
                            Expanded(
                              child: _NavButton(
                                item: items[i],
                                active: i == currentIndex,
                                onTap: () {
                                  if (i != currentIndex) tapFeedback();
                                  onTap(i);
                                },
                              ),
                            ),
                        ],
                      ),
                    ],
                  );
                },
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _ActivePill extends StatelessWidget {
  const _ActivePill();

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 4),
      child: DecoratedBox(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(20),
          gradient: const LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [Color(0x333B82F6), Color(0x246366F1)],
          ),
          border: Border.all(color: const Color(0x4D3B82F6)),
          boxShadow: const [
            BoxShadow(color: Color(0x263B82F6), blurRadius: 18),
          ],
        ),
      ),
    );
  }
}

class _NavButton extends StatelessWidget {
  final NavItem item;
  final bool active;
  final VoidCallback onTap;

  const _NavButton({
    required this.item,
    required this.active,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final color = active ? AppColors.cyan : AppColors.text3;

    return Semantics(
      selected: active,
      button: true,
      label: item.label,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: Pressable(
          scale: 0.9,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              AnimatedScale(
                scale: active ? 1.12 : 1,
                duration: Motion.medium,
                curve: Curves.easeOutBack,
                child: AnimatedSwitcher(
                  duration: Motion.fast,
                  child: Icon(
                    active ? item.activeIcon : item.icon,
                    key: ValueKey(active),
                    color: color,
                    size: 22,
                    shadows: active
                        ? const [Shadow(color: AppColors.cyan, blurRadius: 14)]
                        : null,
                  ),
                ),
              ),
              const SizedBox(height: 4),
              AnimatedDefaultTextStyle(
                duration: Motion.medium,
                style: AppText.badge.copyWith(
                  fontSize: 9.5,
                  color: active ? AppColors.text : AppColors.text3,
                  letterSpacing: 0.6,
                ),
                child: Text(item.label.toUpperCase()),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
