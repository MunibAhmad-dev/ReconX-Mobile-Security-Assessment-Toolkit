import 'package:flutter/material.dart';

import '../theme/app_theme.dart';

/// Dark gradient background with the soft cyan / violet glows
/// used behind every ReconX screen.
class AppBackground extends StatelessWidget {
  final Widget child;

  const AppBackground({super.key, required this.child});

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(gradient: AppColors.screenGradient),
      child: Stack(
        children: [
          const Positioned(
            top: -120,
            right: -100,
            child: _Glow(color: Color(0x1A00E5FF), size: 320),
          ),
          const Positioned(
            bottom: -160,
            left: -120,
            child: _Glow(color: Color(0x149B6DFF), size: 360),
          ),
          Positioned.fill(child: child),
        ],
      ),
    );
  }
}

class _Glow extends StatelessWidget {
  final Color color;
  final double size;

  const _Glow({required this.color, required this.size});

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          gradient: RadialGradient(colors: [color, color.withValues(alpha: 0)]),
        ),
      ),
    );
  }
}
