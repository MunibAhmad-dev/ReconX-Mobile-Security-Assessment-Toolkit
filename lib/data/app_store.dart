import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../services/api_client.dart';
import '../services/app_config.dart';
import '../services/recon_api.dart';
import 'models.dart';

/// Where the splash screen should go next.
enum StartScreen { onboarding, signIn, home }

/// App state shared by all screens.
///
/// Each value is a [ValueNotifier]; screens rebuild when it changes. The data
/// itself lives on the server: methods here call [api] and store the answer.
class AppStore {
  AppStore._();

  static ReconApi api = ReconApi(ApiClient(baseUrl: AppConfig.apiUrl));

  static final user = ValueNotifier<UserProfile?>(null);

  /// Saved assessments, newest first.
  static final assessments = ValueNotifier<List<Assessment>>(const []);
  static final dashboard = ValueNotifier<Dashboard>(const Dashboard());

  /// True until the first load after signing in has finished.
  static final loading = ValueNotifier<bool>(false);

  /// Message of the last failed load; null when everything is up to date.
  static final loadError = ValueNotifier<String?>(null);

  static final motionEnabled = ValueNotifier<bool>(true);
  static final hapticsEnabled = ValueNotifier<bool>(true);

  // ── Start-up and preferences ───────────────────────────────
  /// Reads preferences and continues the previous session if there is one.
  static Future<StartScreen> start() async {
    final prefs = await SharedPreferences.getInstance();
    motionEnabled.value = prefs.getBool('motion') ?? true;
    hapticsEnabled.value = prefs.getBool('haptics') ?? true;

    if (await api.client.hasSession) {
      try {
        await _enter(await api.restoreSession());
        return StartScreen.home;
      } on ApiException catch (e) {
        // Without a connection, open the app anyway; the screens offer a retry.
        final cached = prefs.getString('user');
        if (e.isOffline && cached != null) {
          user.value = UserProfile.fromJson(jsonDecode(cached));
          loadError.value = e.message;
          return StartScreen.home;
        }
      }
    }
    return prefs.getBool('onboarded') ?? false
        ? StartScreen.signIn
        : StartScreen.onboarding;
  }

  static Future<void> savePreference(String key, bool value) async =>
      (await SharedPreferences.getInstance()).setBool(key, value);

  static void setMotion(bool on) {
    motionEnabled.value = on;
    savePreference('motion', on);
  }

  static void setHaptics(bool on) {
    hapticsEnabled.value = on;
    savePreference('haptics', on);
  }

  // ── Account ────────────────────────────────────────────────
  /// Returns a challenge if the account also needs a second factor.
  static Future<String?> signIn(String email, String password) async {
    final (profile, challenge) = await api.signIn(email, password);
    if (profile != null) await _enter(profile);
    return challenge;
  }

  static Future<void> confirmSignIn(String challenge, String code) async =>
      _enter(await api.confirmSignIn(challenge, code));

  static Future<void> register(
    String name,
    String email,
    String password,
  ) async => _enter(await api.register(name, email, password));

  static Future<void> _enter(UserProfile profile) async {
    await _setUser(profile);
    loading.value = true;
    refresh(); // the home screen shows a loading state meanwhile
  }

  static Future<void> _setUser(UserProfile profile) async {
    user.value = profile;
    (await SharedPreferences.getInstance()).setString(
      'user',
      jsonEncode(profile.toJson()),
    );
  }

  static Future<void> updateProfile(UserProfile profile) async =>
      _setUser(await api.updateProfile(profile));

  static Future<void> verifyEmail(String code) async =>
      _setUser(await api.verifyEmail(code));

  static Future<void> acceptRules(String purpose) async =>
      _setUser(await api.acceptRules(purpose));

  static Future<void> setEmailAlerts(bool on) async =>
      _setUser(await api.setEmailAlerts(on));

  /// Reads the profile again, e.g. after two-factor was changed.
  static Future<void> reloadUser() async => _setUser(await api.me());

  static Future<void> signOut() async {
    await forgetUser();
    await api.signOut();
  }

  static Future<void> deleteAccount(String password) async {
    await api.deleteAccount(password);
    await forgetUser();
  }

  /// Removes everything about the account from this device's memory.
  static Future<void> forgetUser() async {
    user.value = null;
    assessments.value = const [];
    dashboard.value = const Dashboard();
    loading.value = false;
    loadError.value = null;
    await (await SharedPreferences.getInstance()).remove('user');
  }

  // ── Data ───────────────────────────────────────────────────
  /// Loads the assessments and dashboard again. Never throws: a failure is
  /// shown through [loadError] and the previous data stays visible.
  static Future<void> refresh() async {
    final owner = user.value?.email;
    try {
      final (list, board) = await (api.assessments(), api.dashboard()).wait;
      if (user.value?.email != owner) return; // signed out meanwhile
      assessments.value = list;
      dashboard.value = board;
      loadError.value = null;
    } on ParallelWaitError catch (e) {
      final (a, b) = e.errors as (AsyncError?, AsyncError?);
      final error = (a ?? b)?.error;
      if (user.value?.email == owner) {
        loadError.value = error is ApiException
            ? error.message
            : 'Something went wrong. Try again.';
      }
    } finally {
      if (user.value?.email == owner) loading.value = false;
    }
  }

  static Future<void> clearHistory() async {
    await api.clearHistory();
    await refresh();
  }
}
