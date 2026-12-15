import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../widgets/motion.dart';

/// ReconX design tokens — graphite surfaces with a single blue accent.
/// (Token names such as `cyan` are kept so screens did not need renaming:
/// `cyan` is the primary accent, `violet` the secondary indigo.)
/// Defined once here so every screen uses the same palette.
class AppColors {
  AppColors._();

  // Core palette
  static const bg = Color(0xFF0B0D12);
  static const surface = Color(0xFF111318);
  static const surface2 = Color(0xFF171A21);
  static const border = Color(0x1A94A3B8); // rgba(130,180,255,.10)
  static const border2 = Color(0x2E94A3B8); // rgba(130,180,255,.18)
  static const glassBorder = Color(0x1F94A3B8); // rgba(130,180,255,.12)

  // Text
  static const text = Color(0xFFF5F7FA);
  static const text2 = Color(0xFF9AA3B2);
  static const text3 = Color(0xFF5F6878);
  static const monoText = Color(0xFFB9C8DE);
  static const kvValue = Color(0xFFE2E8F0);

  // Brand accents
  static const cyan = Color(0xFF3B82F6);
  static const cyan2 = Color(0xFF2563EB);
  static const violet = Color(0xFF6366F1);
  static const mint = Color(0xFF22C55E);
  static const red = Color(0xFFEF4444);
  static const amber = Color(0xFFF59E0B);
  static const yellow = Color(0xFFEAB308);
  static const blue = Color(0xFF7DD3FC);
  static const lavender = Color(0xFFA5B4FC);

  // Gradients
  static const primaryGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0xFF4F8EF7), Color(0xFF2563EB)],
  );

  static const progressGradient = LinearGradient(
    colors: [Color(0xFF60A5FA), cyan],
  );

  static const glassGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0x14FFFFFF), Color(0x08FFFFFF)],
  );

  static const heroGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0x1A3B82F6), Color(0x0D6366F1), Color(0x05FFFFFF)],
    stops: [0, .6, 1],
  );

  static const iconBoxGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0x243B82F6), Color(0x1A6366F1)],
  );

  static const screenGradient = LinearGradient(
    begin: Alignment(-0.4, -1),
    end: Alignment(0.4, 1),
    colors: [Color(0xFF111318), Color(0xFF0B0D12), Color(0xFF0E1016)],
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

  static TextStyle get body =>
      GoogleFonts.inter(fontSize: 12.5, height: 1.6, color: AppColors.text2);

  static TextStyle get itemTitle => GoogleFonts.inter(
    fontSize: 14,
    fontWeight: FontWeight.w700,
    color: AppColors.text,
  );

  static TextStyle get itemSub =>
      GoogleFonts.inter(fontSize: 11.5, color: AppColors.text2);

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
      onPrimary: Color(0xFFFFFFFF),
      onSurface: AppColors.text,
    ),
    scaffoldBackgroundColor: AppColors.bg,
  );

  return base.copyWith(
    splashFactory: InkSparkle.splashFactory,
    // Every pushed screen uses the same premium rise-and-fade transition.
    pageTransitionsTheme: const PageTransitionsTheme(
      builders: {
        TargetPlatform.android: PremiumPageTransitionsBuilder(),
        TargetPlatform.iOS: PremiumPageTransitionsBuilder(),
        TargetPlatform.windows: PremiumPageTransitionsBuilder(),
        TargetPlatform.macOS: PremiumPageTransitionsBuilder(),
        TargetPlatform.linux: PremiumPageTransitionsBuilder(),
        TargetPlatform.fuchsia: PremiumPageTransitionsBuilder(),
      },
    ),
    highlightColor: Colors.transparent,
    splashColor: const Color(0x143B82F6),
    checkboxTheme: CheckboxThemeData(
      side: const BorderSide(color: AppColors.text3, width: 1.5),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(4)),
      fillColor: WidgetStateProperty.resolveWith(
        (states) => states.contains(WidgetState.selected)
            ? AppColors.cyan
            : Colors.transparent,
      ),
      checkColor: const WidgetStatePropertyAll(Color(0xFFFFFFFF)),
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
