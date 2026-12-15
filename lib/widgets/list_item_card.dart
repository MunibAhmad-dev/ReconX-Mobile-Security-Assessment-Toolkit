import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'glass_card.dart';
import 'motion.dart';

/// Tappable list row: leading widget, title + subtitle, optional trailing badge.
/// Used for recent assessments, history, scan steps and header checks.
class ListItemCard extends StatelessWidget {
  final Widget leading;
  final String title;
  final String subtitle;
  final Widget? trailing;
  final VoidCallback? onTap;
  final bool monoTitle;
  final bool dimmed;

  const ListItemCard({
    super.key,
    required this.leading,
    required this.title,
    required this.subtitle,
    this.trailing,
    this.onTap,
    this.monoTitle = false,
    this.dimmed = false,
  });

  @override
  Widget build(BuildContext context) {
    final shape = BorderRadius.circular(AppRadius.item);

    final row = AnimatedOpacity(
      duration: Motion.medium,
      opacity: dimmed ? 0.5 : 1,
      child: Container(
        decoration: BoxDecoration(
          gradient: const LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [Color(0x10FFFFFF), Color(0x05FFFFFF)],
          ),
          borderRadius: shape,
          boxShadow: const [
            BoxShadow(
              color: Color(0x33000000),
              blurRadius: 16,
              offset: Offset(0, 6),
            ),
          ],
        ),
        child: CustomPaint(
          foregroundPainter: const EdgeLightPainter(AppRadius.item),
          child: Material(
            type: MaterialType.transparency,
            child: InkWell(
              borderRadius: shape,
              onTap: onTap == null
                  ? null
                  : () {
                      tapFeedback();
                      onTap!();
                    },
              child: Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 13,
                ),
                child: Row(
                  children: [
                    leading,
                    const SizedBox(width: AppSpacing.md),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            title,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: monoTitle
                                ? AppText.mono.copyWith(
                                    color: AppColors.text,
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w600,
                                  )
                                : AppText.itemTitle,
                          ),
                          const SizedBox(height: 3),
                          Text(subtitle, style: AppText.itemSub),
                        ],
                      ),
                    ),
                    if (trailing != null) ...[
                      const SizedBox(width: AppSpacing.sm),
                      trailing!,
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );

    return onTap == null ? row : Pressable(scale: 0.98, child: row);
  }
}
