import 'package:flutter/material.dart';

import '../theme/app_theme.dart';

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

    return Opacity(
      opacity: dimmed ? 0.5 : 1,
      child: Container(
        decoration: BoxDecoration(
          color: const Color(0x0AFFFFFF),
          borderRadius: shape,
          border: Border.all(color: AppColors.border),
        ),
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            borderRadius: shape,
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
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
    );
  }
}
