import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../theme/app_theme.dart';

/// Animated radar: concentric rings, a rotating sweep and a blinking target dot.
/// Used on the splash and live scan screens.
class RadarView extends StatefulWidget {
  final double size;
  final IconData icon;

  const RadarView({
    super.key,
    this.size = 200,
    this.icon = Icons.hexagon_outlined,
  });

  @override
  State<RadarView> createState() => _RadarViewState();
}

class _RadarViewState extends State<RadarView> with TickerProviderStateMixin {
  late final AnimationController _sweep = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 4),
    value: 0.15,
  );

  late final AnimationController _blink = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1250),
    lowerBound: 0.3,
    value: 1,
  );

  @override
  void initState() {
    super.initState();
    AppStore.motionEnabled.addListener(_syncMotion);
    _syncMotion();
  }

  /// Runs or freezes the animations to match the "Motion effects" setting.
  void _syncMotion() {
    if (AppStore.motionEnabled.value) {
      _sweep.repeat();
      _blink.repeat(reverse: true);
    } else {
      _sweep.stop();
      _blink
        ..stop()
        ..value = 1;
    }
  }

  @override
  void dispose() {
    AppStore.motionEnabled.removeListener(_syncMotion);
    _sweep.dispose();
    _blink.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.size;

    return SizedBox(
      width: s,
      height: s,
      child: Stack(
        alignment: Alignment.center,
        children: [
          // Rings + soft fill
          Container(
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              border: Border.all(color: const Color(0x4D3B82F6)),
              gradient: const RadialGradient(
                colors: [
                  Color(0x1A3B82F6),
                  Color(0x0A6366F1),
                  Colors.transparent,
                ],
                stops: [0, .65, .7],
              ),
              boxShadow: const [
                BoxShadow(color: Color(0x143B82F6), blurRadius: 40),
              ],
            ),
            child: CustomPaint(size: Size.square(s), painter: _RingsPainter()),
          ),
          // Rotating sweep
          RotationTransition(
            turns: _sweep,
            child: Container(
              decoration: const BoxDecoration(
                shape: BoxShape.circle,
                gradient: SweepGradient(
                  colors: [
                    Colors.transparent,
                    Colors.transparent,
                    Color(0x663B82F6),
                  ],
                  stops: [0, .7, 1],
                ),
              ),
            ),
          ),
          // Blinking target
          Positioned(
            top: s * 0.32,
            left: s * 0.63,
            child: FadeTransition(
              opacity: _blink,
              child: Container(
                width: 9,
                height: 9,
                decoration: const BoxDecoration(
                  shape: BoxShape.circle,
                  color: AppColors.mint,
                  boxShadow: [
                    BoxShadow(color: AppColors.mint, blurRadius: 14),
                    BoxShadow(color: Color(0x6622C55E), blurRadius: 28),
                  ],
                ),
              ),
            ),
          ),
          Icon(
            widget.icon,
            size: s * 0.15,
            color: AppColors.cyan,
            shadows: const [Shadow(color: AppColors.cyan, blurRadius: 24)],
          ),
        ],
      ),
    );
  }
}

class _RingsPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final center = size.center(Offset.zero);
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1
      ..color = const Color(0x1A3B82F6);
    final maxR = size.width / 2;
    const spacing = 32.0;
    for (var r = spacing; r < maxR; r += spacing) {
      canvas.drawCircle(center, r, paint);
    }
    // Cross-hair lines
    canvas.drawLine(
      Offset(center.dx, 0),
      Offset(center.dx, size.height),
      paint,
    );
    canvas.drawLine(Offset(0, center.dy), Offset(size.width, center.dy), paint);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
