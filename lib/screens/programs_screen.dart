import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/models.dart';
import '../data/validators.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/choice_badges.dart';
import '../widgets/common.dart';
import '../widgets/empty_state.dart';
import '../widgets/form_dialog.dart';
import '../widgets/glass_card.dart';
import '../widgets/glass_input.dart';
import '../widgets/load_state.dart';
import '../widgets/module_toggle.dart';
import '../widgets/screen_body.dart';
import 'new_assessment_screen.dart';

/// The user's bug bounty programs.
class ProgramsScreen extends StatelessWidget {
  const ProgramsScreen({super.key});

  Future<void> _open(
    BuildContext context,
    Widget screen,
    Future<void> Function() reload,
  ) async {
    await Navigator.of(context)
        .push(MaterialPageRoute<void>(builder: (_) => screen));
    await reload();
  }

  @override
  Widget build(BuildContext context) {
    return Loader<List<Program>>(
      load: () => AppStore.api.programs(),
      layout: (context, children, reload) => ScreenBody(
        standalone: true,
        onRefresh: reload,
        children: [
          const ScreenHeader(
            showBack: true,
            eyebrow: 'Bug bounty',
            title: 'Programs',
            trailing: IconBox(icon: Icons.flag_outlined, small: true),
          ),
          Text(
            'Save the scope of a program once. Assessments started from it '
            'never contact an address outside that scope.',
            style: AppText.body,
          ),
          const SizedBox(height: AppSpacing.lg),
          ...children,
        ],
      ),
      builder: (context, programs, reload) => [
        if (programs.isEmpty)
          const EmptyState(
            icon: Icons.flag_outlined,
            title: 'No programs yet',
            message:
                'Add a public program from a bug bounty platform, or the '
                'program of a company.',
          ),
        for (final p in programs) ...[
          GlassCard(
            onTap: () => _open(context, ProgramScreen(id: p.id), reload),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(p.name, style: AppText.itemTitle),
                      const SizedBox(height: 4),
                      Text(
                        '${platforms[p.platform]} · '
                        '${countLabel(p.scans, 'scan')} · '
                        '${countLabel(p.reports, 'report')}',
                        style: AppText.itemSub,
                      ),
                    ],
                  ),
                ),
                const Chevron(),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
        ],
        const SizedBox(height: AppSpacing.sm),
        GradientButton(
          label: 'Add program',
          icon: Icons.add_rounded,
          onPressed: () => _open(context, const ProgramFormScreen(), reload),
        ),
      ],
    );
  }
}

/// One program: scope check, scope lists and starting an assessment.
class ProgramScreen extends StatelessWidget {
  final String id;

  const ProgramScreen({super.key, required this.id});

  Future<void> _delete(BuildContext context, Program p) async {
    final deleted = await showFormDialog(
      context,
      title: 'Remove ${p.name}?',
      text: 'Its assessments and bug reports are kept.',
      fields: const [],
      action: 'Remove',
      danger: true,
      onSubmit: (_) => AppStore.api.deleteProgram(p.id),
    );
    if (deleted && context.mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    return Loader<Program>(
      load: () => AppStore.api.program(id),
      layout: (context, children, reload) => ScreenBody(
        standalone: true,
        onRefresh: reload,
        children: [
          const ScreenHeader(
            showBack: true,
            eyebrow: 'Bug bounty',
            title: 'Program',
            trailing: IconBox(icon: Icons.flag_outlined, small: true),
          ),
          ...children,
        ],
      ),
      builder: (context, p, reload) => [
        Text(p.name, style: AppText.heading1.copyWith(fontSize: 26)),
        const SizedBox(height: AppSpacing.md),
        GlassCard(
          child: Column(
            children: keyValueRows({
              'Platform': platforms[p.platform]!,
              'Automated scanning': p.automation ? 'Allowed' : 'Not allowed',
              'Speed limit': '${countLabel(p.maxRps, 'request')} per second',
              if (p.headerName.isNotEmpty) p.headerName: p.headerValue,
            }),
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        if (p.automation)
          GradientButton(
            label: 'New assessment',
            icon: Icons.radar,
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => NewAssessmentScreen(showBack: true, program: p),
              ),
            ),
          )
        else
          Text(
            'This program does not allow automated scanning, so ReconX does '
            'not start assessments for it.',
            style: AppText.body,
          ),
        const SectionHeader('Scope check'),
        _ScopeCheck(programId: p.id),
        SectionHeader('In scope', trailing: '${p.inScope.length}'),
        GlassCard(child: MonoText(p.inScope.join('\n'))),
        if (p.outOfScope.isNotEmpty) ...[
          SectionHeader('Out of scope', trailing: '${p.outOfScope.length}'),
          GlassCard(
            child: MonoText(p.outOfScope.join('\n'), color: AppColors.amber),
          ),
        ],
        const SizedBox(height: AppSpacing.lg),
        GhostButton(
          label: 'Copy link to the rules',
          icon: Icons.link_rounded,
          onPressed: () => copyText(context, p.policyUrl, 'Link copied.'),
        ),
        const SizedBox(height: AppSpacing.sm),
        GhostButton(
          label: 'Edit program',
          icon: Icons.edit_outlined,
          onPressed: () async {
            await Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => ProgramFormScreen(program: p),
              ),
            );
            await reload();
          },
        ),
        const SizedBox(height: AppSpacing.sm),
        GhostButton(
          label: 'Remove program',
          icon: Icons.delete_outline_rounded,
          danger: true,
          onPressed: () => _delete(context, p),
        ),
      ],
    );
  }
}

/// "May I test this address?" The server answers from the saved scope.
class _ScopeCheck extends StatefulWidget {
  final String programId;

  const _ScopeCheck({required this.programId});

  @override
  State<_ScopeCheck> createState() => _ScopeCheckState();
}

class _ScopeCheckState extends State<_ScopeCheck> {
  final _address = TextEditingController();
  (bool, String)? _answer;
  bool _busy = false;

  @override
  void dispose() {
    _address.dispose();
    super.dispose();
  }

  Future<void> _check() async {
    FocusScope.of(context).unfocus();
    setState(() {
      _busy = true;
      _answer = null;
    });
    (bool, String)? answer;
    await tryAction(context, () async {
      answer = await AppStore.api.checkScope(widget.programId, _address.text);
    });
    if (!mounted) return;
    setState(() {
      _busy = false;
      _answer = answer;
    });
  }

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          GlassInput(
            hint: 'https://app.example.com/login',
            icon: Icons.travel_explore_rounded,
            controller: _address,
            keyboardType: TextInputType.url,
          ),
          if (_answer case (final allowed, final reason)?) ...[
            const SizedBox(height: AppSpacing.md),
            Semantics(
              liveRegion: true,
              child: Row(
                children: [
                  Icon(
                    allowed ? Icons.check_circle : Icons.block_rounded,
                    size: 20,
                    color: allowed ? AppColors.mint : AppColors.red,
                  ),
                  const SizedBox(width: 10),
                  Expanded(child: Text(reason, style: AppText.body)),
                ],
              ),
            ),
          ],
          const SizedBox(height: AppSpacing.md),
          GhostButton(
            label: 'Check address',
            icon: Icons.rule_rounded,
            onPressed: _busy ? null : _check,
          ),
        ],
      ),
    );
  }
}

/// Adds a program or changes an existing one.
class ProgramFormScreen extends StatefulWidget {
  final Program? program;

  const ProgramFormScreen({super.key, this.program});

  @override
  State<ProgramFormScreen> createState() => _ProgramFormScreenState();
}

class _ProgramFormScreenState extends State<ProgramFormScreen> {
  final _formKey = GlobalKey<FormState>();
  late final Program? _old = widget.program;
  late final _name = TextEditingController(text: _old?.name);
  late final _policy = TextEditingController(text: _old?.policyUrl);
  late final _inScope = TextEditingController(text: _old?.inScope.join('\n'));
  late final _outOfScope = TextEditingController(
    text: _old?.outOfScope.join('\n'),
  );
  late final _headerName = TextEditingController(text: _old?.headerName);
  late final _headerValue = TextEditingController(text: _old?.headerValue);
  late String _platform = _old?.platform ?? 'bugcrowd';
  late bool _automation = _old?.automation ?? false;
  late int _speed = _old?.maxRps ?? 3;
  bool _confirmed = false;
  bool _busy = false;

  @override
  void dispose() {
    for (final c in [
      _name,
      _policy,
      _inScope,
      _outOfScope,
      _headerName,
      _headerValue,
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  static List<String> _lines(TextEditingController c) => [
    for (final line in c.text.split('\n'))
      if (line.trim().isNotEmpty) line.trim(),
  ];

  Future<void> _save() async {
    FocusScope.of(context).unfocus();
    if (!_formKey.currentState!.validate()) {
      showMessage(context, 'Please fix the highlighted fields.');
      return;
    }
    if (!_confirmed) {
      showMessage(context, 'Confirm that you have read the program rules.');
      return;
    }
    setState(() => _busy = true);
    final ok = await tryAction(
      context,
      () => AppStore.api.saveProgram(
        Program(
          id: _old?.id ?? '',
          name: _name.text.trim(),
          platform: _platform,
          policyUrl: _policy.text.trim(),
          inScope: _lines(_inScope),
          outOfScope: _lines(_outOfScope),
          automation: _automation,
          maxRps: _speed,
          headerName: _headerName.text.trim(),
          headerValue: _headerValue.text.trim(),
        ),
      ),
    );
    if (!mounted) return;
    setState(() => _busy = false);
    if (!ok) return;
    showMessage(context, 'Program saved.');
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    const gap = SizedBox(height: AppSpacing.md);
    return ScreenBody(
      standalone: true,
      children: [
        ScreenHeader(
          showBack: true,
          eyebrow: 'Bug bounty',
          title: _old == null ? 'Add program' : 'Edit program',
          trailing: const IconBox(icon: Icons.flag_outlined, small: true),
        ),
        Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ChoiceBadges(
                options: platforms,
                value: _platform,
                onChanged: (v) => setState(() => _platform = v),
              ),
              gap,
              GlassInput(
                label: 'Program name',
                hint: '',
                icon: Icons.flag_outlined,
                controller: _name,
                mono: false,
                validator: (v) => Validators.required(v, 'Name'),
              ),
              gap,
              GlassInput(
                label: 'Link to the program rules',
                hint: 'https://',
                icon: Icons.gavel_rounded,
                controller: _policy,
                keyboardType: TextInputType.url,
                validator: Validators.webAddress,
              ),
              gap,
              GlassInput(
                label: 'In scope, one per line',
                hint: '*.example.com\napp.example.com/shop',
                icon: Icons.check_circle_outline,
                controller: _inScope,
                keyboardType: TextInputType.multiline,
                lines: 4,
                validator: (v) => Validators.required(v, 'Scope'),
              ),
              gap,
              GlassInput(
                label: 'Out of scope, one per line',
                hint: 'blog.example.com',
                icon: Icons.block_rounded,
                controller: _outOfScope,
                keyboardType: TextInputType.multiline,
                lines: 3,
              ),
            ],
          ),
        ),
        const SectionHeader('Rules of the program'),
        GlassCard(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              ModuleRow(
                icon: Icons.smart_toy_outlined,
                title: 'Automated scanning',
                subtitle: 'Turn on only if the rules allow it',
                trailing: GlowToggle(
                  value: _automation,
                  onChanged: (v) => setState(() => _automation = v),
                ),
              ),
              ModuleRow(
                icon: Icons.speed_rounded,
                title: 'Requests per second',
                subtitle: 'At most $_speed',
                showDivider: false,
                trailing: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    IconButton(
                      tooltip: 'Slower',
                      onPressed: _speed > 1
                          ? () => setState(() => _speed--)
                          : null,
                      icon: const Icon(Icons.remove_rounded, size: 20),
                    ),
                    IconButton(
                      tooltip: 'Faster',
                      onPressed: _speed < 10
                          ? () => setState(() => _speed++)
                          : null,
                      icon: const Icon(Icons.add_rounded, size: 20),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SectionHeader('Identification', trailing: 'Optional'),
        Text(
          'Some programs ask researchers to mark their traffic with a header.',
          style: AppText.body,
        ),
        gap,
        GlassInput(
          label: 'Header name',
          hint: 'X-Bug-Bounty',
          icon: Icons.label_outline_rounded,
          controller: _headerName,
        ),
        gap,
        GlassInput(
          label: 'Header value',
          hint: 'your user name on the platform',
          icon: Icons.badge_outlined,
          controller: _headerValue,
        ),
        const SizedBox(height: AppSpacing.lg),
        GlassCard(
          child: ConsentCheck(
            value: _confirmed,
            onChanged: (v) => setState(() => _confirmed = v),
            boldText: 'I have read the program rules.',
            text: 'The scope above matches them, and I will follow them.',
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        GradientButton(
          label: 'Save program',
          icon: Icons.check_rounded,
          loading: _busy,
          onPressed: _save,
        ),
      ],
    );
  }
}
