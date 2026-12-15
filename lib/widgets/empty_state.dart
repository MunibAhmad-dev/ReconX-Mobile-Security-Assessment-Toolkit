import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'buttons.dart';
import 'glass_card.dart';
import 'motion.dart';

/// Shown when a list has no items: icon, short title, helpful message and
/// an optional action button so the user is never stuck.
class EmptyState extends StatelessWidget {
  final IconData icon;
  final String title;
  final String message;
  final String? actionLabel;
  final IconData? actionIcon;
  final VoidCallback? onAction;

  const EmptyState({
    super.key,
    required this.icon,
    required this.title,
    required this.message,
    this.actionLabel,
    this.actionIcon,
    this.onAction,
  });

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.xl,
        vertical: AppSpacing.xxl,
      ),
      child: Column(
        children: [
          TweenAnimationBuilder<double>(
            tween: Tween(begin: 0.5, end: 1),
            duration: Motion.reduced
                ? Duration.zero
                : const Duration(milliseconds: 900),
            curve: Curves.elasticOut,
            builder: (context, s, child) =>
                Transform.scale(scale: s, child: child),
            child: Container(
              width: 64,
              height: 64,
              decoration: BoxDecoration(
                gradient: AppColors.iconBoxGradient,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: const Color(0x403B82F6)),
                boxShadow: const [
                  BoxShadow(color: Color(0x333B82F6), blurRadius: 28),
                ],
              ),
              child: Icon(icon, color: AppColors.cyan, size: 28),
            ),
          ),
          const SizedBox(height: AppSpacing.lg),
          Text(title, textAlign: TextAlign.center, style: AppText.heading3),
          const SizedBox(height: 6),
          Text(message, textAlign: TextAlign.center, style: AppText.body),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: AppSpacing.lg),
            GradientButton(
              label: actionLabel!,
              icon: actionIcon,
              expand: false,
              onPressed: onAction,
            ),
          ],
        ],
      ),
    );
  }
}
