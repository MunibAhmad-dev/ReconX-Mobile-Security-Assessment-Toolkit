import 'package:flutter/material.dart';

import '../data/sample_data.dart';
import '../theme/app_theme.dart';

/// Colour for each severity level — used by badges and the severity grid.
Color severityColor(Severity s) {
  switch (s) {
    case Severity.critical:
      return AppColors.red;
    case Severity.high:
      return AppColors.amber;
    case Severity.medium:
      return AppColors.yellow;
    case Severity.low:
      return AppColors.blue;
    case Severity.pass:
    case Severity.live:
      return AppColors.mint;
    case Severity.info:
      return AppColors.lavender;
    case Severity.neutral:
      return AppColors.text3;
  }
}

/// Small outlined pill such as "PASSED", "1 HIGH" or "● LIVE".
class SeverityBadge extends StatefulWidget {
  final String label;
  final Severity severity;

  const SeverityBadge(this.label, {super.key, required this.severity});

  @override
  State<SeverityBadge> createState() => _SeverityBadgeState();
}

class _SeverityBadgeState extends State<SeverityBadge>
    with SingleTickerProviderStateMixin {
  AnimationController? _pulse;

  @override
  void initState() {
    super.initState();
    // Only the LIVE badge pulses.
    if (widget.severity == Severity.live) {
      _pulse = AnimationController(
        vsync: this,
        duration: const Duration(seconds: 1),
        lowerBound: 0.6,
      )..repeat(reverse: true);
    }
  }

  @override
  void dispose() {
    _pulse?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final color = severityColor(widget.severity);

    final badge = Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(AppRadius.badge),
        border: Border.all(color: color),
      ),
      child: Text(
        widget.label.toUpperCase(),
        maxLines: 1,
        style: AppText.badge.copyWith(color: color),
      ),
    );

    if (_pulse == null) return badge;
    return FadeTransition(opacity: _pulse!, child: badge);
  }
}
