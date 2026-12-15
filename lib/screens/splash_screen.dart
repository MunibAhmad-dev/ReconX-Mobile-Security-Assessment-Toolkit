import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import '../widgets/app_background.dart';
import '../widgets/common.dart';
import '../widgets/progress.dart';
import '../widgets/radar.dart';
import 'onboarding_screen.dart';

/// 01 · Splash / Launch — shows the radar and a loading bar,
/// then replaces itself with the onboarding screen.
class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen> with SingleTickerProviderStateMixin {
  late final AnimationController _loading = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 2600),
  );

  @override
  void initState() {
    super.initState();
    _loading.forward().whenComplete(_openOnboarding);
  }

  void _openOnboarding() {
    if (!mounted) return;
    // pushReplacement: the user should not go "back" to the splash screen.
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(builder: (_) => const OnboardingScreen()),
    );
  }

  @override
  void dispose() {
    _loading.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: AppBackground(
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(AppSpacing.xl),
              child: Column(
                children: [
                  const RadarView(size: 220),
                  const SizedBox(height: AppSpacing.lg),
                  const BrandLogo(size: 42),
                  const SizedBox(height: AppSpacing.sm),
                  const MonoText('SECURITY ASSESSMENT PLATFORM', size: 11, letterSpacing: 1.8),
                  const SizedBox(height: 48),
                  SizedBox(
                    width: 220,
                    child: AnimatedBuilder(
                      animation: _loading,
                      builder: (_, _) => GradientProgressBar(
                        value: _loading.value,
                        height: 5,
                        animate: false,
                      ),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  const MonoText(
                    'INITIALIZING SECURE SESSION…',
                    size: 10,
                    letterSpacing: 1.5,
                    color: AppColors.text3,
                  ),
                  const SizedBox(height: 56),
                  Text(
                    'AUTHORIZED · CONTROLLED · PRECISE',
                    style: AppText.eyebrow.copyWith(
                      color: AppColors.cyan.withValues(alpha: 0.85),
                      letterSpacing: 2.2,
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
