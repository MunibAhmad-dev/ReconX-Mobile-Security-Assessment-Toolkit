import 'dart:async';
import 'dart:typed_data';

import '../data/models.dart';
import 'api_client.dart';

/// Every backend operation the app uses, one clearly named method each.
/// Screens never build URLs or read JSON themselves.
class ReconApi {
  final ApiClient client;

  ReconApi(this.client);

  // ── Account ────────────────────────────────────────────────
  /// Returns the user, or a challenge when a second factor is needed.
  Future<(UserProfile?, String?)> signIn(String email, String password) async {
    final json = await client.send(
      'POST',
      '/api/auth/login',
      body: {'email': email, 'password': password},
      auth: false,
    );
    if (json['twoFactorRequired'] == true) {
      return (null, json['challenge'] as String);
    }
    await client.saveSession(json);
    return (UserProfile.fromJson(json['user']), null);
  }

  /// Second step: a code from the authenticator app or a recovery code.
  Future<UserProfile> confirmSignIn(String challenge, String code) =>
      _authenticate('/api/auth/login/2fa', {
        'challenge': challenge,
        'code': code,
      });

  Future<UserProfile> register(String name, String email, String password) =>
      _authenticate('/api/auth/register', {
        'name': name,
        'email': email,
        'password': password,
      });

  Future<UserProfile> _authenticate(
    String path,
    Map<String, dynamic> body,
  ) async {
    final json = await client.send('POST', path, body: body, auth: false);
    await client.saveSession(json);
    return UserProfile.fromJson(json['user']);
  }

  /// Continues the saved session after an app restart.
  Future<UserProfile> restoreSession() async =>
      UserProfile.fromJson((await client.renewSession())['user']);

  /// Always signs out on this device, even without a connection.
  Future<void> signOut() async {
    final token = await client.readRefreshToken();
    await client.clearSession();
    if (token == null) return;
    try {
      await client.send(
        'POST',
        '/api/auth/logout',
        body: {'refreshToken': token},
        auth: false,
      );
    } on ApiException {
      // The token expires on the server by itself.
    }
  }

  Future<UserProfile> updateProfile(UserProfile profile) async {
    final json = await client.send(
      'PATCH',
      '/api/auth/me',
      body: {
        'name': profile.name,
        'email': profile.email,
        'organization': profile.organization,
      },
    );
    return UserProfile.fromJson(json['user']);
  }

  Future<void> deleteAccount(String password) async {
    await client.send('DELETE', '/api/auth/me', body: {'password': password});
    await client.clearSession();
  }

  // ── Account security ───────────────────────────────────────
  /// Returns true if a development server saved the email instead of sending it.
  Future<bool> requestPasswordReset(String email) async =>
      (await client.send(
        'POST',
        '/api/auth/forgot',
        body: {'email': email},
        auth: false,
      ))['delivery'] ==
      'outbox';

  Future<void> resetPassword(String email, String code, String password) =>
      client.send(
        'POST',
        '/api/auth/reset',
        body: {'email': email, 'code': code, 'password': password},
        auth: false,
      );

  Future<UserProfile> me() async => _user(client.send('GET', '/api/auth/me'));

  Future<bool> sendEmailCode() async =>
      (await client.send('POST', '/api/auth/verify-email/send'))['delivery'] ==
      'outbox';

  Future<UserProfile> verifyEmail(String code) => _user(
    client.send('POST', '/api/auth/verify-email', body: {'code': code}),
  );

  /// [purpose] is owner, hunter or learner.
  Future<UserProfile> acceptRules(String purpose) => _user(
    client.send(
      'PATCH',
      '/api/auth/me',
      body: {'purpose': purpose, 'rulesAccepted': true},
    ),
  );

  Future<UserProfile> setEmailAlerts(bool on) =>
      _user(client.send('PATCH', '/api/auth/me', body: {'emailAlerts': on}));

  Future<void> changePassword(String current, String password) => client.send(
    'POST',
    '/api/auth/password',
    body: {'current': current, 'password': password},
  );

  /// A new secret for an authenticator app, as text and as a QR code address.
  Future<({String secret, String url})> setupTwoFactor() async {
    final json = await client.send('POST', '/api/auth/2fa/setup');
    return (secret: json['secret'] as String, url: json['url'] as String);
  }

  /// Turns it on and returns the recovery codes, which are shown only once.
  Future<List<String>> enableTwoFactor(String code) async {
    final json = await client.send(
      'POST',
      '/api/auth/2fa/enable',
      body: {'code': code},
    );
    return (json['recoveryCodes'] as List).cast<String>();
  }

  Future<void> disableTwoFactor(String password) => client.send(
    'POST',
    '/api/auth/2fa/disable',
    body: {'password': password},
  );

  Future<List<Session>> sessions() async => _list(
    await client.send('GET', '/api/auth/sessions'),
    'sessions',
  ).map(Session.fromJson).toList();

  Future<void> endSession(String id) =>
      client.send('DELETE', '/api/auth/sessions/$id');

  Future<void> endOtherSessions() =>
      client.send('DELETE', '/api/auth/sessions');

  // ── Plan, API keys, webhooks ───────────────────────────────
  Future<PlanOverview> plan() async =>
      PlanOverview.fromJson(await client.send('GET', '/api/plan'));

  Future<List<ApiKey>> apiKeys() async => _list(
    await client.send('GET', '/api/keys'),
    'keys',
  ).map(ApiKey.fromJson).toList();

  /// Returns the full key, which the server never shows again.
  Future<String> createApiKey(String name, String scope) async => (await client
      .send('POST', '/api/keys', body: {'name': name, 'scope': scope}))['key'];

  Future<void> deleteApiKey(String id) =>
      client.send('DELETE', '/api/keys/$id');

  Future<List<Webhook>> webhooks() async => _list(
    await client.send('GET', '/api/webhooks'),
    'webhooks',
  ).map(Webhook.fromJson).toList();

  /// Returns the signing secret, which the server never shows again.
  Future<String> addWebhook(String url) async => (await client.send(
    'POST',
    '/api/webhooks',
    body: {'url': url},
  ))['webhook']['secret'];

  Future<Webhook> testWebhook(String id) async => Webhook.fromJson(
    (await client.send('POST', '/api/webhooks/$id/test'))['webhook'],
  );

  Future<void> deleteWebhook(String id) =>
      client.send('DELETE', '/api/webhooks/$id');

  // ── Assessments ────────────────────────────────────────────
  Future<List<Assessment>> assessments() async => _list(
    await client.send('GET', '/api/scans'),
    'scans',
  ).map(Assessment.fromJson).toList();

  Future<Dashboard> dashboard() async =>
      Dashboard.fromJson(await client.send('GET', '/api/dashboard'));

  /// The server refuses to start without the user's authorization.
  Future<Assessment> startScan(
    String target,
    List<String> modules, {
    required bool authorized,
    String? programId,
    String? apiSpec,
  }) async {
    final json = await client.send(
      'POST',
      '/api/scans',
      body: {
        'target': target,
        'modules': modules,
        'authorized': authorized,
        'programId': ?programId,
        'apiSpec': ?apiSpec,
      },
    );
    return Assessment.fromJson(json['scan']);
  }

  Future<AssessmentDetails> details(String id) async =>
      AssessmentDetails.fromJson(
        (await client.send('GET', '/api/scans/$id'))['scan'],
      );

  /// Live progress until the scan ends. If the connection drops, it checks the
  /// scan and reconnects; it only gives up after five failures in a row.
  Stream<ScanProgress> watch(String id) async* {
    var failures = 0;
    while (true) {
      try {
        await for (final (event, data) in client.events(
          '/api/scans/$id/events',
        )) {
          failures = 0;
          if (event == 'end') return;
          if (event == 'progress') yield ScanProgress.fromJson(data);
        }
        if (!(await details(id)).assessment.isRunning) return;
      } on ApiException catch (e) {
        if (!e.isOffline || ++failures >= 5) rethrow;
      }
      await Future<void>.delayed(const Duration(seconds: 2));
    }
  }

  Future<void> stopScan(String id) =>
      client.send('POST', '/api/scans/$id/stop');

  Future<void> deleteScan(String id) => client.send('DELETE', '/api/scans/$id');

  Future<void> clearHistory() => client.send('DELETE', '/api/scans');

  /// Saves the user's decision about a finding, a note, or both.
  Future<void> triage(
    String scanId,
    String findingId, {
    String? status,
    String? note,
  }) => client.send(
    'PATCH',
    '/api/scans/$scanId/findings/${Uri.encodeComponent(findingId)}',
    body: {'status': ?status, 'note': ?note},
  );

  Future<Comparison> compare(String baseId, String latestId) async =>
      Comparison.fromJson(
        await client.send(
          'GET',
          '/api/scans/compare?base=$baseId&latest=$latestId',
        ),
      );

  Future<Uint8List> reportPdf(String id) =>
      client.sendForBytes('GET', '/api/scans/$id/report.pdf');

  Future<Uint8List> findingsCsv(String id) =>
      client.sendForBytes('GET', '/api/scans/$id/findings.csv');

  /// Creates a read-only link that stops working after seven days.
  Future<String> shareLink(String id) async =>
      (await client.send('POST', '/api/scans/$id/share'))['url'] as String;

  // ── Bug bounty programs and reports ────────────────────────
  Future<List<Program>> programs() async => _list(
    await client.send('GET', '/api/programs'),
    'programs',
  ).map(Program.fromJson).toList();

  Future<Program> program(String id) async => Program.fromJson(
    (await client.send('GET', '/api/programs/$id'))['program'],
  );

  /// Adds a program, or replaces it if it has an id. The user has confirmed
  /// that they follow its rules.
  Future<Program> saveProgram(Program p) async => Program.fromJson(
    (await client.send(
      p.id.isEmpty ? 'POST' : 'PUT',
      p.id.isEmpty ? '/api/programs' : '/api/programs/${p.id}',
      body: {...p.toJson(), 'confirmed': true},
    ))['program'],
  );

  Future<void> deleteProgram(String id) =>
      client.send('DELETE', '/api/programs/$id');

  /// Is this address in scope, and which entry decides it?
  Future<(bool, String)> checkScope(String programId, String address) async {
    final json = await client.send(
      'POST',
      '/api/programs/$programId/check',
      body: {'address': address},
    );
    return (json['allowed'] as bool, json['reason'] as String);
  }

  Future<BugReports> bugReports() async =>
      BugReports.fromJson(await client.send('GET', '/api/submissions'));

  Future<BugReport> bugReport(String id) =>
      _report(client.send('GET', '/api/submissions/$id'));

  /// Creates a draft from a finding, or opens the one that already exists.
  Future<BugReport> draftReport(String scanId, String findingId) => _report(
    client.send(
      'POST',
      '/api/submissions',
      body: {'scanId': scanId, 'findingId': findingId},
    ),
  );

  Future<BugReport> updateReport(String id, Map<String, dynamic> changes) =>
      _report(client.send('PATCH', '/api/submissions/$id', body: changes));

  Future<void> deleteReport(String id) =>
      client.send('DELETE', '/api/submissions/$id');

  static Future<BugReport> _report(
    Future<Map<String, dynamic>> response,
  ) async => BugReport.fromJson((await response)['submission']);

  // ── Targets, notifications, activity ───────────────────────
  Future<List<Target>> targets() async => _list(
    await client.send('GET', '/api/targets'),
    'targets',
  ).map(Target.fromJson).toList();

  Future<Target> addTarget(String host) =>
      _target(client.send('POST', '/api/targets', body: {'host': host}));

  Future<Target> verifyTarget(String id) =>
      _target(client.send('POST', '/api/targets/$id/verify'));

  Future<Target> setMonitoring(String id, String interval) => _target(
    client.send('PATCH', '/api/targets/$id', body: {'monitor': interval}),
  );

  Future<void> deleteTarget(String id) =>
      client.send('DELETE', '/api/targets/$id');

  Future<List<AppNotification>> notifications() async => _list(
    await client.send('GET', '/api/notifications'),
    'notifications',
  ).map(AppNotification.fromJson).toList();

  Future<void> markNotificationsRead() =>
      client.send('POST', '/api/notifications/read');

  Future<List<ActivityEntry>> activity() async => _list(
    await client.send('GET', '/api/activity'),
    'activity',
  ).map(ActivityEntry.fromJson).toList();

  /// Every check the scanner can run, grouped by module.
  Future<CheckList> checks() async =>
      CheckList.fromJson(await client.send('GET', '/api/checks'));

  static Future<UserProfile> _user(
    Future<Map<String, dynamic>> response,
  ) async => UserProfile.fromJson((await response)['user']);

  static Future<Target> _target(Future<Map<String, dynamic>> response) async =>
      Target.fromJson((await response)['target']);

  static List<Map<String, dynamic>> _list(
    Map<String, dynamic> json,
    String key,
  ) => (json[key] as List).cast<Map<String, dynamic>>();
}
