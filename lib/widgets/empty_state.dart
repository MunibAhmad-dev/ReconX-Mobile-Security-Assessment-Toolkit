import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'buttons.dart';
import 'glass_card.dart';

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
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xl, vertical: AppSpacing.xxl),
      child: Column(
        children: [
          Container(
            width: 56,
            height: 56,
            decoration: BoxDecoration(
              gradient: AppColors.iconBoxGradient,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: const Color(0x3300E5FF)),
            ),
            child: Icon(icon, color: AppColors.cyan, size: 26),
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
