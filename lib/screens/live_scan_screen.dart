import 'dart:async';

import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/models.dart';
import '../services/api_client.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/list_item_card.dart';
import '../widgets/load_state.dart';
import '../widgets/progress.dart';
import '../widgets/radar.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';
import 'results_screen.dart';

/// 05 · Live scan. The scan runs on the server; this screen follows it through
/// an event stream. Leaving the screen does not stop the scan.
class LiveScanScreen extends StatefulWidget {
  final Assessment assessment;

  const LiveScanScreen({super.key, required this.assessment});

  @override
  State<LiveScanScreen> createState() => _LiveScanScreenState();
}

class _LiveScanScreenState extends State<LiveScanScreen> {
  late Assessment _scan = widget.assessment;
  ScanProgress _state = const ScanProgress();
  StreamSubscription<ScanProgress>? _live;
  String? _error;
  bool _stopping = false;

  @override
  void initState() {
    super.initState();
    _follow();
  }

  void _follow() {
    _live = AppStore.api
        .watch(_scan.id)
        .listen(
          (state) => setState(() => _state = state),
          onDone: _finish,
          onError: _fail,
          cancelOnError: true,
        );
  }

  void _fail(Object e) {
    if (!mounted) return;
    setState(
      () => _error = e is ApiException ? e.message : 'Something went wrong.',
    );
  }

  /// The stream ended, so load the final result.
  Future<void> _finish() async {
    try {
      final details = await AppStore.api.details(_scan.id);
      if (!mounted) return;
      setState(() {
        _scan = details.assessment;
        if (details.progress.steps.isNotEmpty) _state = details.progress;
      });
      AppStore.refresh();
      if (_scan.isComplete) {
        showMessage(context, 'Assessment ${_scan.number} saved to history.');
      }
    } on ApiException catch (e) {
      _fail(e);
    }
  }

  void _retry() {
    setState(() => _error = null);
    _live?.cancel();
    _follow();
  }

  @override
  void dispose() {
    _live?.cancel();
    super.dispose();
  }

  Future<void> _stop() async {
    setState(() => _stopping = true);
    final messenger = ScaffoldMessenger.of(context);
    final navigator = Navigator.of(context);
    final ok = await tryAction(context, () => AppStore.api.stopScan(_scan.id));
    AppStore.refresh();
    if (!mounted) return;
    if (!ok) return setState(() => _stopping = false);
    navigator.pop();
    messenger.showSnackBar(
      const SnackBar(
        content: Text('Assessment stopped. No further requests sent.'),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final running = _scan.isRunning;
    final (title, badge) = running
        ? (
            'Scanning target',
            const SeverityBadge('● Live', severity: Severity.live),
          )
        : _scan.isComplete
        ? (
            'Scan complete',
            const SeverityBadge('Complete', severity: Severity.pass),
          )
        : (
            'Scan ended',
            SeverityBadge(_scan.status, severity: Severity.critical),
          );

    return ScreenBody(
      standalone: true,
      children: [
        ScreenHeader(
          showBack: true,
          eyebrow: running ? 'In progress' : 'Finished',
          title: title,
          // A new key, so the LIVE pulse stops when the scan ends.
          trailing: KeyedSubtree(key: ValueKey(title), child: badge),
        ),
        MonoText('${_scan.domain} · ${_scan.number}', color: AppColors.text3),
        const SizedBox(height: AppSpacing.lg),
        const Center(child: RadarView(size: 180, icon: Icons.radar)),
        const SizedBox(height: AppSpacing.xl),

        Row(
          children: [
            Expanded(
              child: Text(
                'ASSESSMENT PROGRESS',
                style: AppText.eyebrow.copyWith(
                  color: AppColors.text2,
                  letterSpacing: 1,
                ),
              ),
            ),
            MonoText(
              '${(_state.progress * 100).round()}%',
              size: 14,
              color: AppColors.cyan,
            ),
          ],
        ),
        const SizedBox(height: 8),
        TweenAnimationBuilder<double>(
          tween: Tween(end: _state.progress),
          duration: const Duration(milliseconds: 450),
          curve: Curves.easeOut,
          builder: (context, v, _) =>
              GradientProgressBar(value: v, animate: false),
        ),
        const SizedBox(height: AppSpacing.xl),

        if (_error != null) ...[
          ErrorNote(_error!, onRetry: _retry),
          const SizedBox(height: AppSpacing.md),
        ],
        if (!running && !_scan.isComplete) ...[
          ErrorNote(_scan.error ?? 'The assessment did not finish.'),
          const SizedBox(height: AppSpacing.md),
        ],

        for (final step in _state.steps) ...[
          StepRow(step: step),
          const SizedBox(height: AppSpacing.sm),
        ],

        if (_state.log.isNotEmpty) ...[
          const SectionHeader('Live activity', trailing: 'Event log'),
          LogBox(entries: _state.log, running: running),
          const SizedBox(height: AppSpacing.lg),
        ],

        if (running)
          GhostButton(
            label: _stopping ? 'Stopping…' : 'Stop assessment',
            icon: Icons.stop_rounded,
            danger: true,
            onPressed: _stopping ? null : _stop,
          )
        else ...[
          if (_scan.isComplete) ...[
            GradientButton(
              label: 'View results',
              icon: Icons.arrow_forward_rounded,
              onPressed: () => Navigator.of(context).pushReplacement(
                MaterialPageRoute(
                  builder: (_) => ResultsScreen(assessment: _scan),
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
          ],
          GhostButton(
            label: 'Back to configuration',
            icon: Icons.arrow_back_rounded,
            onPressed: () => Navigator.of(context).pop(),
          ),
        ],
      ],
    );
  }
}

/// One scan module with its state and duration.
class StepRow extends StatelessWidget {
  final ScanStep step;

  const StepRow({super.key, required this.step});

  @override
  Widget build(BuildContext context) {
    final ms = step.milliseconds ?? 0;
    final time = ms < 1000 ? '$ms ms' : '${(ms / 1000).toStringAsFixed(1)} s';
    final (badge, subtitle) = switch (step.status) {
      'done' => (
        const SeverityBadge('✓', severity: Severity.pass),
        'Completed · $time',
      ),
      'running' => (
        const SeverityBadge('•••', severity: Severity.low),
        'Running…',
      ),
      'failed' => (
        const SeverityBadge('!', severity: Severity.high),
        step.note ?? 'Could not be completed',
      ),
      _ => (const SeverityBadge('—', severity: Severity.neutral), 'Queued'),
    };

    return ListItemCard(
      leading: SizedBox(width: 44, child: Center(child: badge)),
      title: step.title,
      subtitle: subtitle,
      dimmed: step.status == 'queued',
    );
  }
}

/// Terminal-style list of what the scanner did.
class LogBox extends StatelessWidget {
  final List<LogEntry> entries;
  final bool running;

  const LogBox({super.key, required this.entries, this.running = false});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: const Color(0x47000000),
        borderRadius: BorderRadius.circular(AppRadius.field),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (final (i, e) in entries.indexed)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 3),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  MonoText(_time(e.at), size: 11, color: AppColors.text3),
                  const SizedBox(width: 8),
                  // The newest line is still in progress while the scan runs.
                  _icon(e, running && i == entries.length - 1),
                  const SizedBox(width: 8),
                  Expanded(
                    child: MonoText(
                      e.message,
                      size: 11,
                      color: e.isError ? AppColors.amber : AppColors.text2,
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }

  static Widget _icon(LogEntry e, bool current) => current
      ? const Icon(Icons.chevron_right_rounded, size: 14, color: AppColors.cyan)
      : e.isError
      ? const Icon(
          Icons.priority_high_rounded,
          size: 14,
          color: AppColors.amber,
        )
      : const Icon(Icons.check_rounded, size: 14, color: AppColors.mint);

  static String _time(DateTime at) {
    final t = at.toLocal();
    String two(int n) => n.toString().padLeft(2, '0');
    return '${two(t.hour)}:${two(t.minute)}:${two(t.second)}';
  }
}
