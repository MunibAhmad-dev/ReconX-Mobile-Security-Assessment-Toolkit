import 'dart:ui';

import 'package:flutter/material.dart';

import '../theme/app_theme.dart';

class NavItem {
  final IconData icon;
  final String label;

  const NavItem(this.icon, this.label);
}

/// Frosted floating bottom navigation bar with a glowing active indicator.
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
    return SafeArea(
      top: false,
      minimum: const EdgeInsets.fromLTRB(14, 0, 14, 12),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(22),
        child: BackdropFilter(
          filter: ImageFilter.blur(sigmaX: 24, sigmaY: 24),
          child: Container(
            height: 68,
            decoration: BoxDecoration(
              color: const Color(0xE00A1222),
              borderRadius: BorderRadius.circular(22),
              border: Border.all(color: const Color(0x2482B4FF)),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (var i = 0; i < items.length; i++)
                  Expanded(
                    child: _NavButton(
                      item: items[i],
                      active: i == currentIndex,
                      onTap: () => onTap(i),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _NavButton extends StatelessWidget {
  final NavItem item;
  final bool active;
  final VoidCallback onTap;

  const _NavButton({required this.item, required this.active, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final color = active ? AppColors.cyan : AppColors.text3;

    return InkWell(
      onTap: onTap,
      child: Stack(
        alignment: Alignment.center,
        children: [
          // Glowing indicator line at the top of the active tab.
          Positioned(
            top: 0,
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 250),
              width: active ? 36 : 0,
              height: 2.5,
              decoration: BoxDecoration(
                color: AppColors.cyan,
                borderRadius: const BorderRadius.vertical(bottom: Radius.circular(2)),
                boxShadow: const [BoxShadow(color: AppColors.cyan, blurRadius: 10)],
              ),
            ),
          ),
          Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(item.icon, color: color, size: 23),
              const SizedBox(height: 4),
              Text(
                item.label.toUpperCase(),
                style: AppText.badge.copyWith(fontSize: 9.5, color: color, letterSpacing: 0.5),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
