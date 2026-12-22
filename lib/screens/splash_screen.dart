import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../theme/app_theme.dart';
import '../widgets/app_background.dart';
import '../widgets/common.dart';
import '../widgets/motion.dart';
import '../widgets/progress.dart';
import '../widgets/radar.dart';
import 'main_shell.dart';
import 'onboarding_screen.dart';
import 'sign_in_screen.dart';

/// 01 · Splash / Launch — a short choreographed intro:
/// the radar powers up, the wordmark rises with a light sweep, the tagline
/// fades in and the loading bar fills. Then it cross-fades to onboarding.
class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 3000),
  );

  Animation<double> _step(
    double from,
    double to, [
    Curve curve = Motion.emphasized,
  ]) => CurvedAnimation(
    parent: _c,
    curve: Interval(from, to, curve: curve),
  );

  late final _radar = _step(0.0, 0.35, Curves.easeOutBack);
  late final _logo = _step(0.18, 0.48);
  late final _sweep = _step(0.4, 0.7, Curves.easeInOut);
  late final _tagline = _step(0.38, 0.6);
  late final _bar = _step(0.45, 1.0, Curves.easeInOutCubic);
  late final _footer = _step(0.6, 0.8);

  static const _status = [
    'INITIALIZING SECURE SESSION…',
    'LOADING ASSESSMENT MODULES…',
    'READY',
  ];

  @override
  void initState() {
    super.initState();
    // Continue the saved session while the intro plays.
    final start = AppStore.start();
    _c.forward().whenComplete(() async => _open(await start));
  }

  void _open(StartScreen next) {
    if (!mounted) return;
    // pushReplacement: the user should not go "back" to the splash screen.
    Navigator.of(context).pushReplacement(
      FadeRoute(switch (next) {
        StartScreen.onboarding => const OnboardingScreen(),
        StartScreen.signIn => const SignInScreen(),
        StartScreen.home => const MainShell(),
      }),
    );
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  Widget _fadeUp(Animation<double> a, Widget child, {double dy = 16}) =>
      AnimatedBuilder(
        animation: a,
        child: child,
        builder: (_, c) => Opacity(
          opacity: a.value.clamp(0.0, 1.0),
          child: Transform.translate(
            offset: Offset(0, dy * (1 - a.value)),
            child: c,
          ),
        ),
      );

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
                  AnimatedBuilder(
                    animation: _radar,
                    child: const RadarView(size: 230),
                    builder: (_, child) => Opacity(
                      opacity: _radar.value.clamp(0.0, 1.0),
                      child: Transform.scale(
                        scale: 0.6 + 0.4 * _radar.value,
                        child: child,
                      ),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xl),
                  _fadeUp(
                    _logo,
                    AnimatedBuilder(
                      animation: _sweep,
                      child: const BrandLogo(size: 46),
                      // A band of light passes across the wordmark once.
                      builder: (_, child) => ShaderMask(
                        blendMode: BlendMode.srcATop,
                        shaderCallback: (r) => LinearGradient(
                          begin: Alignment(-1 + 3 * _sweep.value - 1, -0.3),
                          end: Alignment(-1 + 3 * _sweep.value, 0.3),
                          colors: const [
                            Color(0x00FFFFFF),
                            Color(0xCCFFFFFF),
                            Color(0x00FFFFFF),
                          ],
                        ).createShader(r),
                        child: child,
                      ),
                    ),
                    dy: 24,
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  _fadeUp(
                    _tagline,
                    const MonoText(
                      'SECURITY ASSESSMENT PLATFORM',
                      size: 11,
                      letterSpacing: 2.2,
                    ),
                  ),
                  const SizedBox(height: 52),
                  SizedBox(
                    width: 220,
                    child: AnimatedBuilder(
                      animation: _bar,
                      builder: (_, _) => Column(
                        children: [
                          Opacity(
                            opacity: (_bar.value * 4).clamp(0.0, 1.0),
                            child: GradientProgressBar(
                              value: _bar.value,
                              height: 4,
                              animate: false,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.md),
                          AnimatedSwitcher(
                            duration: Motion.medium,
                            child: MonoText(
                              _status[(_bar.value * 2.2).floor().clamp(0, 2)],
                              key: ValueKey(
                                (_bar.value * 2.2).floor().clamp(0, 2),
                              ),
                              size: 10,
                              letterSpacing: 1.5,
                              color: AppColors.text3,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 56),
                  _fadeUp(
                    _footer,
                    Text(
                      'AUTHORIZED · CONTROLLED · PRECISE',
                      style: AppText.eyebrow.copyWith(
                        color: AppColors.cyan.withValues(alpha: 0.85),
                        letterSpacing: 2.6,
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
