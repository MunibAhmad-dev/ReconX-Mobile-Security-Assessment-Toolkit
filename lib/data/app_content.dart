import 'package:flutter/material.dart';

/// Fixed texts and options of the app. User data comes from the API.

class ScanModule {
  /// Name the API uses for this module.
  final String id;
  final String title;
  final String subtitle;
  final IconData icon;
  final bool enabledByDefault;

  /// Sends unusual requests, so the server only runs it on verified targets.
  final bool ownerOnly;

  const ScanModule(
    this.id,
    this.title,
    this.subtitle,
    this.icon, {
    this.enabledByDefault = true,
    this.ownerOnly = false,
  });
}

class PolicySection {
  final IconData icon;
  final String title;
  final String body;

  const PolicySection(this.icon, this.title, this.body);
}

class AppContent {
  AppContent._();

  static const appVersion = '3.0.0';

  static const onboardingFeatures = [
    PolicySection(
      Icons.radar,
      'Reconnaissance',
      'Discover publicly observable assets',
    ),
    PolicySection(
      Icons.analytics_outlined,
      'Analysis',
      'Review configuration and security signals',
    ),
    PolicySection(
      Icons.description_outlined,
      'Reporting',
      'Document evidence and recommendations',
    ),
  ];

  static const modules = [
    ScanModule(
      'recon',
      'DNS & email security',
      'Records, SPF, DMARC and CAA',
      Icons.radar,
    ),
    ScanModule(
      'tls',
      'TLS certificate',
      'Expiry, trust and protocol versions',
      Icons.lock_outline,
    ),
    ScanModule(
      'headers',
      'Security headers',
      'CSP, HSTS, cookies and CORS',
      Icons.shield_outlined,
    ),
    ScanModule(
      'fingerprint',
      'Technology & known issues',
      'Outdated software and live CVE data',
      Icons.fingerprint,
    ),
    ScanModule(
      'subdomains',
      'Subdomain discovery',
      'Certificate logs and abandoned names',
      Icons.account_tree_outlined,
    ),
    ScanModule(
      'content',
      'Page code & secrets',
      'Leaked keys, source maps and unsafe forms',
      Icons.code_rounded,
    ),
    ScanModule(
      'pages',
      'All pages',
      'Every page found through links and the sitemap',
      Icons.auto_stories_outlined,
      enabledByDefault: false,
      ownerOnly: true,
    ),
    ScanModule(
      'exposure',
      'Exposed files',
      'Leaked settings, Git, logs and backups',
      Icons.folder_off_outlined,
      enabledByDefault: false,
      ownerOnly: true,
    ),
    ScanModule(
      'apis',
      'API endpoints',
      'Every documented endpoint, read-only',
      Icons.api_rounded,
      enabledByDefault: false,
      ownerOnly: true,
    ),
    ScanModule(
      'rate',
      'Rate limiting',
      '10 slow, controlled requests',
      Icons.speed,
      enabledByDefault: false,
      ownerOnly: true,
    ),
    ScanModule(
      'attacks',
      'Active injection tests',
      'SQLi, XSS, path traversal, JWT, overflow, IDOR',
      Icons.bug_report_outlined,
      enabledByDefault: false,
      ownerOnly: true,
    ),
    ScanModule(
      'attacks-advanced',
      'Advanced attack suite',
      'NoSQL, SSTI, XXE, SSRF, CORS, GraphQL, prototype pollution & more',
      Icons.security_outlined,
      enabledByDefault: false,
      ownerOnly: true,
    ),
    ScanModule(
      'tools',
      'Industry security tools',
      'Katana crawler, Nuclei templates, ffuf fuzzer, Nikto, subfinder',
      Icons.build_outlined,
      enabledByDefault: false,
      ownerOnly: true,
    ),
    ScanModule(
      'browser',
      'Headless browser tests',
      'DOM XSS, clickjacking, storage secrets, mixed content, postMessage',
      Icons.web_outlined,
      enabledByDefault: false,
      ownerOnly: true,
    ),
    ScanModule(
      'nodejs',
      'Node.js / Express checks',
      'Helmet, body-parser, path bypass, eval injection, source maps & more',
      Icons.developer_mode_outlined,
      enabledByDefault: false,
      ownerOnly: true,
    ),
  ];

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
    PolicySection(
      Icons.storage_outlined,
      'Vulnerability data',
      'Known vulnerabilities come from OSV.dev, the NVD, CISA, FIRST and '
          'endoflife.date. Only software names and versions are sent to them, never '
          'your target. This product uses the NVD API but is not endorsed or '
          'certified by the NVD.',
    ),
  ];
}
