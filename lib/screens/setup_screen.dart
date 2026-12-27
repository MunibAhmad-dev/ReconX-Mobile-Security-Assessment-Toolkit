import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/models.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/glass_card.dart';
import '../widgets/load_state.dart';
import '../widgets/module_toggle.dart';
import '../widgets/progress.dart';
import '../widgets/screen_body.dart';
import 'main_shell.dart';
import 'security_screen.dart';

/// Steps after creating an account: verify the email address, then say what
/// ReconX is for and accept the rules of use. Both can be finished later; until
/// then the server keeps the features that depend on them closed.
class SetupScreen extends StatefulWidget {
  const SetupScreen({super.key});

  @override
  State<SetupScreen> createState() => _SetupScreenState();
}

class _SetupScreenState extends State<SetupScreen> {
  static const _purposes = [
    (
      'owner',
      Icons.storefront_outlined,
      'My own websites',
      'Check and monitor sites I own',
    ),
    (
      'hunter',
      Icons.flag_outlined,
      'Bug bounty',
      'Work inside the scope of public programs',
    ),
    (
      'learner',
      Icons.school_outlined,
      'Learning',
      'Practice on the included test shops',
    ),
  ];

  String? _purpose;
  bool _rules = false;
  bool _busy = false;

  void _open() => Navigator.of(context).pushAndRemoveUntil(
    MaterialPageRoute(builder: (_) => const MainShell()),
    (route) => false,
  );

  Future<void> _finish() async {
    if (_purpose == null || !_rules) {
      showMessage(
        context,
        _purpose == null
            ? 'Choose what you want to use ReconX for.'
            : 'Please accept the rules of use.',
      );
      return;
    }
    setState(() => _busy = true);
    final ok = await tryAction(context, () => AppStore.acceptRules(_purpose!));
    if (!mounted) return;
    setState(() => _busy = false);
    if (ok) _open();
  }

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<UserProfile?>(
      valueListenable: AppStore.user,
      builder: (context, user, _) {
        final verified = user?.emailVerified ?? false;
        return ScreenBody(
          standalone: true,
          children: [
            ScreenHeader(
              leading: const Align(
                alignment: Alignment.centerLeft,
                child: BrandLogo(),
              ),
              trailing: TextButton(
                onPressed: _open,
                child: const Text('Later'),
              ),
            ),
            Eyebrow('Step ${verified ? 3 : 2} of 3'),
            const SizedBox(height: 10),
            GradientProgressBar(value: verified ? 0.95 : 0.6),
            const SizedBox(height: AppSpacing.lg),
            ...verified ? _rulesStep() : _emailStep(user?.email ?? ''),
          ],
        );
      },
    );
  }

  List<Widget> _emailStep(String email) => [
    Text('Verify your email.', style: AppText.heading1),
    const SizedBox(height: 6),
    Text(
      'You get an 8-digit code at $email. A verified address lets you add bug '
      'bounty programs, receive alerts and recover your account.',
      style: AppText.body,
    ),
    const SizedBox(height: AppSpacing.xl),
    GradientButton(
      label: 'Send me a code',
      icon: Icons.mark_email_read_outlined,
      onPressed: () => verifyEmail(context),
    ),
  ];

  List<Widget> _rulesStep() => [
    Text('What will you check?', style: AppText.heading1),
    const SizedBox(height: AppSpacing.lg),
    GlassCard(
      padding: EdgeInsets.zero,
      child: Column(
        children: [
          for (final (i, (id, icon, title, text)) in _purposes.indexed)
            ModuleRow(
              icon: icon,
              title: title,
              subtitle: text,
              showDivider: i < _purposes.length - 1,
              onTap: () => setState(() => _purpose = id),
              trailing: Icon(
                _purpose == id
                    ? Icons.radio_button_checked
                    : Icons.radio_button_off,
                color: _purpose == id ? AppColors.cyan : AppColors.text3,
                size: 22,
              ),
            ),
        ],
      ),
    ),
    const SizedBox(height: AppSpacing.md),
    GlassCard(
      child: ConsentCheck(
        value: _rules,
        onChanged: (v) => setState(() => _rules = v),
        boldText: 'I follow the rules of use.',
        text:
            'I only check systems I own or have written permission for, and '
            'I stay inside the scope I was given.',
      ),
    ),
    const SizedBox(height: AppSpacing.lg),
    GradientButton(
      label: 'Open workspace',
      icon: Icons.arrow_forward_rounded,
      loading: _busy,
      onPressed: _finish,
    ),
  ];
}
