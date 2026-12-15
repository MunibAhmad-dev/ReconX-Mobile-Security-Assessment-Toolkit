import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'common.dart';

/// Small glowing on/off switch from the design.
class GlowToggle extends StatelessWidget {
  final bool value;
  final ValueChanged<bool> onChanged;

  const GlowToggle({super.key, required this.value, required this.onChanged});

  @override
  Widget build(BuildContext context) {
    return Semantics(
      toggled: value,
      child: GestureDetector(
        onTap: () => onChanged(!value),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 250),
          width: 44,
          height: 26,
          padding: const EdgeInsets.all(3),
          decoration: BoxDecoration(
            color: value ? const Color(0x403B82F6) : const Color(0x1AFFFFFF),
            borderRadius: BorderRadius.circular(99),
            border: Border.all(
              color: value ? const Color(0x663B82F6) : const Color(0x1FFFFFFF),
            ),
          ),
          child: AnimatedAlign(
            duration: const Duration(milliseconds: 250),
            curve: Curves.easeOut,
            alignment: value ? Alignment.centerRight : Alignment.centerLeft,
            child: Container(
              width: 18,
              height: 18,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: value ? AppColors.cyan : AppColors.text2,
                boxShadow: value
                    ? const [
                        BoxShadow(color: Color(0x993B82F6), blurRadius: 10),
                      ]
                    : null,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// One row inside a grouped settings / modules card:
/// icon, title, subtitle and a trailing widget (toggle, badge or chevron).
class ModuleRow extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final Widget trailing;
  final bool showDivider;
  final VoidCallback? onTap;

  const ModuleRow({
    super.key,
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.trailing,
    this.showDivider = true,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: BoxDecoration(
          border: showDivider
              ? const Border(bottom: BorderSide(color: Color(0x0FFFFFFF)))
              : null,
        ),
        child: Row(
          children: [
            IconBox(icon: icon, small: true),
            const SizedBox(width: AppSpacing.md),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: AppText.itemTitle),
                  const SizedBox(height: 2),
                  Text(subtitle, style: AppText.itemSub),
                ],
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            trailing,
          ],
        ),
      ),
    );
  }
}

/// Grey chevron used as a trailing widget for navigational rows.
class Chevron extends StatelessWidget {
  const Chevron({super.key});

  @override
  Widget build(BuildContext context) {
    return const Icon(
      Icons.chevron_right_rounded,
      color: AppColors.text3,
      size: 22,
    );
  }
}
