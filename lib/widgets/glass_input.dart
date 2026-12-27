import 'package:flutter/material.dart';

import '../theme/app_theme.dart';

/// Shared decoration for every text field and dropdown, so all form inputs
/// look the same: dark fill, cyan icon, rounded border, red error state.
InputDecoration glassInputDecoration({
  required String hint,
  IconData? icon,
  Widget? suffix,
  String? label,
}) {
  OutlineInputBorder border(Color color, [double width = 1]) =>
      OutlineInputBorder(
        borderRadius: BorderRadius.circular(AppRadius.field),
        borderSide: BorderSide(color: color, width: width),
      );

  return InputDecoration(
    hintText: hint,
    labelText: label,
    labelStyle: AppText.itemSub.copyWith(color: AppColors.text2),
    floatingLabelStyle: AppText.itemSub.copyWith(color: AppColors.cyan),
    hintStyle: AppText.mono.copyWith(color: AppColors.text3, fontSize: 13),
    prefixIcon: icon == null
        ? null
        : Icon(icon, color: AppColors.cyan, size: 19),
    suffixIcon: suffix,
    filled: true,
    fillColor: const Color(0x59000000),
    contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 16),
    errorStyle: AppText.itemSub.copyWith(
      color: const Color(0xFFF87171),
      fontSize: 11.5,
    ),
    errorMaxLines: 2,
    enabledBorder: border(const Color(0x333B82F6)),
    focusedBorder: border(const Color(0x803B82F6), 1.4),
    errorBorder: border(const Color(0x99EF4444)),
    focusedErrorBorder: border(AppColors.red, 1.4),
  );
}

/// Dark text field with a cyan icon and monospace input text.
/// Works inside a [Form]: pass a [validator] and the error shows under it.
class GlassInput extends StatelessWidget {
  final String hint;
  final IconData icon;
  final String? label;
  final TextEditingController? controller;
  final ValueChanged<String>? onChanged;
  final FormFieldValidator<String>? validator;
  final TextInputType keyboardType;
  final TextInputAction? textInputAction;
  final bool obscureText;
  final Widget? suffix;
  final bool mono;
  final Iterable<String>? autofillHints;

  /// More than one line makes a text area that grows up to twice this height.
  final int lines;

  const GlassInput({
    super.key,
    required this.hint,
    required this.icon,
    this.label,
    this.controller,
    this.onChanged,
    this.validator,
    this.keyboardType = TextInputType.text,
    this.textInputAction,
    this.obscureText = false,
    this.suffix,
    this.mono = true,
    this.autofillHints,
    this.lines = 1,
  });

  @override
  Widget build(BuildContext context) {
    final style = mono
        ? AppText.mono.copyWith(color: AppColors.text, fontSize: 13)
        : AppText.itemTitle.copyWith(fontWeight: FontWeight.w500, fontSize: 14);

    return TextFormField(
      controller: controller,
      onChanged: onChanged,
      validator: validator,
      keyboardType: keyboardType,
      textInputAction: textInputAction,
      obscureText: obscureText,
      autofillHints: autofillHints,
      minLines: lines,
      maxLines: lines == 1 ? 1 : lines * 2,
      cursorColor: AppColors.cyan,
      style: style,
      decoration: glassInputDecoration(
        hint: hint,
        icon: lines == 1 ? icon : null, // long text needs the full width
        suffix: suffix,
        label: label,
      ),
    );
  }
}
