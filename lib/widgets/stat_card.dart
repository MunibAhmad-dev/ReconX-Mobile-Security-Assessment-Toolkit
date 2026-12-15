import 'package:flutter/material.dart';

import '../data/sample_data.dart';
import '../theme/app_theme.dart';

/// Dashboard stat tile: big number, label, trend line and a mini sparkline.
class StatCard extends StatelessWidget {
  final StatItem stat;

  const StatCard({super.key, required this.stat});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 14, 12, 12),
      decoration: BoxDecoration(
        color: const Color(0x0AFFFFFF),
        borderRadius: BorderRadius.circular(AppRadius.item),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            stat.value,
            style: AppText.heading1.copyWith(fontSize: 27, height: 1),
          ),
          const SizedBox(height: 4),
          Text(stat.label, style: AppText.eyebrow.copyWith(fontSize: 9.5, letterSpacing: 0.6)),
          const SizedBox(height: 5),
          Text(
            stat.trend,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: AppText.itemSub.copyWith(fontSize: 10, color: stat.trendColor),
          ),
          const SizedBox(height: 7),
          _Sparkline(values: stat.spark),
        ],
      ),
    );
  }
}

class _Sparkline extends StatelessWidget {
  final List<double> values;

  const _Sparkline({required this.values});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 20,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          for (var i = 0; i < values.length; i++) ...[
            Container(
              width: 5,
              height: 20 * values[i],
              decoration: BoxDecoration(
                color: i == values.length - 1 ? AppColors.cyan : const Color(0x5900E5FF),
                borderRadius: const BorderRadius.vertical(top: Radius.circular(2)),
                boxShadow: i == values.length - 1
                    ? const [BoxShadow(color: Color(0x8000E5FF), blurRadius: 6)]
                    : null,
              ),
            ),
            const SizedBox(width: 3),
          ],
        ],
      ),
    );
  }
}
