import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../data/app_store.dart';
import '../data/models.dart';
import '../screens/plan_screen.dart';
import '../services/api_client.dart';
import '../theme/app_theme.dart';
import 'common.dart';
import 'empty_state.dart';
import 'motion.dart';

/// Red note with an icon: a failed sign-in, or outdated data on a screen.
class ErrorNote extends StatelessWidget {
  final String message;
  final IconData icon;
  final VoidCallback? onRetry;

  const ErrorNote(
    this.message, {
    super.key,
    this.icon = Icons.error_outline,
    this.onRetry,
  });

  static const _color = Color(0xFFF87171);

  @override
  Widget build(BuildContext context) {
    return Semantics(
      liveRegion: true,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
        decoration: BoxDecoration(
          color: const Color(0x1AEF4444),
          borderRadius: BorderRadius.circular(AppRadius.field),
          border: Border.all(color: const Color(0x4DEF4444)),
        ),
        child: Row(
          children: [
            Icon(icon, size: 18, color: _color),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                message,
                style: AppText.itemSub.copyWith(color: _color, height: 1.4),
              ),
            ),
            if (onRetry != null)
              TextButton(onPressed: onRetry, child: const Text('Retry')),
          ],
        ),
      ),
    );
  }
}

/// Grey shimmering cards shown while a list loads.
class Skeleton extends StatelessWidget {
  final int rows;
  final double height;

  const Skeleton({super.key, this.rows = 3, this.height = 72});

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(AppRadius.item);
    return Semantics(
      label: 'Loading',
      child: Column(
        children: [
          for (var i = 0; i < rows; i++)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.sm),
              child: Shimmer(
                borderRadius: radius,
                child: Container(
                  height: height,
                  decoration: BoxDecoration(
                    color: const Color(0x0DFFFFFF),
                    borderRadius: radius,
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// Full message with a retry button, used when nothing could be loaded.
class LoadFailed extends StatelessWidget {
  final String message;
  final VoidCallback onRetry;

  const LoadFailed({super.key, required this.message, required this.onRetry});

  @override
  Widget build(BuildContext context) => EmptyState(
    icon: Icons.cloud_off_rounded,
    title: 'Could not load',
    message: message,
    actionLabel: 'Try again',
    actionIcon: Icons.refresh_rounded,
    onAction: onRetry,
  );
}

/// Rebuilds when the saved assessments change.
///
/// [notice] is what to show about loading: a skeleton, an error, or null.
/// [ready] is false while there is nothing to show yet, so screens do not claim
/// the history is empty before it has loaded.
class AssessmentsBuilder extends StatelessWidget {
  final Widget Function(
    BuildContext context,
    List<Assessment> items,
    Widget? notice,
    bool ready,
  )
  builder;

  const AssessmentsBuilder({super.key, required this.builder});

  static void _retry() {
    AppStore.loading.value = true;
    AppStore.refresh();
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: Listenable.merge([
        AppStore.assessments,
        AppStore.dashboard,
        AppStore.loading,
        AppStore.loadError,
        AppStore.user,
      ]),
      builder: (context, _) {
        final items = AppStore.assessments.value;
        final error = AppStore.loadError.value;
        final loading = AppStore.loading.value;
        final Widget? notice;
        if (items.isEmpty && loading) {
          notice = const Skeleton();
        } else if (error == null) {
          notice = null;
        } else if (items.isEmpty) {
          notice = LoadFailed(message: error, onRetry: _retry);
        } else {
          notice = ErrorNote(
            error,
            icon: Icons.cloud_off_rounded,
            onRetry: _retry,
          );
        }
        return builder(
          context,
          items,
          notice,
          items.isNotEmpty || notice == null,
        );
      },
    );
  }
}

/// Loads something once and shows a skeleton, an error with retry, or the
/// result. The request starts in initState, never in build().
class Loader<T> extends StatefulWidget {
  final Future<T> Function() load;
  final List<Widget> Function(
    BuildContext context,
    T data,
    Future<void> Function() reload,
  )
  builder;

  /// Wraps the content, e.g. in a ScreenBody.
  final Widget Function(
    BuildContext context,
    List<Widget> children,
    Future<void> Function() reload,
  )
  layout;

  const Loader({
    super.key,
    required this.load,
    required this.builder,
    required this.layout,
  });

  @override
  State<Loader<T>> createState() => _LoaderState<T>();
}

class _LoaderState<T> extends State<Loader<T>> {
  T? _data;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    if (_error != null) setState(() => _error = null);
    try {
      final data = await widget.load();
      if (mounted) setState(() => _data = data);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final data = _data;
    return widget.layout(context, [
      if (data != null) ...[
        if (_error != null) ...[
          ErrorNote(_error!, onRetry: _load),
          const SizedBox(height: AppSpacing.md),
        ],
        ...widget.builder(context, data, _load),
      ] else if (_error != null)
        LoadFailed(message: _error!, onRetry: _load)
      else
        const Skeleton(rows: 4, height: 92),
    ], _load);
  }
}

/// Shows a failed request. A plan limit also offers the way to the plans.
Future<void> showApiError(BuildContext context, ApiException e) async {
  if (e.code != 'plan_limit') return showMessage(context, e.message);
  final go = await showDialog<bool>(
    context: context,
    builder: (context) => AlertDialog(
      backgroundColor: AppColors.surface2,
      title: Text('Plan limit reached', style: AppText.heading3),
      content: Text(e.message, style: AppText.body),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(false),
          child: const Text('Not now'),
        ),
        TextButton(
          onPressed: () => Navigator.of(context).pop(true),
          child: const Text('See plans'),
        ),
      ],
    ),
  );
  if (go == true && context.mounted) openPlans(context);
}

/// Runs an action and shows its error, if any. Returns whether it worked.
Future<bool> tryAction(
  BuildContext context,
  Future<void> Function() action,
) async {
  try {
    await action();
    return true;
  } on ApiException catch (e) {
    if (context.mounted) await showApiError(context, e);
    return false;
  } on PlatformException {
    // Clipboard or share sheet not available.
    if (context.mounted) {
      showMessage(context, 'This device refused the action.');
    }
    return false;
  }
}

/// Copies [text] and shows [done]. If the device does not allow copying, the
/// text is shown instead, so it can be selected by hand.
Future<void> copyText(BuildContext context, String text, String done) async {
  try {
    await Clipboard.setData(ClipboardData(text: text));
    if (context.mounted) showMessage(context, done);
  } on PlatformException {
    if (!context.mounted) return;
    await showDialog<void>(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: AppColors.surface2,
        title: Text('Copy this text', style: AppText.heading3),
        content: SelectableText(text, style: AppText.mono),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }
}
