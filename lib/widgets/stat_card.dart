import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'glass_card.dart';
import 'motion.dart';

class StatItem {
  final String value;
  final String label;
  final String trend;
  final Color trendColor;

  /// Bar heights from 0 to 1.
  final List<double> spark;

  const StatItem(
    this.value,
    this.label,
    this.trend,
    this.trendColor,
    this.spark,
  );
}

/// Dashboard stat tile: big number, label, trend line and a mini sparkline.
class StatCard extends StatelessWidget {
  final StatItem stat;

  const StatCard({super.key, required this.stat});

  @override
  Widget build(BuildContext context) {
    // The edge light wraps the whole tile (outside the padding).
    return CustomPaint(
      foregroundPainter: const EdgeLightPainter(AppRadius.item),
      child: Container(
        padding: const EdgeInsets.fromLTRB(12, 14, 12, 12),
        decoration: BoxDecoration(
          gradient: const LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [Color(0x12FFFFFF), Color(0x04FFFFFF)],
          ),
          borderRadius: BorderRadius.circular(AppRadius.item),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            AnimatedCount(
              stat.value,
              style: AppText.heading1.copyWith(fontSize: 27, height: 1),
            ),
            const SizedBox(height: 4),
            Text(
              stat.label,
              style: AppText.eyebrow.copyWith(
                fontSize: 9.5,
                letterSpacing: 0.6,
              ),
            ),
            const SizedBox(height: 5),
            Text(
              stat.trend,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: AppText.itemSub.copyWith(
                fontSize: 10,
                color: stat.trendColor,
              ),
            ),
            const SizedBox(height: 7),
            _Sparkline(values: stat.spark, color: stat.trendColor),
          ],
        ),
      ),
    );
  }
}

class _Sparkline extends StatelessWidget {
  final List<double> values;
  final Color color;

  const _Sparkline({required this.values, required this.color});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 20,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          for (var i = 0; i < values.length; i++) ...[
            // Bars grow from the bottom one after another.
            TweenAnimationBuilder<double>(
              tween: Tween(begin: 0, end: values[i]),
              duration: Motion.reduced
                  ? Duration.zero
                  : Duration(milliseconds: 700 + i * 120),
              curve: Curves.easeOutBack,
              builder: (context, v, _) => Container(
                width: 5,
                height: (20 * v).clamp(0.0, 22.0),
                decoration: BoxDecoration(
                  color: i == values.length - 1
                      ? color
                      : color.withValues(alpha: 0.35),
                  borderRadius: const BorderRadius.vertical(
                    top: Radius.circular(2),
                  ),
                  boxShadow: i == values.length - 1
                      ? [
                          BoxShadow(
                            color: color.withValues(alpha: 0.6),
                            blurRadius: 6,
                          ),
                        ]
                      : null,
                ),
              ),
            ),
            const SizedBox(width: 3),
          ],
        ],
      ),
    );
  }
}
