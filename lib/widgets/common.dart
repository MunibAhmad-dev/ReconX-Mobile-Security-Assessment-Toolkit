import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'motion.dart';

/// "ReconX" wordmark with the cyan X.
class BrandLogo extends StatelessWidget {
  final double size;

  const BrandLogo({super.key, this.size = 23});

  @override
  Widget build(BuildContext context) {
    final style = AppText.brand.copyWith(
      fontSize: size,
      letterSpacing: -size * 0.06,
    );
    return Text.rich(
      TextSpan(
        text: 'Recon',
        style: style,
        children: [
          TextSpan(
            text: 'X',
            style: style.copyWith(color: AppColors.cyan),
          ),
        ],
      ),
    );
  }
}

/// Small uppercase label above headings, e.g. "BEFORE YOU BEGIN".
class Eyebrow extends StatelessWidget {
  final String text;
  final bool accent;
  final TextAlign? align;

  const Eyebrow(this.text, {super.key, this.accent = false, this.align});

  @override
  Widget build(BuildContext context) {
    return Text(
      text.toUpperCase(),
      textAlign: align,
      style: AppText.eyebrow.copyWith(
        color: accent ? AppColors.cyan.withValues(alpha: 0.85) : null,
      ),
    );
  }
}

/// Rounded square with a gradient fill holding an icon or short text.
class IconBox extends StatelessWidget {
  final IconData? icon;
  final String? label;
  final bool small;
  final VoidCallback? onTap;

  const IconBox({
    super.key,
    this.icon,
    this.label,
    this.small = false,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final size = small ? 36.0 : 44.0;
    final radius = BorderRadius.circular(
      small ? AppRadius.iconBoxSm : AppRadius.iconBox,
    );

    final box = Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        gradient: AppColors.iconBoxGradient,
        borderRadius: radius,
        border: Border.all(color: const Color(0x333B82F6)),
        boxShadow: const [BoxShadow(color: Color(0x143B82F6), blurRadius: 12)],
      ),
      child: Material(
        type: MaterialType.transparency,
        child: InkWell(
          borderRadius: radius,
          onTap: onTap == null
              ? null
              : () {
                  tapFeedback();
                  onTap!();
                },
          child: Center(
            child: icon != null
                ? Icon(icon, size: small ? 17 : 21, color: AppColors.cyan)
                : Text(
                    label ?? '',
                    style: AppText.itemTitle.copyWith(
                      fontSize: small ? 13 : 14,
                      fontWeight: FontWeight.w800,
                      color: label != null && label!.length > 2
                          ? AppColors.cyan
                          : AppColors.text2,
                    ),
                  ),
          ),
        ),
      ),
    );

    return onTap == null ? box : Pressable(scale: 0.9, child: box);
  }
}

/// Row with a heading on the left and an optional eyebrow / link on the right.
class SectionHeader extends StatelessWidget {
  final String title;
  final String? trailing;
  final VoidCallback? onTrailingTap;

  const SectionHeader(
    this.title, {
    super.key,
    this.trailing,
    this.onTrailingTap,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 22, bottom: 12),
      child: Row(
        children: [
          Expanded(child: Text(title, style: AppText.heading3)),
          if (trailing != null)
            onTrailingTap == null
                ? Eyebrow(trailing!)
                : GestureDetector(
                    onTap: onTrailingTap,
                    child: Text(
                      trailing!,
                      style: AppText.itemSub.copyWith(
                        color: AppColors.cyan,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
        ],
      ),
    );
  }
}

/// Monospace technical text (domains, IDs, recommendations).
class MonoText extends StatelessWidget {
  final String text;
  final Color? color;
  final double? size;
  final double? letterSpacing;
  final TextAlign? align;

  const MonoText(
    this.text, {
    super.key,
    this.color,
    this.size,
    this.letterSpacing,
    this.align,
  });

  @override
  Widget build(BuildContext context) {
    return Text(
      text,
      textAlign: align,
      style: AppText.mono.copyWith(
        color: color,
        fontSize: size,
        letterSpacing: letterSpacing,
      ),
    );
  }
}

/// Label / value row used in report tables (e.g. "Resolved IP  93.184.216.34").
class KeyValueRow extends StatelessWidget {
  final String label;
  final String value;
  final Color? valueColor;
  final bool showDivider;

  const KeyValueRow(
    this.label,
    this.value, {
    super.key,
    this.valueColor,
    this.showDivider = true,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 9),
      decoration: BoxDecoration(
        border: showDivider
            ? const Border(bottom: BorderSide(color: Color(0x0FFFFFFF)))
            : null,
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 104,
            child: Text(
              label,
              style: AppText.itemSub.copyWith(
                color: AppColors.text3,
                fontWeight: FontWeight.w500,
              ),
            ),
          ),
          Expanded(
            child: MonoText(
              value,
              size: 11.5,
              color: valueColor ?? AppColors.kvValue,
            ),
          ),
        ],
      ),
    );
  }
}

/// Builds a list of [KeyValueRow]s from a map, hiding the last divider.
List<Widget> keyValueRows(
  Map<String, String> data, {
  Map<String, Color> colors = const {},
}) {
  final entries = data.entries.toList();
  return [
    for (var i = 0; i < entries.length; i++)
      KeyValueRow(
        entries[i].key,
        entries[i].value,
        valueColor: colors[entries[i].key],
        showDivider: i != entries.length - 1,
      ),
  ];
}

/// Header shown at the top of each screen: eyebrow + title on the left,
/// any widget on the right. Shows a back button when the screen was pushed.
class ScreenHeader extends StatelessWidget {
  final String? eyebrow;
  final String? title;
  final Widget? leading;
  final Widget? trailing;
  final bool showBack;

  const ScreenHeader({
    super.key,
    this.eyebrow,
    this.title,
    this.leading,
    this.trailing,
    this.showBack = false,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 20),
      child: Row(
        children: [
          if (showBack) ...[
            IconBox(
              icon: Icons.arrow_back_rounded,
              small: true,
              onTap: () => Navigator.of(context).maybePop(),
            ),
            const SizedBox(width: AppSpacing.md),
          ],
          Expanded(
            child:
                leading ??
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (eyebrow != null) Eyebrow(eyebrow!),
                    if (title != null) ...[
                      const SizedBox(height: 4),
                      Text(
                        title!,
                        style: AppText.heading2,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ],
                  ],
                ),
          ),
          if (trailing != null) ...[
            const SizedBox(width: AppSpacing.sm),
            trailing!,
          ],
        ],
      ),
    );
  }
}

/// Outlined pill chip for tags such as technology indicators.
class InfoChip extends StatelessWidget {
  final String label;

  const InfoChip(this.label, {super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
      decoration: BoxDecoration(
        color: const Color(0x0AFFFFFF),
        borderRadius: BorderRadius.circular(99),
        border: Border.all(color: AppColors.border2),
      ),
      child: Text(
        label,
        style: AppText.badge.copyWith(
          color: AppColors.text2,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}

/// Checkbox + rich text line used for authorization consent.
class ConsentCheck extends StatelessWidget {
  final bool value;
  final ValueChanged<bool> onChanged;
  final String boldText;
  final String text;

  const ConsentCheck({
    super.key,
    required this.value,
    required this.onChanged,
    required this.boldText,
    required this.text,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(8),
      onTap: () => onChanged(!value),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 24,
            height: 24,
            child: Checkbox(
              value: value,
              onChanged: (v) => onChanged(v ?? false),
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text.rich(
              TextSpan(
                children: [
                  TextSpan(
                    text: boldText,
                    style: const TextStyle(
                      color: AppColors.text,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  TextSpan(text: ' $text'),
                ],
              ),
              style: AppText.body,
            ),
          ),
        ],
      ),
    );
  }
}

/// Shows a short message for buttons that are UI-only this week.
void showPrototypeMessage(BuildContext context, String message) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(message)));
}

/// "1 item", "3 items" — correct singular / plural for counters.
String countLabel(int n, String noun) => '$n ${n == 1 ? noun : '${noun}s'}';
