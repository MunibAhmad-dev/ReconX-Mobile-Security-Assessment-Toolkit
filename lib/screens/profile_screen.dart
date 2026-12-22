import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/models.dart';
import '../data/validators.dart';
import '../services/api_client.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/glass_card.dart';
import '../widgets/glass_input.dart';
import '../widgets/screen_body.dart';
import 'sign_in_screen.dart';

/// Profile — edit name, email and organization (form with validation).
class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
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

  late final UserProfile _initial =
      AppStore.user.value ?? const UserProfile(name: '', email: '');
  late final _name = TextEditingController(text: _initial.name);
  late final _email = TextEditingController(text: _initial.email);
  late final _org = TextEditingController(text: _initial.organization);
  bool _saving = false;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _org.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    FocusScope.of(context).unfocus();
    if (!_validate()) {
      showMessage(context, 'Please fix the highlighted fields.');
      return;
    }
    setState(() => _saving = true);
    String message = 'Profile saved.';
    try {
      await AppStore.updateProfile(
        UserProfile(
          name: _name.text.trim(),
          email: _email.text.trim(),
          organization: _org.text.trim(),
        ),
      );
    } on ApiException catch (e) {
      message = e.message;
    }
    if (!mounted) return;
    setState(() => _saving = false);
    showMessage(context, message);
  }

  @override
  Widget build(BuildContext context) {
    return ScreenBody(
      standalone: true,
      children: [
        const ScreenHeader(
          showBack: true,
          eyebrow: 'Account',
          title: 'Profile',
        ),

        // Live preview of the avatar + name.
        ValueListenableBuilder<UserProfile?>(
          valueListenable: AppStore.user,
          builder: (context, user, _) {
            final u = user ?? _initial;
            return Column(
              children: [
                Container(
                  width: 84,
                  height: 84,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(26),
                    gradient: const LinearGradient(
                      colors: [Color(0x2E3B82F6), Color(0x2E6366F1)],
                    ),
                    border: Border.all(color: AppColors.border2),
                  ),
                  child: Text(
                    u.initials,
                    style: AppText.heading1.copyWith(
                      color: AppColors.cyan,
                      fontSize: 28,
                    ),
                  ),
                ),
                const SizedBox(height: AppSpacing.md),
                Text(u.name, style: AppText.heading2),
                const SizedBox(height: 2),
                MonoText(u.email, color: AppColors.text2),
              ],
            );
          },
        ),
        const SizedBox(height: AppSpacing.xl),

        const SectionHeader('Personal details', trailing: '* required'),
        GlassCard(
          child: Form(
            key: _formKey,
            autovalidateMode: _autoValidate,
            child: Column(
              children: [
                GlassInput(
                  label: 'Full name *',
                  hint: 'Your name',
                  icon: Icons.person_outline,
                  controller: _name,
                  mono: false,
                  textInputAction: TextInputAction.next,
                  validator: Validators.name,
                ),
                const SizedBox(height: AppSpacing.md),
                GlassInput(
                  label: 'Email *',
                  hint: 'name@example.com',
                  icon: Icons.alternate_email,
                  controller: _email,
                  keyboardType: TextInputType.emailAddress,
                  textInputAction: TextInputAction.next,
                  validator: Validators.email,
                ),
                const SizedBox(height: AppSpacing.md),
                GlassInput(
                  label: 'Organization (optional)',
                  hint: 'University or company',
                  icon: Icons.apartment_outlined,
                  controller: _org,
                  mono: false,
                  textInputAction: TextInputAction.done,
                ),
                const SizedBox(height: AppSpacing.lg),
                GradientButton(
                  label: 'Save changes',
                  icon: Icons.check_rounded,
                  loading: _saving,
                  onPressed: _save,
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        GhostButton(
          label: 'Sign out',
          icon: Icons.logout_rounded,
          danger: true,
          onPressed: () => confirmAndSignOut(context),
        ),
      ],
    );
  }
}
