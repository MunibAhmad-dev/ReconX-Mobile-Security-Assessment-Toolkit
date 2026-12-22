import 'package:flutter/material.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../data/app_store.dart';
import '../data/models.dart';
import '../data/validators.dart';
import '../services/api_client.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/form_dialog.dart';
import '../widgets/glass_card.dart';
import '../widgets/glass_input.dart';
import '../widgets/list_item_card.dart';
import '../widgets/load_state.dart';
import '../widgets/module_toggle.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';

const _outboxNote =
    ' This is a development server, so the email was saved in backend/data/outbox.';

/// Email verification, password, two-factor login and signed-in devices.
class SecurityScreen extends StatelessWidget {
  const SecurityScreen({super.key});

  Future<void> _verifyEmail(BuildContext context) async {
    var saved = false;
    try {
      saved = await AppStore.api.sendEmailCode();
    } on ApiException catch (e) {
      // A code sent less than a minute ago still works, so go on with that one.
      if (e.code != 'too_many_attempts') {
        if (context.mounted) showMessage(context, e.message);
        return;
      }
    }
    if (!context.mounted) return;
    final done = await showFormDialog(
      context,
      title: 'Verify your email',
      text:
          'Enter the 8-digit code we sent to ${AppStore.user.value?.email}.'
          '${saved ? _outboxNote : ''}',
      fields: const [
        DialogField(
          'Code',
          Icons.pin_outlined,
          Validators.code,
          keyboardType: TextInputType.number,
          autofillHints: [AutofillHints.oneTimeCode],
        ),
      ],
      action: 'Verify',
      onSubmit: (v) => AppStore.verifyEmail(v[0].trim()),
    );
    if (done && context.mounted) showMessage(context, 'Email verified.');
  }

  Future<void> _changePassword(
    BuildContext context,
    Future<void> Function() reload,
  ) async {
    final done = await showFormDialog(
      context,
      title: 'Change password',
      text: 'Your other devices will be signed out.',
      fields: [
        DialogField(
          'Current password',
          Icons.key_outlined,
          (v) => Validators.required(v, 'Current password'),
          secret: true,
          autofillHints: const [AutofillHints.password],
        ),
        const DialogField(
          'New password',
          Icons.lock_outline,
          Validators.password,
          secret: true,
          autofillHints: [AutofillHints.newPassword],
        ),
      ],
      action: 'Change',
      onSubmit: (v) => AppStore.api.changePassword(v[0], v[1]),
    );
    if (!done) return;
    if (context.mounted) showMessage(context, 'Password changed.');
    await reload();
  }

  Future<void> _twoFactor(BuildContext context, bool on) async {
    if (!on) {
      await Navigator.of(
        context,
      ).push(MaterialPageRoute(builder: (_) => const TwoFactorSetupScreen()));
      return;
    }
    final done = await showFormDialog(
      context,
      title: 'Turn off two-factor login?',
      text: 'Your password alone will be enough to sign in.',
      fields: [
        DialogField(
          'Password',
          Icons.key_outlined,
          (v) => Validators.required(v, 'Password'),
          secret: true,
        ),
      ],
      action: 'Turn off',
      danger: true,
      onSubmit: (v) async {
        await AppStore.api.disableTwoFactor(v[0]);
        await AppStore.reloadUser();
      },
    );
    if (done && context.mounted) {
      showMessage(context, 'Two-factor login is off.');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Loader<List<Session>>(
      load: () async {
        await AppStore.reloadUser();
        return AppStore.api.sessions();
      },
      layout: (context, children, reload) => ScreenBody(
        standalone: true,
        onRefresh: reload,
        children: [
          const ScreenHeader(
            showBack: true,
            eyebrow: 'Account',
            title: 'Security',
            trailing: IconBox(icon: Icons.shield_outlined, small: true),
          ),
          ...children,
        ],
      ),
      builder: (context, sessions, reload) => [
        ValueListenableBuilder<UserProfile?>(
          valueListenable: AppStore.user,
          builder: (context, user, _) {
            final verified = user?.emailVerified ?? false;
            final twoFactor = user?.twoFactor ?? false;
            return GlassCard(
              padding: EdgeInsets.zero,
              child: Column(
                children: [
                  ModuleRow(
                    icon: Icons.mark_email_read_outlined,
                    title: 'Email address',
                    subtitle: verified
                        ? user!.email
                        : 'Verify it to scan public websites and get alerts',
                    trailing: SeverityBadge(
                      verified ? 'Verified' : 'Verify',
                      severity: verified ? Severity.pass : Severity.medium,
                    ),
                    onTap: verified ? null : () => _verifyEmail(context),
                  ),
                  ModuleRow(
                    icon: Icons.phonelink_lock_outlined,
                    title: 'Two-factor login',
                    subtitle: twoFactor
                        ? 'A code from your phone is needed to sign in'
                        : 'Protects you even if your password leaks',
                    trailing: SeverityBadge(
                      twoFactor ? 'On' : 'Set up',
                      severity: twoFactor ? Severity.pass : Severity.info,
                    ),
                    onTap: () => _twoFactor(context, twoFactor),
                  ),
                  ModuleRow(
                    icon: Icons.key_outlined,
                    title: 'Password',
                    subtitle: 'Change it and sign out other devices',
                    showDivider: false,
                    trailing: const Chevron(),
                    onTap: () => _changePassword(context, reload),
                  ),
                ],
              ),
            );
          },
        ),
        SectionHeader(
          'Signed-in devices',
          trailing: sessions.length > 1 ? 'Sign out others' : null,
          onTrailingTap: sessions.length < 2
              ? null
              : () => tryAction(context, () async {
                  await AppStore.api.endOtherSessions();
                  await reload();
                }),
        ),
        for (final s in sessions) ...[
          ListItemCard(
            leading: const IconBox(icon: Icons.devices_rounded, small: true),
            title: s.device,
            subtitle: s.current
                ? 'This device'
                : 'Last active ${formatWhen(s.lastSeenAt)}',
            trailing: s.current
                ? const SeverityBadge('Now', severity: Severity.pass)
                : TextButton(
                    onPressed: () => tryAction(context, () async {
                      await AppStore.api.endSession(s.id);
                      await reload();
                    }),
                    child: const Text('Sign out'),
                  ),
          ),
          const SizedBox(height: AppSpacing.sm),
        ],
      ],
    );
  }
}

/// Connects an authenticator app, then shows the recovery codes once.
class TwoFactorSetupScreen extends StatelessWidget {
  const TwoFactorSetupScreen({super.key});

  Future<void> _confirm(BuildContext context) async {
    var codes = const <String>[];
    final done = await showFormDialog(
      context,
      title: 'Enter the code',
      text: 'Type the 6-digit code that your authenticator app shows now.',
      fields: const [
        DialogField(
          'Code',
          Icons.pin_outlined,
          Validators.code,
          keyboardType: TextInputType.number,
        ),
      ],
      action: 'Turn on',
      onSubmit: (v) async {
        codes = await AppStore.api.enableTwoFactor(v[0].trim());
      },
    );
    if (!done || !context.mounted) return;
    await showOnce(
      context,
      title: 'Save your recovery codes',
      text:
          'If you lose your phone, each of these codes signs you in once. They '
          'are not shown again.',
      value: codes.join('\n'),
    );
    if (!context.mounted) return;
    await tryAction(context, AppStore.reloadUser);
    if (!context.mounted) return;
    showMessage(context, 'Two-factor login is on.');
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    return Loader<({String secret, String url})>(
      load: AppStore.api.setupTwoFactor,
      layout: (context, children, reload) => ScreenBody(
        standalone: true,
        children: [
          const ScreenHeader(
            showBack: true,
            eyebrow: 'Security',
            title: 'Two-factor login',
          ),
          Text(
            'Use an authenticator app such as Google Authenticator, Microsoft '
            'Authenticator or Aegis.',
            style: AppText.body,
          ),
          const SizedBox(height: AppSpacing.lg),
          ...children,
        ],
      ),
      builder: (context, setup, reload) => [
        GlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('1 · Add ReconX to the app', style: AppText.heading3),
              const SizedBox(height: AppSpacing.md),
              Center(
                child: Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(AppRadius.item),
                  ),
                  child: QrImageView(
                    data: setup.url,
                    size: 180,
                    padding: EdgeInsets.zero,
                    semanticsLabel: 'QR code for your authenticator app',
                  ),
                ),
              ),
              const SizedBox(height: AppSpacing.md),
              Text(
                'Same phone? Copy this key into the app instead.',
                style: AppText.itemSub,
              ),
              Row(
                children: [
                  Expanded(child: MonoText(setup.secret, size: 12)),
                  IconButton(
                    tooltip: 'Copy key',
                    onPressed: () =>
                        copyText(context, setup.secret, 'Key copied.'),
                    icon: const Icon(
                      Icons.copy_rounded,
                      size: 17,
                      color: AppColors.cyan,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        GlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('2 · Confirm that it works', style: AppText.heading3),
              const SizedBox(height: AppSpacing.md),
              GradientButton(
                label: 'Enter the code',
                icon: Icons.pin_outlined,
                onPressed: () => _confirm(context),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// Forgotten password: ask for a code by email, then choose a new password.
/// Closes with the email address when the password was changed.
class PasswordResetScreen extends StatefulWidget {
  final String email;

  const PasswordResetScreen({super.key, this.email = ''});

  @override
  State<PasswordResetScreen> createState() => _PasswordResetScreenState();
}

class _PasswordResetScreenState extends State<PasswordResetScreen> {
  late final _email = TextEditingController(text: widget.email);
  final _formKey = GlobalKey<FormState>();
  bool _busy = false;

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    if (_busy || !_formKey.currentState!.validate()) return;
    setState(() => _busy = true);
    final email = _email.text.trim();
    var saved = false;
    final sent = await tryAction(context, () async {
      saved = await AppStore.api.requestPasswordReset(email);
    });
    if (!mounted) return;
    setState(() => _busy = false);
    if (!sent) return;

    final done = await showFormDialog(
      context,
      title: 'Choose a new password',
      text:
          'If $email has an account, an 8-digit code is on its way.'
          '${saved ? _outboxNote : ''}',
      fields: const [
        DialogField(
          'Code from the email',
          Icons.pin_outlined,
          Validators.code,
          keyboardType: TextInputType.number,
        ),
        DialogField(
          'New password',
          Icons.lock_outline,
          Validators.password,
          secret: true,
          autofillHints: [AutofillHints.newPassword],
        ),
      ],
      action: 'Save password',
      onSubmit: (v) => AppStore.api.resetPassword(email, v[0].trim(), v[1]),
    );
    if (!done || !mounted) return;
    showMessage(context, 'Password changed. Sign in with the new one.');
    Navigator.of(context).pop(email);
  }

  @override
  Widget build(BuildContext context) {
    return ScreenBody(
      standalone: true,
      children: [
        const ScreenHeader(
          showBack: true,
          eyebrow: 'Account recovery',
          title: 'Forgot password',
        ),
        Text(
          'Enter your email address and we will send you a code.',
          style: AppText.body,
        ),
        const SizedBox(height: AppSpacing.lg),
        GlassCard(
          child: Form(
            key: _formKey,
            child: Column(
              children: [
                GlassInput(
                  label: 'Email',
                  hint: 'name@example.com',
                  icon: Icons.alternate_email,
                  controller: _email,
                  keyboardType: TextInputType.emailAddress,
                  autofillHints: const [AutofillHints.email],
                  validator: Validators.email,
                ),
                const SizedBox(height: AppSpacing.lg),
                GradientButton(
                  label: 'Send code',
                  icon: Icons.outgoing_mail,
                  loading: _busy,
                  onPressed: _send,
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
