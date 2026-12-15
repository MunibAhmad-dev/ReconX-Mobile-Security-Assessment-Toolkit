import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// All colours from the ReconX Glass UI v2 design tokens.
/// Defined once here so every screen uses the same palette.
class AppColors {
  AppColors._();

  // Core palette
  static const bg = Color(0xFF060B15);
  static const surface = Color(0xFF0A1120);
  static const surface2 = Color(0xFF0F1929);
  static const border = Color(0x1A82B4FF); // rgba(130,180,255,.10)
  static const border2 = Color(0x2E82B4FF); // rgba(130,180,255,.18)
  static const glassBorder = Color(0x1F82B4FF); // rgba(130,180,255,.12)

  // Text
  static const text = Color(0xFFE8F2FF);
  static const text2 = Color(0xFF8FA8C8);
  static const text3 = Color(0xFF566A84);
  static const monoText = Color(0xFFA8EEFA);
  static const kvValue = Color(0xFFC7F4FF);

  // Brand accents
  static const cyan = Color(0xFF00E5FF);
  static const cyan2 = Color(0xFF00BCD4);
  static const violet = Color(0xFF9B6DFF);
  static const mint = Color(0xFF00E5A0);
  static const red = Color(0xFFFF3B5C);
  static const amber = Color(0xFFFFB020);
  static const yellow = Color(0xFFFFD93D);
  static const blue = Color(0xFF4FC3F7);
  static const lavender = Color(0xFFC4B5FD);

  // Gradients
  static const primaryGradient = LinearGradient(
    colors: [cyan, Color(0xFF60A5FA), violet],
  );

  static const progressGradient = LinearGradient(colors: [cyan, violet]);

  static const glassGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0x14FFFFFF), Color(0x08FFFFFF)],
  );

  static const heroGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0x1F00E5FF), Color(0x299B6DFF), Color(0x0F00E5A0)],
    stops: [0, .6, 1],
  );

  static const iconBoxGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0x2400E5FF), Color(0x1A9B6DFF)],
  );

  static const screenGradient = LinearGradient(
    begin: Alignment(-0.4, -1),
    end: Alignment(0.4, 1),
    colors: [Color(0xFF131E31), Color(0xFF0B1522), Color(0xFF111B2A)],
    stops: [0, .55, 1],
  );
}

/// Spacing values (8pt rhythm, scaled for a real phone).
class AppSpacing {
  AppSpacing._();

  static const xs = 4.0;
  static const sm = 8.0;
  static const md = 12.0;
  static const lg = 16.0;
  static const xl = 20.0;
  static const xxl = 28.0;

  /// Horizontal padding for every screen.
  static const screen = 20.0;

  /// Bottom space so content is not hidden behind the floating nav bar.
  static const navClearance = 100.0;
}

/// Corner radius values.
class AppRadius {
  AppRadius._();

  static const card = 20.0;
  static const item = 16.0;
  static const field = 14.0;
  static const button = 15.0;
  static const badge = 9.0;
  static const iconBox = 13.0;
  static const iconBoxSm = 10.0;
}

/// Text hierarchy used throughout the app.
class AppText {
  AppText._();

  static TextStyle get brand => GoogleFonts.inter(
        fontSize: 23,
        fontWeight: FontWeight.w900,
        letterSpacing: -1.4,
        color: AppColors.text,
      );

  static TextStyle get eyebrow => GoogleFonts.inter(
        fontSize: 10.5,
        fontWeight: FontWeight.w800,
        letterSpacing: 1.4,
        color: AppColors.text3,
      );

  static TextStyle get heading1 => GoogleFonts.inter(
        fontSize: 30,
        fontWeight: FontWeight.w800,
        letterSpacing: -1.4,
        height: 1.12,
        color: AppColors.text,
      );

  static TextStyle get heading2 => GoogleFonts.inter(
        fontSize: 23,
        fontWeight: FontWeight.w700,
        letterSpacing: -0.9,
        height: 1.2,
        color: AppColors.text,
      );

  static TextStyle get heading3 => GoogleFonts.inter(
        fontSize: 15.5,
        fontWeight: FontWeight.w700,
        letterSpacing: -0.4,
        color: AppColors.text,
      );

  static TextStyle get body => GoogleFonts.inter(
        fontSize: 12.5,
        height: 1.6,
        color: AppColors.text2,
      );

  static TextStyle get itemTitle => GoogleFonts.inter(
        fontSize: 14,
        fontWeight: FontWeight.w700,
        color: AppColors.text,
      );

  static TextStyle get itemSub => GoogleFonts.inter(
        fontSize: 11.5,
        color: AppColors.text2,
      );

  static TextStyle get button => GoogleFonts.inter(
        fontSize: 13.5,
        fontWeight: FontWeight.w800,
        letterSpacing: 0.5,
      );

  static TextStyle get badge => GoogleFonts.inter(
        fontSize: 10,
        fontWeight: FontWeight.w800,
        letterSpacing: 0.6,
      );

  static TextStyle get mono => GoogleFonts.jetBrainsMono(
        fontSize: 11.5,
        height: 1.5,
        color: AppColors.monoText,
      );
}

/// The app-wide Material theme.
ThemeData buildAppTheme() {
  final base = ThemeData(
    brightness: Brightness.dark,
    useMaterial3: true,
    fontFamily: GoogleFonts.inter().fontFamily,
    colorScheme: const ColorScheme.dark(
      primary: AppColors.cyan,
      secondary: AppColors.violet,
      surface: AppColors.surface,
      error: AppColors.red,
      onPrimary: Color(0xFF07121E),
      onSurface: AppColors.text,
    ),
    scaffoldBackgroundColor: AppColors.bg,
  );

  return base.copyWith(
    splashFactory: InkSparkle.splashFactory,
    checkboxTheme: CheckboxThemeData(
      side: const BorderSide(color: AppColors.text3, width: 1.5),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(4)),
      fillColor: WidgetStateProperty.resolveWith(
        (states) => states.contains(WidgetState.selected)
            ? AppColors.cyan
            : Colors.transparent,
      ),
      checkColor: const WidgetStatePropertyAll(Color(0xFF07121E)),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: AppColors.surface2,
      contentTextStyle: GoogleFonts.inter(color: AppColors.text, fontSize: 13),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.item),
        side: const BorderSide(color: AppColors.border2),
      ),
    ),
  );
}
