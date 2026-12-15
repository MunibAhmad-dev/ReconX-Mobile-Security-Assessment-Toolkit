import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../theme/app_theme.dart';

/// Graphite background with two very soft, slowly drifting blue lights. Used behind every screen.
/// The drift pauses when "Motion effects" is turned off in Settings.
class AppBackground extends StatefulWidget {
  final Widget child;

  const AppBackground({super.key, required this.child});

  @override
  State<AppBackground> createState() => _AppBackgroundState();
}

class _AppBackgroundState extends State<AppBackground>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 24),
  );

  @override
  void initState() {
    super.initState();
    AppStore.motionEnabled.addListener(_sync);
    _sync();
  }

  void _sync() => AppStore.motionEnabled.value ? _c.repeat() : _c.stop();

  @override
  void dispose() {
    AppStore.motionEnabled.removeListener(_sync);
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: const BoxDecoration(gradient: AppColors.screenGradient),
      child: Stack(
        children: [
          Positioned.fill(
            child: RepaintBoundary(
              child: CustomPaint(painter: _AuroraPainter(_c)),
            ),
          ),
          Positioned.fill(child: widget.child),
        ],
      ),
    );
  }
}

class _AuroraPainter extends CustomPainter {
  final Animation<double> anim;

  _AuroraPainter(this.anim) : super(repaint: anim);

  void _blob(Canvas canvas, Offset c, double r, Color color) {
    canvas.drawCircle(
      c,
      r,
      Paint()
        ..shader = RadialGradient(colors: [color, color.withValues(alpha: 0)])
            .createShader(Rect.fromCircle(center: c, radius: r)),
    );
  }

  @override
  void paint(Canvas canvas, Size size) {
    final t = anim.value * 2 * math.pi;
    final w = size.width, h = size.height;

    _blob(
      canvas,
      Offset(w * (0.85 + 0.12 * math.sin(t)), h * (0.06 + 0.05 * math.cos(t))),
      w * 0.95,
      const Color(0x1A3B82F6),
    );
    _blob(
      canvas,
      Offset(
        w * (0.05 + 0.15 * math.cos(t * 1 + 1)),
        h * (0.88 + 0.05 * math.sin(t)),
      ),
      w * 1.05,
      const Color(0x0F6366F1),
    );
    _blob(
      canvas,
      Offset(
        w * (0.2 + 0.2 * math.sin(t + 2)),
        h * (0.42 + 0.08 * math.cos(t + 1)),
      ),
      w * 0.6,
      const Color(0x0A3B82F6),
    );
  }

  @override
  bool shouldRepaint(covariant _AuroraPainter old) => false;
}
