import 'package:flutter/material.dart';

import '../theme/app_theme.dart';

/// Frosted "glass" card used for almost every content block.
///
/// [hero] switches to the cyan/violet tinted variant used on the
/// home dashboard. [borderColor] lets a card be highlighted.
class GlassCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;
  final bool hero;
  final Color? borderColor;
  final double radius;
  final VoidCallback? onTap;

  const GlassCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(AppSpacing.lg),
    this.hero = false,
    this.borderColor,
    this.radius = AppRadius.card,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final shape = BorderRadius.circular(radius);

    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        gradient: hero ? AppColors.heroGradient : AppColors.glassGradient,
        borderRadius: shape,
        border: Border.all(
          color: borderColor ??
              (hero ? const Color(0x2E00E5FF) : AppColors.glassBorder),
        ),
        boxShadow: const [
          BoxShadow(color: Color(0x3D000000), blurRadius: 32, offset: Offset(0, 8)),
        ],
      ),
      child: Material(
        type: MaterialType.transparency,
        child: InkWell(
          onTap: onTap,
          borderRadius: shape,
          child: Padding(padding: padding, child: child),
        ),
      ),
    );
  }
}
