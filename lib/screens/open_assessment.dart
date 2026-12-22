import 'package:flutter/material.dart';

import '../data/models.dart';
import 'live_scan_screen.dart';
import 'results_screen.dart';

/// Opens an assessment: finished ones show results; running, stopped and failed
/// ones show the scan view with its steps and error.
void openAssessment(BuildContext context, Assessment a) {
  Navigator.of(context).push(
    MaterialPageRoute(
      builder: (_) => a.isComplete
          ? ResultsScreen(assessment: a)
          : LiveScanScreen(assessment: a),
    ),
  );
}
