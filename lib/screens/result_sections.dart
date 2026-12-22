import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../data/models.dart';
import '../theme/app_theme.dart';
import '../widgets/common.dart';
import '../widgets/empty_state.dart';
import '../widgets/glass_card.dart';
import '../widgets/list_item_card.dart';
import '../widgets/progress.dart';
import '../widgets/severity_badge.dart';

/// The technical data behind the findings, one tab per topic.
/// A module that was not selected has no entry in `sections`.

String _text(Object? value) => switch (value) {
  null || '' => 'Not found',
  true => 'Yes',
  false => 'No',
  final List<dynamic> l => l.isEmpty ? 'Not found' : l.map(_text).join('\n'),
  _ => '$value',
};

String _date(Object? iso) {
  final d = DateTime.tryParse('$iso');
  return d == null ? _text(iso) : formatWhen(d).split(' · ').first;
}

class _Card extends StatelessWidget {
  final String title;
  final Widget? badge;
  final List<Widget> children;

  const _Card(this.title, this.children, {this.badge});

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.sm),
    child: GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text(title, style: AppText.heading3)),
              ?badge,
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          ...children,
        ],
      ),
    ),
  );
}

Widget _orNothing(List<Widget> children) => children.isEmpty
    ? const EmptyState(
        icon: Icons.toggle_off_outlined,
        title: 'Not checked',
        message: 'The modules for this tab were not part of this assessment.',
      )
    : Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: children,
      );

/// DNS records, email protection, public files and subdomains.
class DnsSection extends StatelessWidget {
  final Map<String, Json> sections;

  const DnsSection(this.sections, {super.key});

  @override
  Widget build(BuildContext context) {
    final recon = sections['recon'];
    final subs = sections['subdomains'];
    final records = recon?['records'] as Map?;
    final files = recon?['files'] as Map?;
    final hosts = (subs?['hosts'] as List?) ?? const [];

    return _orNothing([
      if (recon != null)
        _Card(
          'DNS records',
          keyValueRows({
            'IP address': _text(recon['ip']),
            for (final e in (records ?? const {}).entries)
              '${e.key}': _text(e.value),
          }),
        ),
      if (files != null && files.isNotEmpty)
        _Card(
          'Public files',
          keyValueRows({
            for (final e in files.entries) '${e.key}': _text(e.value),
          }),
        ),
      if (subs != null)
        _Card(
          'Subdomains',
          badge: InfoChip('${subs['total'] ?? hosts.length}'),
          [
            if (hosts.isEmpty)
              Text(
                'No public certificates list this domain.',
                style: AppText.body,
              )
            else
              for (final h in hosts.take(30))
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 4),
                  child: MonoText('$h', size: 12, color: AppColors.kvValue),
                ),
            if (subs['source'] != null) ...[
              const SizedBox(height: AppSpacing.sm),
              Text('Source: ${subs['source']}', style: AppText.itemSub),
            ],
          ],
        ),
    ]);
  }
}

/// Certificate, security headers, exposed files and rate limiting.
class WebSection extends StatelessWidget {
  final Map<String, Json> sections;

  const WebSection(this.sections, {super.key});

  @override
  Widget build(BuildContext context) {
    final tls = sections['tls'];
    final headers = (sections['headers']?['checks'] as List?) ?? const [];
    final paths = (sections['exposure']?['paths'] as List?) ?? const [];
    final rate = sections['rate'];
    final code = sections['content'];

    return _orNothing([
      if (tls != null) _tls(tls),
      if (code != null) _code(code),
      if (headers.isNotEmpty) const SectionHeader('Security headers'),
      for (final h in headers.cast<Map>())
        Padding(
          padding: const EdgeInsets.only(bottom: AppSpacing.sm),
          child: ListItemCard(
            leading: SizedBox(
              width: 76,
              child: Align(
                alignment: Alignment.centerLeft,
                child: SeverityBadge(
                  '${h['status']}',
                  severity: switch (h['status']) {
                    'pass' => Severity.pass,
                    'weak' => Severity.medium,
                    _ => Severity.high,
                  },
                ),
              ),
            ),
            title: '${h['name']}',
            subtitle: '${h['note']}',
            monoTitle: true,
          ),
        ),
      if (paths.isNotEmpty)
        _Card('Exposed files', [
          for (final p in paths.cast<Map>())
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 5),
              child: Row(
                children: [
                  Expanded(child: MonoText('${p['path']}', size: 12)),
                  SeverityBadge(
                    p['exposed'] == true ? 'Public' : 'Safe',
                    severity: p['exposed'] == true
                        ? Severity.critical
                        : Severity.pass,
                  ),
                ],
              ),
            ),
        ]),
      if (rate != null) _rate(rate),
    ]);
  }

  Widget _tls(Json t) {
    if (t['protocol'] == null) {
      return _Card('Encryption', [
        Text(
          t['skipped'] == null
              ? 'No HTTPS connection could be made.'
              : _text(t['skipped']),
          style: AppText.body,
        ),
      ]);
    }
    final trusted = t['trusted'] == true;
    final days = t['daysLeft'];
    return _Card(
      'TLS certificate',
      badge: SeverityBadge(
        trusted ? 'Trusted' : 'Not trusted',
        severity: trusted ? Severity.pass : Severity.critical,
      ),
      keyValueRows(
        {
          'Protocol': _text(t['protocol']),
          'Cipher': _text(t['cipher']),
          'Issuer': _text(t['issuer']),
          'Expires': '${_date(t['validTo'])} ($days days left)',
          'Key': _text(t['key']),
          'HTTP/2': _text(t['http2']),
          'Old TLS': t['legacyAccepted'] == null
              ? 'Not tested'
              : t['legacyAccepted'] == false ||
                    _text(t['legacyAccepted']) == 'Not found'
              ? 'Refused'
              : 'Accepted',
          'HTTPS redirect': _text(t['httpsRedirect']),
        },
        colors: {
          if (days is int)
            'Expires': days > 21 ? AppColors.mint : AppColors.amber,
        },
      ),
    );
  }

  Widget _code(Json c) {
    final secrets = c['secrets'] as int? ?? 0;
    return _Card(
      'Page code',
      badge: SeverityBadge(
        secrets == 0 ? 'No keys found' : countLabel(secrets, 'key'),
        severity: secrets == 0 ? Severity.pass : Severity.critical,
      ),
      keyValueRows({
        'Scripts read': switch (c['scripts']) {
          final List<dynamic> l when l.isNotEmpty => l.join('\n'),
          _ => 'None on this site',
        },
        'Source maps': _text(c['sourceMaps']),
      }),
    );
  }

  Widget _rate(Json r) {
    final samples = [
      for (final s in (r['samples'] as List?) ?? const [])
        ((s is Map ? s['ms'] : s) as num).toDouble(),
    ];
    final slowest = samples.fold(1.0, math.max);
    return _Card('Rate limiting', [
      if (samples.length > 1) ...[
        // 0 is the top of the chart, so slow answers form peaks.
        MiniLineChart(
          points: [for (final s in samples) 0.95 - 0.85 * s / slowest],
        ),
        const SizedBox(height: AppSpacing.sm),
      ],
      ...keyValueRows(
        {
          'Average': '${r['average']} ms',
          'HTTP 429': r['limited'] == true ? 'Returned' : 'Not observed',
          'Retry-After': r['retryAfter'] == null
              ? 'Not sent'
              : _text(r['retryAfter']),
          'Verdict': _text(r['verdict']),
        },
        colors: {
          'HTTP 429': r['limited'] == true ? AppColors.mint : AppColors.amber,
        },
      ),
    ]);
  }
}

/// Known problems if there are any, otherwise how sure the detection is.
Widget _badge(Map<dynamic, dynamic> t) {
  final known = t['vulnerabilities'] as int? ?? 0;
  if (known > 0) return SeverityBadge('$known CVE', severity: Severity.high);
  if (t['endOfLife'] != null) {
    return const SeverityBadge('Outdated', severity: Severity.high);
  }
  return SeverityBadge('${t['confidence']}%', severity: Severity.info);
}

/// Detected software with version, confidence and evidence.
class TechSection extends StatelessWidget {
  final Map<String, Json> sections;

  const TechSection(this.sections, {super.key});

  @override
  Widget build(BuildContext context) {
    final section = sections['fingerprint'];
    final items = ((section?['technologies'] as List?) ?? const []).cast<Map>();
    return _orNothing([
      if (section != null && items.isEmpty)
        const EmptyState(
          icon: Icons.fingerprint,
          title: 'Nothing detected',
          message: 'The site does not reveal which software it uses.',
        ),
      for (final t in items)
        Padding(
          padding: const EdgeInsets.only(bottom: AppSpacing.sm),
          child: ListItemCard(
            leading: const IconBox(icon: Icons.memory_rounded, small: true),
            title: t['version'] == null
                ? '${t['name']}'
                : '${t['name']} ${t['version']}',
            subtitle: '${t['group']} · ${t['evidence']}',
            trailing: _badge(t),
          ),
        ),
      if (items.isNotEmpty)
        Text(
          'Detection is based on public signals, so confirm versions on the server.',
          style: AppText.body,
        ),
    ]);
  }
}
