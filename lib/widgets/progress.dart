import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../theme/app_theme.dart';

/// Thin cyan → violet progress bar for [value] (0–1).
/// With [animate] it eases from 0 to the value; without, it follows
/// the value directly (for values already driven by a timer/animation).
class GradientProgressBar extends StatelessWidget {
  final double value;
  final double height;
  final bool animate;

  const GradientProgressBar({
    super.key,
    required this.value,
    this.height = 6,
    this.animate = true,
  });

  @override
  Widget build(BuildContext context) {
    final v = value.clamp(0.0, 1.0);

    return Container(
      width: double.infinity, // the track stays visible at zero
      height: height,
      decoration: BoxDecoration(
        color: const Color(0x14FFFFFF),
        borderRadius: BorderRadius.circular(99),
      ),
      child: animate
          ? TweenAnimationBuilder<double>(
              tween: Tween(begin: 0, end: v),
              duration: const Duration(milliseconds: 600),
              curve: Curves.easeOut,
              builder: (context, t, _) => _fill(t),
            )
          : _fill(v),
    );
  }

  Widget _fill(double factor) {
    return FractionallySizedBox(
      alignment: Alignment.centerLeft,
      widthFactor: factor,
      child: Container(
        decoration: BoxDecoration(
          gradient: AppColors.progressGradient,
          borderRadius: BorderRadius.circular(99),
          boxShadow: const [
            BoxShadow(color: Color(0x593B82F6), blurRadius: 10),
          ],
        ),
      ),
    );
  }
}

/// Circular score ring showing e.g. "82 / 100".
class ScoreRing extends StatelessWidget {
  final int score;
  final double size;

  const ScoreRing({super.key, required this.score, this.size = 112});

  @override
  Widget build(BuildContext context) {
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: score / 100),
      duration: const Duration(milliseconds: 900),
      curve: Curves.easeOutCubic,
      builder: (context, v, _) => SizedBox(
        width: size,
        height: size,
        child: CustomPaint(
          painter: _RingPainter(v),
          child: Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  '${(v * 100).round()}',
                  style: AppText.heading2.copyWith(
                    fontSize: 27,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                Text('/100', style: AppText.itemSub.copyWith(fontSize: 10)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _RingPainter extends CustomPainter {
  final double progress;

  _RingPainter(this.progress);

  @override
  void paint(Canvas canvas, Size size) {
    const stroke = 10.0;
    final rect = Offset.zero & size;
    final arcRect = rect.deflate(stroke / 2);
    const start = -math.pi / 2;

    canvas.drawCircle(
      rect.center,
      size.width / 2,
      Paint()
        ..color = const Color(0x1F3B82F6)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 16),
    );

    final track = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke
      ..color = const Color(0x12FFFFFF);
    canvas.drawArc(arcRect, 0, math.pi * 2, false, track);

    final value = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke
      ..strokeCap = StrokeCap.round
      ..color = AppColors.cyan;
    canvas.drawArc(arcRect, start, math.pi * 2 * progress, false, value);

    // Short violet tail after the cyan value, like the design.
    final tail = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke
      ..color = AppColors.violet.withValues(alpha: 0.7);
    if (progress > 0 && progress < 0.96) {
      canvas.drawArc(
        arcRect,
        start + math.pi * 2 * progress,
        math.pi * 2 * 0.04,
        false,
        tail,
      );
    }

    canvas.drawCircle(
      rect.center,
      size.width / 2 - stroke - 0.5,
      Paint()..color = const Color(0xFF1B1F27),
    );
  }

  @override
  bool shouldRepaint(_RingPainter old) => old.progress != progress;
}

/// Simple filled line chart for sample response-time data (values 0–1, 0 = top).
class MiniLineChart extends StatelessWidget {
  final List<double> points;
  final double height;

  const MiniLineChart({super.key, required this.points, this.height = 90});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: height,
      width: double.infinity,
      child: CustomPaint(painter: _LinePainter(points)),
    );
  }
}

class _LinePainter extends CustomPainter {
  final List<double> points;

  _LinePainter(this.points);

  @override
  void paint(Canvas canvas, Size size) {
    if (points.length < 2) return;
    final dx = size.width / (points.length - 1);
    final line = Path();
    for (var i = 0; i < points.length; i++) {
      final p = Offset(i * dx, points[i] * size.height);
      i == 0 ? line.moveTo(p.dx, p.dy) : line.lineTo(p.dx, p.dy);
    }
    final fill = Path.from(line)
      ..lineTo(size.width, size.height)
      ..lineTo(0, size.height)
      ..close();

    canvas.drawPath(fill, Paint()..color = const Color(0x123B82F6));
    canvas.drawPath(
      line,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..strokeJoin = StrokeJoin.round
        ..color = AppColors.cyan,
    );

    // Highlight the two lowest-latency peaks.
    final sorted = List.generate(points.length, (i) => i)
      ..sort((a, b) => points[a].compareTo(points[b]));
    for (final i in sorted.take(2)) {
      canvas.drawCircle(
        Offset(i * dx, points[i] * size.height),
        3.5,
        Paint()..color = AppColors.cyan.withValues(alpha: 0.85),
      );
    }
  }

  @override
  bool shouldRepaint(_LinePainter old) => old.points != points;
}
