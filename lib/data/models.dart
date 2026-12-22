/// Data received from the ReconX API. Each class reads its own JSON.
library;

typedef Json = Map<String, dynamic>;

/// Severity / status levels. Each one maps to a badge colour.
enum Severity { critical, high, medium, low, pass, info, live, neutral }

Severity _severity(Object? name) => Severity.values.firstWhere(
  (s) => s.name == name,
  orElse: () => Severity.info,
);

const _months = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', //
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/// "Today · 4:05 PM", "Yesterday · 9:12 AM", "27 Nov · 10:42 AM"
String formatWhen(DateTime date, {DateTime? now}) {
  final d = date.toLocal();
  final today = now ?? DateTime.now();
  // Whole calendar days, counted in UTC so clock changes do not matter.
  final days = DateTime.utc(
    today.year,
    today.month,
    today.day,
  ).difference(DateTime.utc(d.year, d.month, d.day)).inDays;
  final hour = d.hour % 12 == 0 ? 12 : d.hour % 12;
  final time =
      '$hour:${d.minute.toString().padLeft(2, '0')} ${d.hour < 12 ? 'AM' : 'PM'}';
  final year = d.year == today.year ? '' : ' ${d.year}';
  final day = switch (days) {
    0 => 'Today',
    1 => 'Yesterday',
    _ => '${d.day} ${_months[d.month - 1]}$year',
  };
  return '$day · $time';
}

class UserProfile {
  final String name;
  final String email;
  final String organization;
  final bool emailVerified;
  final bool emailAlerts;
  final bool twoFactor;

  /// free, pro or business
  final String plan;

  const UserProfile({
    required this.name,
    required this.email,
    this.organization = '',
    this.emailVerified = false,
    this.emailAlerts = true,
    this.twoFactor = false,
    this.plan = 'free',
  });

  factory UserProfile.fromJson(Json j) => UserProfile(
    name: j['name'],
    email: j['email'],
    organization: j['organization'] ?? '',
    emailVerified: j['emailVerified'] ?? false,
    emailAlerts: j['emailAlerts'] ?? true,
    twoFactor: j['twoFactor'] ?? false,
    plan: j['plan'] ?? 'free',
  );

  Json toJson() => {
    'name': name,
    'email': email,
    'organization': organization,
    'emailVerified': emailVerified,
    'emailAlerts': emailAlerts,
    'twoFactor': twoFactor,
    'plan': plan,
  };

  String get firstName => name.trim().split(' ').first;

  String get initials {
    final parts = name
        .trim()
        .split(RegExp(r'\s+'))
        .where((p) => p.isNotEmpty)
        .toList();
    if (parts.isEmpty) return '?';
    if (parts.length == 1) return parts.first[0].toUpperCase();
    return (parts.first[0] + parts.last[0]).toUpperCase();
  }
}

/// One scan as shown in lists.
class Assessment {
  final String id;

  /// Short number shown to the user, e.g. RX-0004.
  final String number;
  final String domain;
  final String status;
  final String source;
  final String? error;
  final int score;
  final String grade;
  final Map<Severity, int> counts;
  final DateTime createdAt;

  const Assessment({
    required this.id,
    required this.number,
    required this.domain,
    required this.status,
    required this.createdAt,
    this.source = 'manual',
    this.error,
    this.score = 0,
    this.grade = '',
    this.counts = const {},
  });

  factory Assessment.fromJson(Json j) => Assessment(
    id: j['id'],
    number: j['number'],
    domain: j['host'],
    status: j['status'],
    source: j['source'] ?? 'manual',
    error: j['error'],
    score: j['score'] ?? 0,
    grade: j['grade'] ?? '',
    counts: {
      for (final e in (j['counts'] as Map).entries)
        _severity(e.key): e.value as int,
    },
    createdAt: DateTime.parse(j['createdAt']),
  );

  bool get isComplete => status == 'complete';
  bool get isRunning => status == 'running';
  String get when => formatWhen(createdAt);
  String get day => '${createdAt.toLocal().day}';

  /// Findings that affect the score (information notes are left out).
  int get issues => const [
    Severity.critical,
    Severity.high,
    Severity.medium,
    Severity.low,
  ].fold(0, (sum, s) => sum + (counts[s] ?? 0));

  Severity get badgeSeverity {
    if (isRunning) return Severity.live;
    if (!isComplete) return Severity.neutral;
    for (final s in const [
      Severity.critical,
      Severity.high,
      Severity.medium,
      Severity.low,
    ]) {
      if ((counts[s] ?? 0) > 0) return s;
    }
    return Severity.pass;
  }

  String get badgeLabel => switch (badgeSeverity) {
    Severity.live => 'Running',
    Severity.neutral => status,
    Severity.pass => 'Passed',
    Severity.critical => '${counts[Severity.critical]} crit',
    Severity.medium => '${counts[Severity.medium]} med',
    final s => '${counts[s]} ${s.name}',
  };

  /// Line under the domain name in lists.
  String get subtitle => isComplete ? '$when · Score $score' : when;
}

/// One published vulnerability behind an "outdated software" finding.
class Vulnerability {
  final String id;
  final Severity severity;
  final String summary;

  /// Listed by CISA as used in real attacks.
  final bool exploited;

  /// Chance (0 to 1) of being used in the next 30 days, from FIRST EPSS.
  final double? likelihood;

  const Vulnerability({
    required this.id,
    required this.severity,
    required this.summary,
    required this.exploited,
    required this.likelihood,
  });

  factory Vulnerability.fromJson(Json j) => Vulnerability(
    id: j['id'],
    severity: _severity(j['severity']),
    summary: j['summary'] ?? '',
    exploited: j['exploited'] ?? false,
    likelihood: (j['epss'] as num?)?.toDouble(),
  );

  /// Empty when there is nothing useful to say.
  String get risk => [
    if (exploited) 'Used in real attacks',
    if ((likelihood ?? 0) >= 0.01)
      '${(likelihood! * 100).round()}% likely to be used within 30 days',
  ].join(' · ');
}

class Finding {
  final String id;
  final String title;
  final Severity severity;
  final String category;
  final String reference;
  final String evidence;
  final String recommendation;
  final String detail;
  final String affected;
  final List<String> verifySteps;

  /// Ready-to-copy fixes, e.g. {'nginx': 'server_tokens off;'}.
  final Map<String, String> fixes;
  final bool reviewed;
  final List<Vulnerability> vulnerabilities;

  const Finding({
    required this.id,
    required this.title,
    required this.severity,
    required this.category,
    required this.reference,
    required this.evidence,
    required this.recommendation,
    required this.detail,
    required this.affected,
    required this.verifySteps,
    this.fixes = const {},
    this.reviewed = false,
    this.vulnerabilities = const [],
  });

  factory Finding.fromJson(Json j) => Finding(
    id: j['id'],
    title: j['title'],
    severity: _severity(j['severity']),
    category: j['category'],
    reference: j['reference'] ?? '',
    evidence: j['evidence'],
    recommendation: j['recommendation'],
    detail: j['detail'],
    affected: j['affected'],
    verifySteps: (j['verifySteps'] as List).cast<String>(),
    fixes: ((j['fixes'] as Map?) ?? const {}).cast<String, String>(),
    reviewed: j['reviewed'] ?? false,
    vulnerabilities: _objects(j['vulnerabilities'])
        .map(Vulnerability.fromJson)
        .toList(),
  );
}

class ScanStep {
  final String title;

  /// queued, running, done or failed
  final String status;
  final int? milliseconds;
  final String? note;

  const ScanStep(this.title, this.status, this.milliseconds, this.note);

  factory ScanStep.fromJson(Json j) =>
      ScanStep(j['title'], j['status'], j['ms'], j['note']);
}

class LogEntry {
  final DateTime at;
  final String message;
  final bool isError;

  const LogEntry(this.at, this.message, this.isError);

  factory LogEntry.fromJson(Json j) =>
      LogEntry(DateTime.parse(j['at']), j['message'], j['level'] == 'error');
}

/// Live state of a running scan.
class ScanProgress {
  final double progress;
  final List<ScanStep> steps;
  final List<LogEntry> log;

  const ScanProgress({
    this.progress = 0,
    this.steps = const [],
    this.log = const [],
  });

  factory ScanProgress.fromJson(Json j) => ScanProgress(
    progress: ((j['progress'] ?? 1) as num).toDouble(),
    steps: _objects(j['steps']).map(ScanStep.fromJson).toList(),
    log: _objects(j['log']).map(LogEntry.fromJson).toList(),
  );
}

List<Json> _objects(Object? list) => ((list as List?) ?? const []).cast<Json>();

/// Everything about one finished scan.
class AssessmentDetails {
  final Assessment assessment;
  final List<Finding> findings;
  final List<(String, int)> categories;
  final ScanProgress progress;
  final int requests;

  /// Raw results per module, e.g. sections['tls'].
  final Map<String, Json> sections;
  final List<OwaspItem> owasp;

  const AssessmentDetails({
    required this.assessment,
    required this.findings,
    required this.categories,
    required this.progress,
    required this.requests,
    required this.sections,
    this.owasp = const [],
  });

  factory AssessmentDetails.fromJson(Json j) => AssessmentDetails(
    assessment: Assessment.fromJson(j),
    findings: _objects(j['findings']).map(Finding.fromJson).toList(),
    categories: [
      for (final c in _objects(j['categories']))
        (c['name'] as String, c['score'] as int),
    ],
    progress: ScanProgress.fromJson(j),
    requests: j['requests'] ?? 0,
    sections: ((j['sections'] as Map?) ?? const {}).cast<String, Json>(),
    owasp: _objects(j['owasp']).map(OwaspItem.fromJson).toList(),
  );
}

/// What one assessment says about an OWASP Top 10 category.
class OwaspItem {
  final String id;
  final String name;
  final int findings;

  /// issues, clear or manual (cannot be judged from outside)
  final String status;

  const OwaspItem(this.id, this.name, this.findings, this.status);

  factory OwaspItem.fromJson(Json j) =>
      OwaspItem(j['id'], j['name'], j['findings'], j['status']);
}

/// A device that is signed in to the account.
class Session {
  final String id;
  final String device;
  final DateTime lastSeenAt;
  final bool current;

  const Session(this.id, this.device, this.lastSeenAt, this.current);

  factory Session.fromJson(Json j) => Session(
    j['id'],
    j['device'],
    DateTime.parse(j['lastSeenAt']),
    j['current'],
  );
}

class Plan {
  final String id;
  final String name;

  /// Set by the operator of the server; null when no price is published.
  final String? price;
  final int scansPerMonth;
  final int targets;
  final bool dailyMonitoring;
  final int apiKeys;
  final int webhooks;
  final bool whiteLabel;

  const Plan({
    required this.id,
    required this.name,
    required this.price,
    required this.scansPerMonth,
    required this.targets,
    required this.dailyMonitoring,
    required this.apiKeys,
    required this.webhooks,
    required this.whiteLabel,
  });

  factory Plan.fromJson(Json j) => Plan(
    id: j['id'],
    name: j['name'],
    price: j['price'],
    scansPerMonth: j['scansPerMonth'],
    targets: j['targets'],
    dailyMonitoring: (j['monitoring'] as List).contains('daily'),
    apiKeys: j['apiKeys'],
    webhooks: j['webhooks'],
    whiteLabel: j['whiteLabel'],
  );
}

class PlanOverview {
  final String current;
  final DateTime? expiresAt;
  final List<Plan> plans;

  /// How much is used now: scans, targets, apiKeys and webhooks.
  final Map<String, int> usage;

  const PlanOverview(this.current, this.expiresAt, this.plans, this.usage);

  Plan get plan => plans.firstWhere((p) => p.id == current);

  factory PlanOverview.fromJson(Json j) => PlanOverview(
    j['current'],
    DateTime.tryParse(j['expiresAt'] ?? ''),
    _objects(j['plans']).map(Plan.fromJson).toList(),
    (j['usage'] as Map).cast<String, int>(),
  );
}

class ApiKey {
  final String id;
  final String name;
  final String hint;

  /// read or scan
  final String scope;
  final DateTime? lastUsedAt;

  const ApiKey(this.id, this.name, this.hint, this.scope, this.lastUsedAt);

  factory ApiKey.fromJson(Json j) => ApiKey(
    j['id'],
    j['name'],
    j['hint'],
    j['scope'],
    DateTime.tryParse(j['lastUsedAt'] ?? ''),
  );
}

class Webhook {
  final String id;
  final String url;
  final bool active;

  /// Result of the newest delivery, e.g. "delivered · HTTP 200".
  final String? lastResult;

  const Webhook(this.id, this.url, this.active, this.lastResult);

  factory Webhook.fromJson(Json j) {
    final last = _objects(j['deliveries']).firstOrNull;
    return Webhook(
      j['id'],
      j['url'],
      j['active'],
      last == null
          ? null
          : [
              switch (last['status']) {
                'delivered' => 'Last event delivered',
                'pending' => 'Last event will be sent again',
                _ => 'Last event failed',
              },
              ?last['response'],
            ].join(' · '),
    );
  }
}

class Dashboard {
  final int scans;
  final int targets;
  final int? averageScore;
  final Map<Severity, int> open;
  final List<int> trend;
  final int unread;

  const Dashboard({
    this.scans = 0,
    this.targets = 0,
    this.averageScore,
    this.open = const {},
    this.trend = const [],
    this.unread = 0,
  });

  factory Dashboard.fromJson(Json j) => Dashboard(
    scans: j['scans'],
    targets: j['targets'],
    averageScore: j['averageScore'],
    open: {
      for (final e in (j['open'] as Map).entries)
        _severity(e.key): e.value as int,
    },
    trend: [for (final p in _objects(j['trend'])) p['score'] as int],
    unread: j['unread'],
  );

  int get openIssues => open.entries
      .where((e) => e.key != Severity.info)
      .fold(0, (sum, e) => sum + e.value);
}

class Comparison {
  final Assessment base;
  final Assessment latest;
  final List<Finding> introduced;
  final List<Finding> resolved;
  final List<Finding> unchanged;

  /// Older findings whose check did not run in the newer scan.
  final List<Finding> notChecked;

  const Comparison(
    this.base,
    this.latest,
    this.introduced,
    this.resolved,
    this.unchanged,
    this.notChecked,
  );

  factory Comparison.fromJson(Json j) {
    List<Finding> read(String key) =>
        _objects(j[key]).map(Finding.fromJson).toList();
    return Comparison(
      Assessment.fromJson(j['base']),
      Assessment.fromJson(j['latest']),
      read('introduced'),
      read('resolved'),
      read('unchanged'),
      read('notChecked'),
    );
  }
}

/// A website the user saved, with proof of ownership and monitoring.
class Target {
  final String id;
  final String host;
  final bool verified;
  final String? verifiedBy;

  /// off, daily or weekly
  final String monitor;
  final DateTime? nextRunAt;
  final String? dnsName;
  final String filePath;
  final String proof;
  final List<int> scores;

  const Target({
    required this.id,
    required this.host,
    required this.verified,
    required this.verifiedBy,
    required this.monitor,
    required this.nextRunAt,
    required this.dnsName,
    required this.filePath,
    required this.proof,
    required this.scores,
  });

  factory Target.fromJson(Json j) => Target(
    id: j['id'],
    host: j['host'],
    verified: j['verified'],
    verifiedBy: j['verifiedBy'],
    monitor: j['monitor'],
    nextRunAt: j['nextRunAt'] == null ? null : DateTime.parse(j['nextRunAt']),
    dnsName: j['proof']['dnsName'],
    filePath: j['proof']['filePath'],
    proof: j['proof']['value'],
    scores: (j['scores'] as List).cast<int>(),
  );
}

class AppNotification {
  final String? scanId;
  final String level;
  final String title;
  final String body;
  final bool read;
  final DateTime createdAt;

  const AppNotification({
    required this.scanId,
    required this.level,
    required this.title,
    required this.body,
    required this.read,
    required this.createdAt,
  });

  factory AppNotification.fromJson(Json j) => AppNotification(
    scanId: j['scanId'],
    level: j['level'],
    title: j['title'],
    body: j['body'],
    read: j['read'],
    createdAt: DateTime.parse(j['createdAt']),
  );
}

class ActivityEntry {
  final String action;
  final String detail;
  final DateTime createdAt;

  const ActivityEntry(this.action, this.detail, this.createdAt);

  factory ActivityEntry.fromJson(Json j) =>
      ActivityEntry(j['action'], j['detail'], DateTime.parse(j['createdAt']));

  String get title => switch (action) {
    'account.created' => 'Account created',
    'account.login' => 'Signed in',
    'account.updated' => 'Profile updated',
    'account.email_verified' => 'Email verified',
    'account.password_changed' => 'Password changed',
    'account.password_reset' => 'Password reset by email',
    'account.2fa_on' => 'Two-factor turned on',
    'account.2fa_off' => 'Two-factor turned off',
    'account.recovery_code_used' => 'Recovery code used',
    'plan.changed' => 'Plan changed',
    'key.created' => 'API key created',
    'key.deleted' => 'API key deleted',
    'webhook.added' => 'Webhook added',
    'webhook.deleted' => 'Webhook deleted',
    'scan.started' => 'Assessment started',
    'scan.complete' => 'Assessment finished',
    'scan.stopped' => 'Assessment stopped',
    'scan.failed' => 'Assessment failed',
    'scan.deleted' => 'History deleted',
    'report.shared' => 'Report link created',
    'target.added' => 'Target added',
    'target.verified' => 'Ownership verified',
    'target.monitor' => 'Monitoring changed',
    'target.removed' => 'Target removed',
    _ => action,
  };
}
