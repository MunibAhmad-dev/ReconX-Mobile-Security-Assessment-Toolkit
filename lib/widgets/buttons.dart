import 'package:flutter/material.dart';

import '../theme/app_theme.dart';

/// Main call-to-action: cyan → blue → violet gradient, uppercase label.
/// Pass `onPressed: null` to show the disabled state, and `loading: true`
/// to show a spinner while an action is running (taps are ignored).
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

    return AnimatedOpacity(
      duration: const Duration(milliseconds: 200),
      opacity: enabled ? 1 : 0.35,
      child: Container(
        width: expand ? double.infinity : null,
        height: 52,
        decoration: BoxDecoration(
          gradient: AppColors.primaryGradient,
          borderRadius: shape,
          boxShadow: enabled
              ? const [
                  BoxShadow(color: Color(0x3300E5FF), blurRadius: 20, offset: Offset(0, 4)),
                ]
              : null,
        ),
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            borderRadius: shape,
            onTap: loading ? null : onPressed,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: Row(
                mainAxisSize: expand ? MainAxisSize.max : MainAxisSize.min,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  if (loading) ...[
                    const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(
                        strokeWidth: 2.2,
                        color: Color(0xFF07121E),
                      ),
                    ),
                    const SizedBox(width: 10),
                  ] else if (icon != null) ...[
                    Icon(icon, size: 18, color: const Color(0xFF07121E)),
                    const SizedBox(width: 8),
                  ],
                  Flexible(
                    child: Text(
                      label.toUpperCase(),
                      overflow: TextOverflow.ellipsis,
                      style: AppText.button.copyWith(color: const Color(0xFF07121E)),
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
    final fg = danger ? const Color(0xFFFF8FA0) : AppColors.text;
    final shape = BorderRadius.circular(AppRadius.field);

    return Container(
      width: expand ? double.infinity : null,
      height: 50,
      decoration: BoxDecoration(
        color: danger ? const Color(0x0FFF3B5C) : const Color(0x0AFFFFFF),
        borderRadius: shape,
        border: Border.all(color: danger ? const Color(0x59FF3B5C) : AppColors.border2),
      ),
      child: Material(
        type: MaterialType.transparency,
        child: InkWell(
          borderRadius: shape,
          onTap: onPressed,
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
                Text(
                  label,
                  style: AppText.button.copyWith(
                    color: fg,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
