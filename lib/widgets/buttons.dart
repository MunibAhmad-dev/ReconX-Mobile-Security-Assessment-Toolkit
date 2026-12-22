import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'motion.dart';

const _onGradient = Color(0xFFFFFFFF);

/// Main call-to-action: cyan → blue → violet gradient, uppercase label.
///
/// * A band of light sweeps across it every few seconds.
/// * It presses in slightly and gives a haptic tick when tapped.
/// * `onPressed: null` shows the disabled state.
/// * `loading: true` swaps the icon for a spinner and ignores taps.
class GradientButton extends StatelessWidget {
  final String label;
  final IconData? icon;
  final VoidCallback? onPressed;
  final bool expand;
  final bool loading;

  const GradientButton({
    super.key,
    required this.label,
    this.icon,
    this.onPressed,
    this.expand = true,
    this.loading = false,
  });

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null || loading;
    final shape = BorderRadius.circular(AppRadius.button);

    return Pressable(
      enabled: enabled && !loading,
      child: AnimatedOpacity(
        duration: Motion.medium,
        opacity: enabled ? 1 : 0.4,
        child: AnimatedContainer(
          duration: Motion.medium,
          width: expand ? double.infinity : null,
          height: 54,
          decoration: BoxDecoration(
            gradient: AppColors.primaryGradient,
            borderRadius: shape,
            boxShadow: enabled
                ? const [
                    BoxShadow(
                      color: Color(0x383B82F6),
                      blurRadius: 20,
                      offset: Offset(0, 8),
                    ),
                  ]
                : const [],
          ),
          child: Shimmer(
            enabled: enabled && !loading,
            borderRadius: shape,
            child: Material(
              type: MaterialType.transparency,
              child: InkWell(
                borderRadius: shape,
                splashColor: const Color(0x33FFFFFF),
                onTap: loading || onPressed == null
                    ? null
                    : () {
                        tapFeedback();
                        onPressed!();
                      },
                child: Container(
                  height: 54,
                  padding: const EdgeInsets.symmetric(horizontal: 22),
                  // Soft glossy highlight on the upper half.
                  decoration: BoxDecoration(
                    borderRadius: shape,
                    gradient: const LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      colors: [Color(0x1FFFFFFF), Color(0x00FFFFFF)],
                      stops: [0, 0.55],
                    ),
                  ),
                  child: Row(
                    mainAxisSize: expand ? MainAxisSize.max : MainAxisSize.min,
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      AnimatedSwitcher(
                        duration: Motion.medium,
                        transitionBuilder: (c, a) => ScaleTransition(
                          scale: a,
                          child: FadeTransition(opacity: a, child: c),
                        ),
                        child: loading
                            ? const Padding(
                                key: ValueKey('spin'),
                                padding: EdgeInsets.only(right: 10),
                                child: SizedBox(
                                  width: 18,
                                  height: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2.2,
                                    color: _onGradient,
                                  ),
                                ),
                              )
                            : icon != null
                            ? Padding(
                                key: ValueKey(icon),
                                padding: const EdgeInsets.only(right: 8),
                                child: Icon(icon, size: 19, color: _onGradient),
                              )
                            : const SizedBox.shrink(key: ValueKey('none')),
                      ),
                      Flexible(
                        child: Text(
                          label.toUpperCase(),
                          overflow: TextOverflow.ellipsis,
                          style: AppText.button.copyWith(
                            color: _onGradient,
                            letterSpacing: 0.6,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Secondary outlined button. [danger] turns it red (e.g. "Stop assessment").
class GhostButton extends StatelessWidget {
  final String label;
  final IconData? icon;
  final VoidCallback? onPressed;
  final bool danger;
  final bool expand;

  const GhostButton({
    super.key,
    required this.label,
    this.icon,
    this.onPressed,
    this.danger = false,
    this.expand = true,
  });

  @override
  Widget build(BuildContext context) {
    final fg = danger ? const Color(0xFFF87171) : AppColors.text;
    final shape = BorderRadius.circular(AppRadius.button);

    return Pressable(
      enabled: onPressed != null,
      child: Container(
        width: expand ? double.infinity : null,
        height: 52,
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: danger
                ? const [Color(0x1AEF4444), Color(0x0AEF4444)]
                : const [Color(0x12FFFFFF), Color(0x06FFFFFF)],
          ),
          borderRadius: shape,
          border: Border.all(
            color: danger ? const Color(0x59EF4444) : AppColors.border2,
          ),
        ),
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            borderRadius: shape,
            onTap: onPressed == null
                ? null
                : () {
                    tapFeedback();
                    onPressed!();
                  },
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 18),
              child: Row(
                mainAxisSize: expand ? MainAxisSize.max : MainAxisSize.min,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  if (icon != null) ...[
                    Icon(icon, size: 18, color: fg),
                    const SizedBox(width: 8),
                  ],
                  Flexible(
                    child: Text(
                      label,
                      textAlign: TextAlign.center,
                      style: AppText.button.copyWith(
                        color: fg,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 0,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
