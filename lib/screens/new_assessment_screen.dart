import 'package:flutter/material.dart';

import '../data/app_content.dart';
import '../data/app_store.dart';
import '../data/models.dart';
import '../data/validators.dart';
import '../services/api_client.dart';
import '../services/app_config.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/glass_card.dart';
import '../widgets/glass_input.dart';
import '../widgets/load_state.dart';
import '../widgets/module_toggle.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';
import '../widgets/stay_loaded.dart';
import 'checks_screen.dart';
import 'live_scan_screen.dart';
import 'security_screen.dart';
import 'targets_screen.dart';

/// 04 · New assessment — target form with validation, authorization and modules.
///
/// Validation rules:
///  * Target is required and must be a valid domain / URL / IPv4.
///  * The authorization box must be ticked (error shown under it).
///  * At least one module must be enabled (SnackBar).
/// The server checks the same rules again and starts the scan.
class NewAssessmentScreen extends StatefulWidget {
  /// True when opened with Navigator.push (from Home) instead of the Scan tab.
  final bool showBack;

  /// Keeps the assessment inside the scope of this bug bounty program.
  final Program? program;

  const NewAssessmentScreen({super.key, this.showBack = false, this.program});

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

  late final _target = TextEditingController(text: _firstHost());

  /// Fills in the target when the program names exactly one host.
  String _firstHost() {
    final hosts = widget.program?.inScope ?? const [];
    return hosts.length == 1 && !hosts.first.startsWith('*')
        ? hosts.first.split('/').first
        : '';
  }

  final _apiSpec = TextEditingController();
  bool _starting = false;

  bool get _checksApis =>
      _enabled[AppContent.modules.indexWhere((m) => m.id == 'apis')];

  late final List<bool> _enabled = AppContent.modules
      .map((m) => m.enabledByDefault)
      .toList();

  @override
  void dispose() {
    _target.dispose();
    _apiSpec.dispose();
    super.dispose();
  }

  Future<void> _begin() async {
    FocusScope.of(context).unfocus();

    final formOk = _validate();
    if (!formOk) {
      showMessage(
        context,
        'Please fix the highlighted fields before starting.',
      );
      return;
    }
    if (!_enabled.contains(true)) {
      showMessage(context, 'Select at least one module to run.');
      return;
    }

    setState(() => _starting = true);
    try {
      final scan = await AppStore.api.startScan(
        Validators.cleanTarget(_target.text),
        [
          for (final (i, m) in AppContent.modules.indexed)
            if (_enabled[i]) m.id,
        ],
        authorized: true, // the form is only valid with the box ticked
        programId: widget.program?.id,
        apiSpec: _checksApis && _apiSpec.text.trim().isNotEmpty
            ? _apiSpec.text.trim()
            : null,
      );
      AppStore.refresh();
      if (!mounted) return;
      Navigator.of(context).push(
        MaterialPageRoute(builder: (_) => LiveScanScreen(assessment: scan)),
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.code == 'not_verified') {
        await _offerVerification(e.message);
      } else if (e.code == 'email_unverified') {
        showMessage(context, e.message);
        Navigator.of(context)
            .push(MaterialPageRoute(builder: (_) => const SecurityScreen()));
      } else {
        await showApiError(context, e);
      }
    } finally {
      if (mounted) setState(() => _starting = false);
    }
  }

  /// Owner-only modules need proof of ownership first.
  Future<void> _offerVerification(String message) async {
    final go = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: AppColors.surface2,
        title: Text('Prove ownership first', style: AppText.heading3),
        content: Text(message, style: AppText.body),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Verify target'),
          ),
        ],
      ),
    );
    if (go != true || !mounted) return;
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) =>
            TargetsScreen(addHost: Validators.cleanTarget(_target.text)),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    const modules = AppContent.modules;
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

        if (widget.program case final program?) ...[
          GlassCard(
            borderColor: AppColors.cyan,
            child: Row(
              children: [
                const IconBox(icon: Icons.flag_outlined, small: true),
                const SizedBox(width: AppSpacing.md),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(program.name, style: AppText.itemTitle),
                      const SizedBox(height: 2),
                      Text(
                        'Only addresses in scope are contacted, with at most '
                        '${countLabel(program.maxRps, 'request')} per second.',
                        style: AppText.itemSub,
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.md),
        ],

        StayLoaded(
          child: Form(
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
                      if (AppConfig.hasPracticeTarget)
                        Wrap(
                          spacing: 8,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            const MonoText(
                              'Practice:',
                              size: 10.5,
                              color: AppColors.text3,
                            ),
                            for (final (label, host) in const [
                              ('Insecure shop', 'localhost:4100'),
                              ('Fixed shop', 'localhost:4101'),
                            ])
                              GestureDetector(
                                onTap: () =>
                                    setState(() => _target.text = host),
                                child: InfoChip(label),
                              ),
                          ],
                        )
                      else
                        const MonoText(
                          'Public domain or URL',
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
                          text: widget.program == null
                              ? 'I own this target or have explicit written '
                                    'permission to assess it.'
                              : 'This target is in scope and I follow the '
                                    'rules of ${widget.program!.name}.',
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
        ),

        SectionHeader(
          'Modules · $selected of ${modules.length}',
          trailing: selected == modules.length ? 'Use standard' : 'Turn on all',
          onTrailingTap: () => setState(() {
            final all = selected != modules.length;
            for (final (i, m) in modules.indexed) {
              _enabled[i] = all || m.enabledByDefault;
            }
          }),
        ),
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
                  trailing: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (modules[i].ownerOnly &&
                          // A program allows its scope to be read page by page.
                          !(widget.program != null &&
                              modules[i].id == 'pages')) ...[
                        const SeverityBadge('Owner', severity: Severity.info),
                        const SizedBox(width: AppSpacing.sm),
                      ],
                      GlowToggle(
                        value: _enabled[i],
                        onChanged: (v) => setState(() => _enabled[i] = v),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
        if (_checksApis) ...[
          const SizedBox(height: AppSpacing.md),
          GlassCard(
            child: GlassInput(
              controller: _apiSpec,
              label: 'API description (optional)',
              hint: '/openapi.json',
              icon: Icons.api_rounded,
              keyboardType: TextInputType.url,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            'Address of the OpenAPI (Swagger) JSON file. Leave empty to look '
            'in the usual places.',
            style: AppText.itemSub,
          ),
        ],
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton(
            onPressed: () => Navigator.of(context)
                .push(MaterialPageRoute(builder: (_) => const ChecksScreen())),
            child: const Text('See every check'),
          ),
        ),
        const SizedBox(height: AppSpacing.md),

        GradientButton(
          label: 'Begin Assessment',
          icon: Icons.arrow_forward_rounded,
          loading: _starting,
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
