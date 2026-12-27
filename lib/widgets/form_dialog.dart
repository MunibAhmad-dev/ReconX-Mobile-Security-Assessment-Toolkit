import 'package:flutter/material.dart';

import '../services/api_client.dart';
import '../theme/app_theme.dart';
import 'glass_input.dart';
import 'load_state.dart';

class DialogField {
  final String label;
  final IconData icon;
  final String? Function(String?) validator;
  final bool secret;
  final TextInputType keyboardType;
  final Iterable<String>? autofillHints;
  final String initial;
  final int lines;

  const DialogField(
    this.label,
    this.icon,
    this.validator, {
    this.secret = false,
    this.keyboardType = TextInputType.text,
    this.autofillHints,
    this.initial = '',
    this.lines = 1,
  });
}

/// A small form in a dialog: checks the fields, runs [onSubmit], and stays open
/// with the server's message if that fails. Returns true when it worked.
Future<bool> showFormDialog(
  BuildContext context, {
  required String title,
  required String text,
  required List<DialogField> fields,
  required String action,
  required Future<void> Function(List<String> values) onSubmit,
  bool danger = false,
}) async =>
    await showDialog<bool>(
      context: context,
      builder: (_) =>
          _FormDialog(title, text, fields, action, onSubmit, danger),
    ) ??
    false;

class _FormDialog extends StatefulWidget {
  final String title;
  final String text;
  final List<DialogField> fields;
  final String action;
  final Future<void> Function(List<String>) onSubmit;
  final bool danger;

  const _FormDialog(
    this.title,
    this.text,
    this.fields,
    this.action,
    this.onSubmit,
    this.danger,
  );

  @override
  State<_FormDialog> createState() => _FormDialogState();
}

class _FormDialogState extends State<_FormDialog> {
  final _formKey = GlobalKey<FormState>();
  late final _values = [
    for (final f in widget.fields) TextEditingController(text: f.initial),
  ];
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final c in _values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy || !_formKey.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.onSubmit([for (final c in _values) c.text]);
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = e.message;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      backgroundColor: AppColors.surface2,
      scrollable: true,
      title: Text(widget.title, style: AppText.heading3),
      content: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(widget.text, style: AppText.body),
            for (final (i, f) in widget.fields.indexed) ...[
              const SizedBox(height: AppSpacing.md),
              GlassInput(
                label: f.label,
                hint: '',
                icon: f.icon,
                controller: _values[i],
                obscureText: f.secret,
                keyboardType: f.keyboardType,
                autofillHints: f.autofillHints,
                lines: f.lines,
                validator: f.validator,
              ),
            ],
            if (_error != null) ...[
              const SizedBox(height: AppSpacing.md),
              ErrorNote(_error!),
            ],
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: _busy ? null : () => Navigator.of(context).pop(false),
          child: const Text('Cancel'),
        ),
        TextButton(
          onPressed: _busy ? null : _submit,
          child: Text(
            _busy ? 'Please wait…' : widget.action,
            style: widget.danger ? const TextStyle(color: AppColors.red) : null,
          ),
        ),
      ],
    );
  }
}

/// Shows something the server reveals only once, with a copy button.
Future<void> showOnce(
  BuildContext context, {
  required String title,
  required String text,
  required String value,
}) => showDialog<void>(
  context: context,
  barrierDismissible: false,
  builder: (context) => AlertDialog(
    backgroundColor: AppColors.surface2,
    scrollable: true,
    title: Text(title, style: AppText.heading3),
    content: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(text, style: AppText.body),
        const SizedBox(height: AppSpacing.md),
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: const Color(0x47000000),
            borderRadius: BorderRadius.circular(AppRadius.field),
          ),
          child: SelectableText(value, style: AppText.mono),
        ),
      ],
    ),
    actions: [
      TextButton(
        onPressed: () => copyText(context, value, 'Copied.'),
        child: const Text('Copy'),
      ),
      TextButton(
        onPressed: () => Navigator.of(context).pop(),
        child: const Text('I saved it'),
      ),
    ],
  ),
);
