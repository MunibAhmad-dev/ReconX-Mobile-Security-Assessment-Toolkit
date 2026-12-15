import 'dart:async';

import 'package:flutter/material.dart';

import '../data/app_store.dart';
import '../data/sample_data.dart';
import '../theme/app_theme.dart';
import '../widgets/buttons.dart';
import '../widgets/common.dart';
import '../widgets/list_item_card.dart';
import '../widgets/progress.dart';
import '../widgets/radar.dart';
import '../widgets/screen_body.dart';
import '../widgets/severity_badge.dart';
import 'results_screen.dart';

/// 05 · Live scan progress.
///
/// Weeks 12–13: progress is SIMULATED with a timer and sample data —
/// no network requests are sent. Real scanning arrives in Week 14.
/// Only the steps for the modules selected on the form are shown.
class LiveScanScreen extends StatefulWidget {
  final String target;

  /// Titles of the enabled modules (see SampleData.modules).
  final Set<String> modules;

  const LiveScanScreen({
    super.key,
    required this.target,
    required this.modules,
  });

  @override
  State<LiveScanScreen> createState() => _LiveScanScreenState();
}

class _LiveScanScreenState extends State<LiveScanScreen> {
  final String _assessmentId = AppStore.nextAssessmentId();
  double _progress = 0;
  Timer? _timer;
  Assessment? _saved;

  bool get _complete => _progress >= 1;

  late final List<ScanStep> _steps = SampleData.scanSteps
      .where((s) => widget.modules.contains(s.module))
      .toList();

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(milliseconds: 90), (t) {
      setState(() => _progress = (_progress + 0.012).clamp(0, 1));
      if (_complete) {
        t.cancel();
        _saveResult();
      }
    });
  }

  /// Saves the finished assessment to history (Week 14: Firestore write).
  void _saveResult() {
    final now = DateTime.now();
    final hour = now.hour % 12 == 0 ? 12 : now.hour % 12;
    final time =
        '$hour:${now.minute.toString().padLeft(2, '0')} ${now.hour < 12 ? 'AM' : 'PM'}';
    _saved = Assessment(
      id: _assessmentId,
      domain: widget.target,
      day: '${now.day}',
      when: 'Today · $time',
      score: 82,
      badgeLabel: '1 HIGH',
      badgeSeverity: Severity.high,
    );
    AppStore.addAssessment(_saved!);
    showPrototypeMessage(
      context,
      'Assessment $_assessmentId saved to history.',
    );
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  void _stop() {
    _timer?.cancel();
    final messenger = ScaffoldMessenger.of(context);
    Navigator.of(context).pop();
    messenger.showSnackBar(
      const SnackBar(
        content: Text('Assessment stopped. No further requests sent.'),
      ),
    );
  }

  void _openResults() {
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(builder: (_) => ResultsScreen(assessment: _saved!)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final steps = _steps;
    final log = SampleData.scanLog
        .where(
          (e) =>
              e.at <= _progress &&
              (e.module == null || widget.modules.contains(e.module)),
        )
        .toList();

    return ScreenBody(
      standalone: true,
      children: [
        ScreenHeader(
          eyebrow: _complete ? 'Finished' : 'In progress',
          title: _complete ? 'Scan complete' : 'Scanning target',
          trailing: _complete
              ? const SeverityBadge('Complete', severity: Severity.pass)
              : const SeverityBadge('● Live', severity: Severity.live),
        ),
        MonoText('${widget.target} · $_assessmentId', color: AppColors.text3),
        const SizedBox(height: AppSpacing.lg),
        const Center(child: RadarView(size: 180, icon: Icons.radar)),
        const SizedBox(height: AppSpacing.xl),

        // Progress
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
              '${(_progress * 100).round()}%',
              size: 14,
              color: AppColors.cyan,
            ),
          ],
        ),
        const SizedBox(height: 8),
        GradientProgressBar(value: _progress, animate: false),
        const SizedBox(height: AppSpacing.xl),

        // Steps
        for (var i = 0; i < steps.length; i++) ...[
          _StepRow(
            step: steps[i],
            status: steps[i].statusAt(_progress, i, steps.length),
          ),
          const SizedBox(height: AppSpacing.sm),
        ],

        const SectionHeader('Live activity', trailing: 'Event log'),
        _LogBox(entries: log, running: !_complete),
        const SizedBox(height: AppSpacing.lg),

        if (_complete) ...[
          GradientButton(
            label: 'View results',
            icon: Icons.arrow_forward_rounded,
            onPressed: _openResults,
          ),
          const SizedBox(height: AppSpacing.sm),
          GhostButton(
            label: 'Back to configuration',
            icon: Icons.arrow_back_rounded,
            onPressed: () => Navigator.of(context).pop(),
          ),
        ] else
          GhostButton(
            label: 'Stop assessment',
            icon: Icons.stop_rounded,
            danger: true,
            onPressed: _stop,
          ),
      ],
    );
  }
}

class _StepRow extends StatelessWidget {
  final ScanStep step;
  final StepStatus status;

  const _StepRow({required this.step, required this.status});

  @override
  Widget build(BuildContext context) {
    final (badge, subtitle) = switch (status) {
      StepStatus.done => (
        const SeverityBadge('✓', severity: Severity.pass),
        'Completed · ${step.doneTime}',
      ),
      StepStatus.running => (
        const SeverityBadge('•••', severity: Severity.low),
        step.runningText,
      ),
      StepStatus.queued => (
        const SeverityBadge('—', severity: Severity.neutral),
        step.queuedText,
      ),
    };

    return ListItemCard(
      leading: SizedBox(width: 44, child: Center(child: badge)),
      title: step.title,
      subtitle: subtitle,
      dimmed: status == StepStatus.queued,
    );
  }
}

class _LogBox extends StatelessWidget {
  final List<LogEntry> entries;
  final bool running;

  const _LogBox({required this.entries, required this.running});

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
          for (var i = 0; i < entries.length; i++)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 3),
              child: Text.rich(
                TextSpan(
                  children: [
                    TextSpan(
                      text: '${entries[i].time}  ',
                      style: const TextStyle(color: AppColors.text3),
                    ),
                    // The newest line is still "in progress" while the scan runs.
                    WidgetSpan(
                      alignment: PlaceholderAlignment.middle,
                      child: Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: (running && i == entries.length - 1)
                            ? const Icon(
                                Icons.chevron_right_rounded,
                                size: 14,
                                color: AppColors.cyan,
                              )
                            : const Icon(
                                Icons.check_rounded,
                                size: 14,
                                color: AppColors.mint,
                              ),
                      ),
                    ),
                    TextSpan(text: entries[i].message),
                  ],
                ),
                style: AppText.mono.copyWith(
                  fontSize: 11,
                  color: const Color(0xFF9AA3B2),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
