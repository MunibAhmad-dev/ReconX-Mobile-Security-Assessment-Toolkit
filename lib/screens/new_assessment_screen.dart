import 'package:flutter/material.dart';

import '../data/sample_data.dart';
import '../data/validators.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/glass_card.dart';
import '../widgets/glass_input.dart';
import '../widgets/module_toggle.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';
import 'live_scan_screen.dart';

/// 04 · New assessment — target form with validation, authorization and modules.
///
/// Validation rules:
///  * Target is required and must be a valid domain / URL / IPv4.
///  * The authorization box must be ticked (error shown under it).
///  * At least one module must be enabled (SnackBar).
class NewAssessmentScreen extends StatefulWidget {
  /// True when opened with Navigator.push (from Home) instead of the Scan tab.
  final bool showBack;

  const NewAssessmentScreen({super.key, this.showBack = false});

  @override
  State<NewAssessmentScreen> createState() => _NewAssessmentScreenState();
}

class _NewAssessmentScreenState extends State<NewAssessmentScreen> {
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

  final _target = TextEditingController();
  late final List<bool> _enabled = SampleData.modules
      .map((m) => m.enabledByDefault)
      .toList();

  @override
  void dispose() {
    _target.dispose();
    super.dispose();
  }

  void _begin() {
    FocusScope.of(context).unfocus();

    final formOk = _validate();
    if (!formOk) {
      showPrototypeMessage(
        context,
        'Please fix the highlighted fields before starting.',
      );
      return;
    }
    if (!_enabled.contains(true)) {
      showPrototypeMessage(context, 'Select at least one module to run.');
      return;
    }

    final modules = {
      for (var i = 0; i < SampleData.modules.length; i++)
        if (_enabled[i]) SampleData.modules[i].title,
    };
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => LiveScanScreen(
          target: Validators.cleanTarget(_target.text),
          modules: modules,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    const modules = SampleData.modules;
    final selected = _enabled.where((e) => e).length;

    return ScreenBody(
      standalone: widget.showBack,
      children: [
        ScreenHeader(
          showBack: widget.showBack,
          leading: const Align(
            alignment: Alignment.centerLeft,
            child: BrandLogo(),
          ),
          trailing: const SeverityBadge('New scan', severity: Severity.info),
        ),
        const Eyebrow('Assessment configuration'),
        const SizedBox(height: 6),
        Text('Enter target.', style: AppText.heading1),
        const SizedBox(height: AppSpacing.xl),

        Form(
          key: _formKey,
          autovalidateMode: _autoValidate,
          child: Column(
            children: [
              GlassCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Eyebrow('Target domain *'),
                    const SizedBox(height: 10),
                    GlassInput(
                      hint: 'https://example.com',
                      icon: Icons.gps_fixed,
                      controller: _target,
                      keyboardType: TextInputType.url,
                      textInputAction: TextInputAction.done,
                      validator: Validators.target,
                    ),
                    const SizedBox(height: 10),
                    const MonoText(
                      'HTTPS recommended · Domain or URL',
                      size: 10.5,
                      color: AppColors.text3,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: AppSpacing.md),

              // Checkbox inside a FormField so it validates with the form.
              FormField<bool>(
                initialValue: false,
                validator: (v) => v == true
                    ? null
                    : 'You must confirm authorization before scanning',
                builder: (field) => GlassCard(
                  borderColor: field.hasError
                      ? const Color(0x99EF4444)
                      : const Color(0x2E3B82F6),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      ConsentCheck(
                        value: field.value ?? false,
                        onChanged: field.didChange,
                        boldText: 'I confirm authorization.',
                        text: 'I own this target or have explicit written permission to assess it.',
                      ),
                      if (field.hasError) ...[
                        const SizedBox(height: 8),
                        Row(
                          children: [
                            const Icon(
                              Icons.error_outline,
                              size: 16,
                              color: Color(0xFFF87171),
                            ),
                            const SizedBox(width: 6),
                            Expanded(
                              child: Text(
                                field.errorText!,
                                style: AppText.itemSub.copyWith(
                                  color: const Color(0xFFF87171),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),

        SectionHeader('Modules', trailing: '$selected selected'),
        GlassCard(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              for (var i = 0; i < modules.length; i++)
                ModuleRow(
                  icon: modules[i].icon,
                  title: modules[i].title,
                  subtitle: modules[i].subtitle,
                  showDivider: i != modules.length - 1,
                  onTap: () => setState(() => _enabled[i] = !_enabled[i]),
                  trailing: GlowToggle(
                    value: _enabled[i],
                    onChanged: (v) => setState(() => _enabled[i] = v),
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.lg),

        GradientButton(
          label: 'Begin Assessment',
          icon: Icons.arrow_forward_rounded,
          onPressed: _begin,
        ),
        const SizedBox(height: AppSpacing.md),
        const Eyebrow(
          'Request caps · Stop control · Audit log',
          align: TextAlign.center,
        ),
      ],
    );
  }
}
