import 'package:flutter/foundation.dart';

import 'sample_data.dart';

/// Simple in-memory app state shared by all screens.
///
/// Each value is a [ValueNotifier]; screens rebuild with
/// `ValueListenableBuilder` when it changes. Nothing is saved to disk.
///
/// Week 14: these methods become Firebase calls (Auth + Firestore). Screens
/// keep calling the same methods, so the UI code does not need to change.
class AppStore {
  AppStore._();

  /// Signed-in user, or null when signed out.
  static final user = ValueNotifier<UserProfile?>(null);

  /// Saved assessments, newest first. Week 14: Firestore read.
  static final assessments = ValueNotifier<List<Assessment>>(
    List.of(SampleData.assessments),
  );

  /// "Motion effects" setting — turns the radar animations on/off.
  static final motionEnabled = ValueNotifier<bool>(true);

  /// IDs of findings the user marked as reviewed.
  static final reviewedFindings = ValueNotifier<Set<String>>({});

  // ── Auth (Week 14: FirebaseAuth) ───────────────────────────
  static void signIn({required String email, String? name}) {
    user.value = UserProfile(
      name: (name == null || name.trim().isEmpty)
          ? SampleData.defaultUser.name
          : name.trim(),
      email: email.trim(),
      organization: SampleData.defaultUser.organization,
    );
  }

  static void signOut() => user.value = null;

  static void updateProfile(UserProfile profile) => user.value = profile;

  // ── Assessments (Week 14: Firestore write / delete) ────────
  static void addAssessment(Assessment a) =>
      assessments.value = [a, ...assessments.value];

  static void clearHistory() => assessments.value = [];

  static String nextAssessmentId() {
    var max = 248;
    for (final a in assessments.value) {
      final n = int.tryParse(a.id.replaceAll(RegExp(r'[^0-9]'), '')) ?? 0;
      if (n > max) max = n;
    }
    return 'RX-${(max + 1).toString().padLeft(4, '0')}';
  }

  /// Reviewed state is stored per assessment, so reviewing F-02 in one
  /// assessment does not mark it in another.
  static String reviewKey(String assessmentId, String findingId) =>
      '$assessmentId/$findingId';

  static void toggleReviewed(String key) {
    final next = Set.of(reviewedFindings.value);
    next.contains(key) ? next.remove(key) : next.add(key);
    reviewedFindings.value = next;
  }

  /// Restores the starting sample state (used by widget tests).
  static void reset() {
    user.value = null;
    assessments.value = List.of(SampleData.assessments);
    motionEnabled.value = true;
    reviewedFindings.value = {};
  }
}
