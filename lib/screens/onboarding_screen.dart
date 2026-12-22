import 'package:flutter/material.dart';

import '../data/app_content.dart';
import '../data/app_store.dart';
import '../data/models.dart';
import '../theme/app_theme.dart';
import '../widgets/app_background.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/glass_card.dart';
import '../widgets/motion.dart';
import '../widgets/radar.dart';
import '../widgets/severity_badge.dart';
import 'legal_screen.dart';
import 'sign_in_screen.dart';

/// 02 · Onboarding — three swipeable pages:
///   1. What ReconX is, 2. What it does, 3. Authorization consent.
/// The user must confirm permission on the last page before continuing.
class OnboardingScreen extends StatefulWidget {
  const OnboardingScreen({super.key});

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final _pages = PageController();
  int _page = 0;
  bool _consent = false;

  static const _last = 2;

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  void _goTo(int page) => _pages.animateToPage(
    page,
    duration: Motion.slow,
    curve: Motion.emphasized,
  );

  void _continue() {
    AppStore.savePreference('onboarded', true);
    Navigator.of(
      context,
    ).pushReplacement(MaterialPageRoute(builder: (_) => const SignInScreen()));
  }

  @override
  Widget build(BuildContext context) {
    final onLast = _page == _last;

    return Scaffold(
      body: AppBackground(
        child: SafeArea(
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.screen,
                  AppSpacing.md,
                  8,
                  0,
                ),
                child: Row(
                  children: [
                    const BrandLogo(),
                    const Spacer(),
                    AnimatedOpacity(
                      duration: Motion.medium,
                      opacity: onLast ? 0 : 1,
                      child: TextButton(
                        onPressed: onLast ? null : () => _goTo(_last),
                        style: TextButton.styleFrom(
                          foregroundColor: AppColors.text2,
                        ),
                        child: const Text('Skip'),
                      ),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: PageView(
                  controller: _pages,
                  physics: const BouncingScrollPhysics(),
                  onPageChanged: (i) => setState(() => _page = i),
                  children: [
                    const _IntroPage(),
                    const _FeaturesPage(),
                    _ConsentPage(
                      consent: _consent,
                      onConsent: (v) => setState(() => _consent = v),
                    ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.screen,
                  8,
                  AppSpacing.screen,
                  AppSpacing.xl,
                ),
                child: Row(
                  children: [
                    _PageDots(count: 3, active: _page),
                    const Spacer(),
                    AnimatedSwitcher(
                      duration: Motion.medium,
                      transitionBuilder: (c, a) => FadeTransition(
                        opacity: a,
                        child: ScaleTransition(
                          scale: Tween(begin: 0.9, end: 1.0).animate(a),
                          child: c,
                        ),
                      ),
                      child: onLast
                          ? GradientButton(
                              key: const ValueKey('agree'),
                              label: 'I Understand',
                              icon: Icons.verified_user_rounded,
                              expand: false,
                              onPressed: _consent ? _continue : null,
                            )
                          : GradientButton(
                              key: const ValueKey('next'),
                              label: 'Next',
                              icon: Icons.arrow_forward_rounded,
                              expand: false,
                              onPressed: () => _goTo(_page + 1),
                            ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Shared page layout: scrollable, with staggered entrance.
class _OnboardingPage extends StatelessWidget {
  final List<Widget> children;

  const _OnboardingPage({required this.children});

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.screen,
        AppSpacing.lg,
        AppSpacing.screen,
        AppSpacing.lg,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (var i = 0; i < children.length; i++)
            Reveal(delay: Motion.stagger * i * 1.6, child: children[i]),
        ],
      ),
    );
  }
}

class _IntroPage extends StatelessWidget {
  const _IntroPage();

  @override
  Widget build(BuildContext context) {
    return _OnboardingPage(
      children: [
        const Center(child: RadarView(size: 240, icon: Icons.shield_outlined)),
        const SizedBox(height: AppSpacing.xxl),
        const Eyebrow('Welcome to ReconX', accent: true),
        const SizedBox(height: 10),
        Text(
          'See your attack\nsurface clearly.',
          style: AppText.heading1.copyWith(fontSize: 34),
        ),
        const SizedBox(height: AppSpacing.md),
        Text(
          'A guided security assessment for websites you own. ReconX maps public '
          'assets, checks configuration and explains every finding in plain language.',
          style: AppText.body.copyWith(fontSize: 14),
        ),
      ],
    );
  }
}

class _FeaturesPage extends StatelessWidget {
  const _FeaturesPage();

  @override
  Widget build(BuildContext context) {
    const features = AppContent.onboardingFeatures;
    const accents = [AppColors.cyan, AppColors.violet, AppColors.mint];

    return _OnboardingPage(
      children: [
        const Eyebrow('How it works', accent: true),
        const SizedBox(height: 10),
        Text(
          'Three steps.\nOne clear report.',
          style: AppText.heading1.copyWith(fontSize: 34),
        ),
        const SizedBox(height: AppSpacing.xl),
        for (var i = 0; i < features.length; i++)
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.md),
            child: GlassCard(
              child: Row(
                children: [
                  Container(
                    width: 48,
                    height: 48,
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(15),
                      gradient: LinearGradient(
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                        colors: [
                          accents[i].withValues(alpha: 0.28),
                          accents[i].withValues(alpha: 0.08),
                        ],
                      ),
                      border: Border.all(
                        color: accents[i].withValues(alpha: 0.4),
                      ),
                      boxShadow: [
                        BoxShadow(
                          color: accents[i].withValues(alpha: 0.2),
                          blurRadius: 16,
                        ),
                      ],
                    ),
                    child: Icon(features[i].icon, color: accents[i], size: 23),
                  ),
                  const SizedBox(width: AppSpacing.lg),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '0${i + 1} · ${features[i].title}',
                          style: AppText.heading3,
                        ),
                        const SizedBox(height: 3),
                        Text(features[i].body, style: AppText.body),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

class _ConsentPage extends StatelessWidget {
  final bool consent;
  final ValueChanged<bool> onConsent;

  const _ConsentPage({required this.consent, required this.onConsent});

  @override
  Widget build(BuildContext context) {
    return _OnboardingPage(
      children: [
        const Eyebrow('Before you begin', accent: true),
        const SizedBox(height: 10),
        Text(
          'Security starts\nwith permission.',
          style: AppText.heading1.copyWith(fontSize: 34),
        ),
        const SizedBox(height: AppSpacing.xl),
        GlassCard(
          borderColor: consent
              ? AppColors.mint.withValues(alpha: 0.55)
              : const Color(0x383B82F6),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      'Authorization consent',
                      style: AppText.heading3,
                    ),
                  ),
                  SeverityBadge(
                    consent ? 'Confirmed' : 'Required',
                    severity: Severity.pass,
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                'ReconX is for systems you own or are explicitly authorized to assess. '
                'Testing without permission may be unlawful and can disrupt services.',
                style: AppText.body,
              ),
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton.icon(
                  style: TextButton.styleFrom(
                    padding: EdgeInsets.zero,
                    foregroundColor: AppColors.cyan,
                  ),
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const LegalScreen()),
                  ),
                  icon: const Icon(Icons.gavel_rounded, size: 16),
                  label: const Text('Read the full policy'),
                ),
              ),
              ConsentCheck(
                value: consent,
                onChanged: onConsent,
                boldText: 'I confirm I have permission',
                text: 'to test the target and will remain within the approved scope.',
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _PageDots extends StatelessWidget {
  final int count;
  final int active;

  const _PageDots({required this.count, required this.active});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        for (var i = 0; i < count; i++)
          AnimatedContainer(
            duration: Motion.medium,
            curve: Motion.emphasized,
            margin: const EdgeInsets.only(right: 6),
            width: i == active ? 24 : 7,
            height: 7,
            decoration: BoxDecoration(
              gradient: i == active ? AppColors.progressGradient : null,
              color: i == active
                  ? null
                  : AppColors.text3.withValues(alpha: 0.6),
              borderRadius: BorderRadius.circular(99),
              boxShadow: i == active
                  ? const [BoxShadow(color: Color(0x663B82F6), blurRadius: 8)]
                  : null,
            ),
          ),
      ],
    );
  }
}
