import 'package:flutter/material.dart';

import '../data/models.dart';
import 'severity_badge.dart';

/// Row of badges of which exactly one is selected. [options] maps ids to labels.
class ChoiceBadges extends StatelessWidget {
  final Map<String, String> options;
  final String value;
  final ValueChanged<String> onChanged;

  const ChoiceBadges({
    super.key,
    required this.options,
    required this.value,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) => Wrap(
    spacing: 8,
    children: [
      for (final MapEntry(key: id, value: label) in options.entries)
        Semantics(
          button: true,
          selected: id == value,
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTap: () => onChanged(id),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: SeverityBadge(
                label,
                severity: id == value ? Severity.info : Severity.neutral,
              ),
            ),
          ),
        ),
    ],
  );
}
