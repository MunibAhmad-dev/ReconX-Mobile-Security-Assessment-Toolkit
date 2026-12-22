import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/models.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/empty_state.dart';
import '../widgets/glass_card.dart';
import '../widgets/glass_input.dart';
import '../widgets/list_item_card.dart';
import '../widgets/load_state.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';

/// Compare two saved assessments: pick a baseline and a newer scan,
/// then see the score change plus new and resolved findings.
class CompareScreen extends StatefulWidget {
  const CompareScreen({super.key});

  @override
  State<CompareScreen> createState() => _CompareScreenState();
}

class _CompareScreenState extends State<CompareScreen> {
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

  // Ids, not objects: the list is replaced whenever it is refreshed.
  String? _baseline;
  String? _latest;
  Comparison? _result;
  bool _comparing = false;

  Future<void> _compare() async {
    if (!_validate()) return;
    setState(() => _comparing = true);
    Comparison? result;
    await tryAction(
      context,
      () async => result = await AppStore.api.compare(_baseline!, _latest!),
    );
    if (!mounted) return;
    setState(() {
      _comparing = false;
      _result = result;
    });
  }

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<List<Assessment>>(
      valueListenable: AppStore.assessments,
      builder: (context, all, _) {
        final items = all.where((a) => a.isComplete).toList();
        return ScreenBody(
          standalone: true,
          children: [
            const ScreenHeader(
              showBack: true,
              eyebrow: 'Assessment archive',
              title: 'Compare',
            ),
            if (items.length < 2)
              EmptyState(
                icon: Icons.compare_arrows_rounded,
                title: 'Not enough assessments',
                message:
                    'You need at least two saved assessments to compare. '
                    'Run another scan and come back.',
                actionLabel: 'Go back',
                actionIcon: Icons.arrow_back_rounded,
                onAction: () => Navigator.of(context).pop(),
              )
            else ...[
              Text(
                'Choose two saved assessments to see which findings are new and which were resolved.',
                style: AppText.body,
              ),
              const SizedBox(height: AppSpacing.lg),
              GlassCard(
                child: Form(
                  key: _formKey,
                  autovalidateMode: _autoValidate,
                  child: Column(
                    children: [
                      _picker(
                        label: 'Baseline (older)',
                        value: _baseline,
                        items: items,
                        onChanged: (a) => setState(() => _baseline = a),
                        validator: (a) =>
                            a == null ? 'Choose a baseline assessment' : null,
                      ),
                      const SizedBox(height: AppSpacing.md),
                      _picker(
                        label: 'Compare with (newer)',
                        value: _latest,
                        items: items,
                        onChanged: (a) => setState(() => _latest = a),
                        validator: (a) {
                          if (a == null) {
                            return 'Choose an assessment to compare';
                          }
                          if (a == _baseline) {
                            return 'Choose two different assessments';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: AppSpacing.lg),
                      GradientButton(
                        label: 'Compare selected',
                        icon: Icons.compare_arrows_rounded,
                        loading: _comparing,
                        onPressed: _compare,
                      ),
                    ],
                  ),
                ),
              ),
              if (_result != null) ..._resultSection(_result!),
            ],
          ],
        );
      },
    );
  }

  Widget _picker({
    required String label,
    required String? value,
    required List<Assessment> items,
    required ValueChanged<String?> onChanged,
    required FormFieldValidator<String> validator,
  }) {
    return DropdownButtonFormField<String>(
      // A deleted assessment can no longer be selected.
      initialValue: items.any((a) => a.id == value) ? value : null,
      isExpanded: true,
      dropdownColor: AppColors.surface2,
      borderRadius: BorderRadius.circular(AppRadius.field),
      iconEnabledColor: AppColors.cyan,
      style: AppText.mono.copyWith(color: AppColors.text, fontSize: 13),
      decoration: glassInputDecoration(
        hint: 'Select…',
        icon: Icons.history,
        label: label,
      ),
      items: [
        for (final a in items)
          DropdownMenuItem(
            value: a.id,
            child: Text(
              '${a.number} · ${a.domain} · ${a.score}',
              overflow: TextOverflow.ellipsis,
            ),
          ),
      ],
      onChanged: onChanged,
      validator: validator,
    );
  }

  List<Widget> _resultSection(Comparison c) {
    final Comparison(:base, :latest, :introduced, :resolved) = c;
    final delta = latest.score - base.score;

    return [
      const SectionHeader('Score change'),
      GlassCard(
        child: Row(
          children: [
            Expanded(child: _scoreColumn(base)),
            Column(
              children: [
                Icon(
                  delta >= 0
                      ? Icons.trending_up_rounded
                      : Icons.trending_down_rounded,
                  color: delta >= 0 ? AppColors.mint : AppColors.red,
                  size: 28,
                ),
                MonoText(
                  '${delta >= 0 ? '+' : ''}$delta',
                  size: 14,
                  color: delta >= 0 ? AppColors.mint : AppColors.red,
                ),
              ],
            ),
            Expanded(child: _scoreColumn(latest)),
          ],
        ),
      ),
      SectionHeader(
        'Newly introduced',
        trailing: countLabel(introduced.length, 'item'),
      ),
      if (introduced.isEmpty)
        _note(Icons.verified_outlined, 'No new findings — nothing got worse.')
      else
        for (final f in introduced) _findingRow(f),
      SectionHeader('Resolved', trailing: countLabel(resolved.length, 'item')),
      if (resolved.isEmpty)
        _note(
          Icons.info_outline,
          'No findings were resolved between these scans.',
        )
      else
        for (final f in resolved) _findingRow(f, resolved: true),
      if (c.unchanged.isNotEmpty) ...[
        SectionHeader(
          'Still open',
          trailing: countLabel(c.unchanged.length, 'item'),
        ),
        for (final f in c.unchanged) _findingRow(f),
      ],
      if (c.notChecked.isNotEmpty)
        Text(
          '${countLabel(c.notChecked.length, 'older finding')} could not be '
          'compared, because the newer scan did not run the same modules.',
          style: AppText.body,
        ),
    ];
  }

  Widget _scoreColumn(Assessment a) => Column(
    children: [
      MonoText(a.number, color: AppColors.text3, size: 11),
      const SizedBox(height: 4),
      Text('${a.score}', style: AppText.heading1),
      Text(a.domain, overflow: TextOverflow.ellipsis, style: AppText.itemSub),
    ],
  );

  Widget _findingRow(Finding f, {bool resolved = false}) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.sm),
    child: ListItemCard(
      leading: Icon(
        resolved ? Icons.check_circle_outline : Icons.add_circle_outline,
        color: resolved ? AppColors.mint : AppColors.amber,
      ),
      title: f.title,
      subtitle: f.affected,
      trailing: SeverityBadge(f.severity.name, severity: f.severity),
    ),
  );

  Widget _note(IconData icon, String text) => ListItemCard(
    leading: Icon(icon, color: AppColors.text3),
    title: text,
    subtitle: 'Based on the checks both scans ran',
  );
}
