import 'package:flutter/material.dart';

/// Local sample data and model classes.
///
/// Weeks 12–13: everything the UI shows comes from here (through AppStore).
/// Week 14: Firebase / API data replaces these values; the models stay.

/// Severity / status levels. Each one maps to a badge colour.
enum Severity { critical, high, medium, low, pass, info, live, neutral }

class Assessment {
  final String id;
  final String domain;
  final String day;
  final String when;
  final int score;
  final String badgeLabel;
  final Severity badgeSeverity;

  const Assessment({
    required this.id,
    required this.domain,
    required this.day,
    required this.when,
    required this.score,
    required this.badgeLabel,
    required this.badgeSeverity,
  });
}

class UserProfile {
  final String name;
  final String email;
  final String organization;

  const UserProfile({
    required this.name,
    required this.email,
    this.organization = '',
  });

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

  UserProfile copyWith({String? name, String? email, String? organization}) =>
      UserProfile(
        name: name ?? this.name,
        email: email ?? this.email,
        organization: organization ?? this.organization,
      );
}

class ScanModule {
  final String title;
  final String subtitle;
  final IconData icon;
  final bool enabledByDefault;

  const ScanModule(this.title, this.subtitle, this.icon, this.enabledByDefault);
}

enum StepStatus { done, running, queued }

class ScanStep {
  /// Title of the module that runs this step (see [SampleData.modules]).
  final String module;
  final String title;
  final String runningText;
  final String queuedText;
  final String doneTime;

  const ScanStep(
    this.module,
    this.title,
    this.runningText,
    this.queuedText,
    this.doneTime,
  );

  /// Status for a simulated overall progress (0–1), step [index] of [total].
  StepStatus statusAt(double progress, int index, int total) {
    if (progress >= (index + 1) / total) return StepStatus.done;
    if (progress >= index / total) return StepStatus.running;
    return StepStatus.queued;
  }
}

class LogEntry {
  final String time;
  final String message;

  /// Progress (0–1) at which this line appears in the simulated log.
  final double at;

  /// Module this line belongs to; null = always shown.
  final String? module;

  const LogEntry(this.time, this.message, this.at, {this.module});
}

class HeaderCheck {
  final String header;
  final String note;
  final String label;
  final Severity severity;

  const HeaderCheck(this.header, this.note, this.label, this.severity);
}

class Finding {
  final String id;
  final String title;
  final Severity severity;
  final String evidence;
  final String recommendation;
  final String detail;
  final String affected;
  final List<String> verifySteps;

  const Finding({
    required this.id,
    required this.title,
    required this.severity,
    required this.evidence,
    required this.recommendation,
    required this.detail,
    required this.affected,
    required this.verifySteps,
  });
}

class StatItem {
  final String value;
  final String label;
  final String trend;
  final Color trendColor;
  final List<double> spark;

  const StatItem(
    this.value,
    this.label,
    this.trend,
    this.trendColor,
    this.spark,
  );
}

class PolicySection {
  final IconData icon;
  final String title;
  final String body;

  const PolicySection(this.icon, this.title, this.body);
}

class SampleData {
  SampleData._();

  static const defaultUser = UserProfile(
    name: 'Munib Ahmad',
    email: 'student@uetpeshawar.edu.pk',
    organization: 'UET Peshawar',
  );

  static const assessments = [
    Assessment(
      id: 'RX-0248',
      domain: 'example.com',
      day: '27',
      when: '27 Nov · 10:42 AM',
      score: 82,
      badgeLabel: '1 HIGH',
      badgeSeverity: Severity.high,
    ),
    Assessment(
      id: 'RX-0241',
      domain: 'staging.demo.dev',
      day: '26',
      when: '26 Nov · 4:18 PM',
      score: 91,
      badgeLabel: 'PASSED',
      badgeSeverity: Severity.pass,
    ),
    Assessment(
      id: 'RX-0236',
      domain: 'api.sandbox.local',
      day: '24',
      when: '24 Nov · 11:06 AM',
      score: 74,
      badgeLabel: '2 MED',
      badgeSeverity: Severity.medium,
    ),
    Assessment(
      id: 'RX-0231',
      domain: 'portal.example.net',
      day: '20',
      when: '20 Nov · 9:22 AM',
      score: 88,
      badgeLabel: 'PASSED',
      badgeSeverity: Severity.pass,
    ),
  ];

  static const onboardingFeatures = [
    ScanModule(
      'Reconnaissance',
      'Discover publicly observable assets',
      Icons.radar,
      true,
    ),
    ScanModule(
      'Analysis',
      'Review configuration and security signals',
      Icons.analytics_outlined,
      true,
    ),
    ScanModule(
      'Reporting',
      'Document evidence and recommendations',
      Icons.description_outlined,
      true,
    ),
  ];

  static const modules = [
    ScanModule(
      'Reconnaissance',
      'DNS, IP, domain and public files',
      Icons.radar,
      true,
    ),
    ScanModule(
      'Security headers',
      'HTTP security configuration',
      Icons.shield_outlined,
      true,
    ),
    ScanModule(
      'Rate limiter',
      'Low-frequency controlled checks',
      Icons.speed,
      false,
    ),
    ScanModule(
      'Fingerprinting',
      'Public technology indicators',
      Icons.fingerprint,
      true,
    ),
  ];

  static const scanSteps = [
    ScanStep(
      'Reconnaissance',
      'DNS reconnaissance',
      'Resolving records…',
      'Queued',
      '1.2s',
    ),
    ScanStep(
      'Security headers',
      'HTTP headers',
      'Fetching response headers…',
      'Queued',
      '0.8s',
    ),
    ScanStep(
      'Fingerprinting',
      'Technology indicators',
      'Collecting public signals…',
      'Queued',
      '1.6s',
    ),
    ScanStep(
      'Rate limiter',
      'Rate limiter check',
      'Sending low-frequency probes…',
      'Queued · conservative profile',
      '2.4s',
    ),
  ];

  static const scanLog = [
    LogEntry('10:42:01', 'Resolving DNS…', 0, module: 'Reconnaissance'),
    LogEntry('10:42:02', 'A record · 1 result', .15, module: 'Reconnaissance'),
    LogEntry(
      '10:42:03',
      'Fetching response headers…',
      .3,
      module: 'Security headers',
    ),
    LogEntry(
      '10:42:04',
      'Inspecting public indicators…',
      .5,
      module: 'Fingerprinting',
    ),
    LogEntry(
      '10:42:06',
      'Rate check · 10 request cap',
      .75,
      module: 'Rate limiter',
    ),
    LogEntry('10:42:08', 'Assessment complete', 1),
  ];

  static const domainInfo = {
    'Domain': 'example.com',
    'Resolved IP': '93.184.216.34',
    'Protocol': 'HTTPS / HTTP2',
    'Certificate': 'Valid · Sample CA',
  };

  static const dnsRecords = {
    'A': '93.184.216.34',
    'MX': 'mail.example.com',
    'TXT': 'v=spf1 …',
  };

  static const publicFiles = {
    'robots.txt': '200 · Found',
    'sitemap.xml': '200 · Found',
  };

  static const headerChecks = [
    HeaderCheck(
      'Strict-Transport-Security',
      'HSTS policy detected',
      'PASS',
      Severity.pass,
    ),
    HeaderCheck(
      'Content-Security-Policy',
      'Review policy directives',
      'WARN',
      Severity.high,
    ),
    HeaderCheck(
      'X-Content-Type-Options',
      'nosniff detected',
      'PASS',
      Severity.pass,
    ),
    HeaderCheck(
      'Referrer-Policy',
      'Recommend strict-origin-when-cross-origin',
      'MISSING',
      Severity.medium,
    ),
    HeaderCheck(
      'Permissions-Policy',
      'Header not present',
      'MISSING',
      Severity.medium,
    ),
  ];

  /// Response-time samples for the Rate tab chart (0 = fast, 1 = slow).
  static const responseTimes = [.83, .57, .7, .3, .47, .2, .42, .13, .33];

  static const techIndicators = [
    'HTTPS',
    'HTTP/2',
    'CDN indicator',
    'Web server',
    'Framework: unknown',
    'CMS: unknown',
  ];

  static const findings = [
    Finding(
      id: 'F-01',
      title: 'Review CSP directives',
      severity: Severity.high,
      evidence: 'Evidence: Content-Security-Policy response header requires review of directives.',
      recommendation: 'Recommendation: define a restrictive policy.',
      detail:
          'The Content-Security-Policy header allows broad sources. A loose policy reduces '
          'protection against injected scripts and content.',
      affected: 'Content-Security-Policy header',
      verifySteps: [
        'Open the site in a browser and inspect the response headers.',
        "Check that script-src does not allow 'unsafe-inline' or *.",
        'Re-run the Security headers module after the change.',
      ],
    ),
    Finding(
      id: 'F-02',
      title: 'Missing Referrer-Policy',
      severity: Severity.medium,
      evidence: 'Evidence: Header not present in the sample response.',
      recommendation: 'Recommendation: set an appropriate referrer policy.',
      detail:
          'Without a Referrer-Policy the browser may send full URLs to other sites, '
          'which can leak paths or query parameters.',
      affected: 'Referrer-Policy header',
      verifySteps: [
        'Add Referrer-Policy: strict-origin-when-cross-origin on the server.',
        'Confirm the header appears on every HTML response.',
      ],
    ),
    Finding(
      id: 'F-03',
      title: 'Missing Permissions-Policy',
      severity: Severity.medium,
      evidence: 'Evidence: Permissions-Policy header not returned.',
      recommendation:
          'Recommendation: disable browser features the site does not use.',
      detail:
          'Permissions-Policy limits access to features such as camera, microphone and '
          'geolocation. Setting it reduces what embedded content can request.',
      affected: 'Permissions-Policy header',
      verifySteps: [
        'Add Permissions-Policy: camera=(), microphone=(), geolocation=().',
        'Re-run the Security headers module and confirm a PASS.',
      ],
    ),
  ];

  /// Sample findings for an assessment, matched to its badge so the UI is
  /// consistent: PASSED → none, "2 MED" → medium only, otherwise all.
  static List<Finding> findingsFor(Assessment a) {
    switch (a.badgeSeverity) {
      case Severity.pass:
        return const [];
      case Severity.medium:
        return findings.where((f) => f.severity == Severity.medium).toList();
      default:
        return findings;
    }
  }

  /// Count per severity for the results grid.
  static Map<Severity, int> severityCounts(List<Finding> list) => {
    for (final s in const [
      Severity.critical,
      Severity.high,
      Severity.medium,
      Severity.low,
    ])
      s: list.where((f) => f.severity == s).length,
  };

  static const legalSections = [
    PolicySection(
      Icons.verified_user_outlined,
      'Authorization first',
      'Only assess systems you own or have explicit written permission to test. '
          'Keep a copy of the permission with the assessment record.',
    ),
    PolicySection(
      Icons.crop_free,
      'Stay in scope',
      'Test only the domains listed in the approved scope. Do not follow links or '
          'redirects to systems outside it.',
    ),
    PolicySection(
      Icons.speed,
      'Conservative request caps',
      'ReconX sends a small, capped number of requests. Never raise limits to stress '
          'or disrupt a service.',
    ),
    PolicySection(
      Icons.stop_circle_outlined,
      'Stop on disruption',
      'If a target slows down or returns errors, stop the assessment immediately and '
          'inform the owner.',
    ),
    PolicySection(
      Icons.lock_outline,
      'Handle evidence carefully',
      'Store reports securely and share them only with the system owner or your '
          'instructor.',
    ),
  ];
}
