import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'motion.dart';

/// Frosted "glass" card used for almost every content block.
///
/// The border is a gradient: brighter at the top-left, like light catching
/// the edge of glass. [hero] switches to the cyan/violet tinted variant.
/// [borderColor] highlights the card (e.g. selected / error state).
/// When [onTap] is set the card scales in slightly while pressed.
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

    final card = AnimatedContainer(
      duration: Motion.medium,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        gradient: hero ? AppColors.heroGradient : AppColors.glassGradient,
        borderRadius: shape,
        boxShadow: [
          const BoxShadow(
            color: Color(0x4D000000),
            blurRadius: 30,
            offset: Offset(0, 14),
          ),
          if (borderColor != null)
            BoxShadow(
              color: borderColor!.withValues(alpha: 0.18),
              blurRadius: 18,
            ),
        ],
      ),
      foregroundDecoration: borderColor != null
          ? BoxDecoration(
              borderRadius: shape,
              border: Border.all(color: borderColor!, width: 1.2),
            )
          : null,
      child: CustomPaint(
        foregroundPainter: borderColor == null
            ? EdgeLightPainter(radius, hero: hero)
            : null,
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            onTap: onTap == null
                ? null
                : () {
                    tapFeedback();
                    onTap!();
                  },
            borderRadius: shape,
            child: Padding(padding: padding, child: child),
          ),
        ),
      ),
    );

    return onTap == null ? card : Pressable(scale: 0.985, child: card);
  }
}

/// Paints a 1px gradient border: bright at the top-left, fading out
/// towards the bottom-right. Shared by cards and list rows.
class EdgeLightPainter extends CustomPainter {
  final double radius;
  final bool hero;

  const EdgeLightPainter(this.radius, {this.hero = false});

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final rrect = RRect.fromRectAndRadius(
      rect.deflate(0.5),
      Radius.circular(radius),
    );
    canvas.drawRRect(
      rrect,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1
        ..shader = LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: hero
              ? const [Color(0x663B82F6), Color(0x226366F1), Color(0x1494A3B8)]
              : const [Color(0x3DE2E8F0), Color(0x1494A3B8), Color(0x0A94A3B8)],
          stops: const [0, 0.45, 1],
        ).createShader(rect),
    );
  }

  @override
  bool shouldRepaint(covariant EdgeLightPainter old) =>
      old.radius != radius || old.hero != hero;
}
