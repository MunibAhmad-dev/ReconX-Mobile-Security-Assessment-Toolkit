import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/validators.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/glass_card.dart';
import '../widgets/glass_input.dart';
import '../widgets/screen_body.dart';
import 'main_shell.dart';

/// Sign in / create account form.
///
/// Week 13: validates input and signs in locally (AppStore).
/// Week 14: the same form calls Firebase Authentication.
class SignInScreen extends StatefulWidget {
  const SignInScreen({super.key});

  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen> {
  final _formKey = GlobalKey<FormState>();

  /// Errors appear on the first submit; after that, fields re-check live
  /// as the user types, so a fixed field clears its error immediately.
  AutovalidateMode _autoValidate = AutovalidateMode.disabled;

  bool _validate() {
    if (_autoValidate != AutovalidateMode.onUserInteraction) {
      setState(() => _autoValidate = AutovalidateMode.onUserInteraction);
    }
    return _formKey.currentState!.validate();
  }

  final _name = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();

  bool _createAccount = false;
  bool _hidePassword = true;
  bool _loading = false;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    // 1. Validate before doing anything with the data.
    if (!_validate()) {
      showPrototypeMessage(context, 'Please fix the highlighted fields.');
      return;
    }

    // 2. Simulate a short network call so the button shows feedback.
    setState(() => _loading = true);
    await Future<void>.delayed(const Duration(milliseconds: 900));
    if (!mounted) return;

    // 3. Update local state and open the app (clearing the back stack).
    AppStore.signIn(
      email: _email.text,
      name: _createAccount ? _name.text : null,
    );
    final messenger = ScaffoldMessenger.of(context);
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const MainShell()),
      (route) => false,
    );
    messenger.showSnackBar(
      SnackBar(
        content: Text(
          _createAccount
              ? 'Account created. Welcome to ReconX!'
              : 'Signed in successfully.',
        ),
      ),
    );
  }

  void _toggleMode() {
    setState(() => _createAccount = !_createAccount);
    _formKey.currentState?.reset();
  }

  @override
  Widget build(BuildContext context) {
    return ScreenBody(
      standalone: true,
      children: [
        const ScreenHeader(
          leading: Align(alignment: Alignment.centerLeft, child: BrandLogo()),
          trailing: IconBox(icon: Icons.lock_outline, small: true),
        ),
        Eyebrow(_createAccount ? 'New workspace' : 'Secure access'),
        const SizedBox(height: 6),
        Text(
          _createAccount ? 'Create account.' : 'Welcome back.',
          style: AppText.heading1,
        ),
        const SizedBox(height: 6),
        Text(
          _createAccount
              ? 'Your assessments and reports are saved to your account.'
              : 'Sign in to view your assessments and reports.',
          style: AppText.body,
        ),
        const SizedBox(height: AppSpacing.xl),

        GlassCard(
          child: Form(
            key: _formKey,
            autovalidateMode: _autoValidate,
            child: AutofillGroup(
              child: Column(
                children: [
                  if (_createAccount) ...[
                    GlassInput(
                      label: 'Full name',
                      hint: 'Munib Ahmad',
                      icon: Icons.person_outline,
                      controller: _name,
                      mono: false,
                      textInputAction: TextInputAction.next,
                      autofillHints: const [AutofillHints.name],
                      validator: Validators.name,
                    ),
                    const SizedBox(height: AppSpacing.md),
                  ],
                  GlassInput(
                    label: 'Email',
                    hint: 'name@example.com',
                    icon: Icons.alternate_email,
                    controller: _email,
                    keyboardType: TextInputType.emailAddress,
                    textInputAction: TextInputAction.next,
                    autofillHints: const [AutofillHints.email],
                    validator: Validators.email,
                  ),
                  const SizedBox(height: AppSpacing.md),
                  GlassInput(
                    label: 'Password',
                    hint: '••••••••',
                    icon: Icons.key_outlined,
                    controller: _password,
                    obscureText: _hidePassword,
                    textInputAction: _createAccount
                        ? TextInputAction.next
                        : TextInputAction.done,
                    autofillHints: const [AutofillHints.password],
                    validator: Validators.password,
                    suffix: IconButton(
                      tooltip: _hidePassword
                          ? 'Show password'
                          : 'Hide password',
                      icon: Icon(
                        _hidePassword
                            ? Icons.visibility_outlined
                            : Icons.visibility_off_outlined,
                        color: AppColors.text3,
                        size: 20,
                      ),
                      onPressed: () =>
                          setState(() => _hidePassword = !_hidePassword),
                    ),
                  ),
                  if (_createAccount) ...[
                    const SizedBox(height: AppSpacing.md),
                    GlassInput(
                      label: 'Confirm password',
                      hint: '••••••••',
                      icon: Icons.key_outlined,
                      controller: _confirm,
                      obscureText: _hidePassword,
                      textInputAction: TextInputAction.done,
                      validator: (v) {
                        if (v == null || v.isEmpty) {
                          return 'Please confirm your password';
                        }
                        if (v != _password.text) {
                          return 'Passwords do not match';
                        }
                        return null;
                      },
                    ),
                  ],
                  const SizedBox(height: AppSpacing.lg),
                  GradientButton(
                    label: _createAccount ? 'Create account' : 'Sign in',
                    icon: Icons.arrow_forward_rounded,
                    loading: _loading,
                    onPressed: _submit,
                  ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.lg),

        Center(
          child: TextButton(
            onPressed: _loading ? null : _toggleMode,
            child: Text.rich(
              TextSpan(
                text: _createAccount
                    ? 'Already have an account? '
                    : 'New to ReconX? ',
                style: AppText.body,
                children: [
                  TextSpan(
                    text: _createAccount ? 'Sign in' : 'Create an account',
                    style: const TextStyle(
                      color: AppColors.cyan,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        const Eyebrow(
          'Local demo · Firebase Auth in Week 14',
          align: TextAlign.center,
        ),
      ],
    );
  }
}

/// Asks for confirmation, signs out, and returns to the sign-in screen
/// with an empty back stack (so "back" cannot re-open the app).
Future<void> confirmAndSignOut(BuildContext context) async {
  final ok = await showDialog<bool>(
    context: context,
    builder: (context) => AlertDialog(
      backgroundColor: AppColors.surface2,
      title: Text('Sign out?', style: AppText.heading3),
      content: Text(
        'You will need to sign in again to see your assessments.',
        style: AppText.body,
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(false),
          child: const Text('Cancel'),
        ),
        TextButton(
          onPressed: () => Navigator.of(context).pop(true),
          child: const Text('Sign out'),
        ),
      ],
    ),
  );
  if (ok != true || !context.mounted) return;

  AppStore.signOut();
  final messenger = ScaffoldMessenger.of(context);
  Navigator.of(context).pushAndRemoveUntil(
    MaterialPageRoute(builder: (_) => const SignInScreen()),
    (route) => false,
  );
  messenger.showSnackBar(const SnackBar(content: Text('Signed out.')));
}
