import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:reconx/data/models.dart';
import 'package:reconx/services/api_client.dart';
import 'package:reconx/services/recon_api.dart';
import 'package:reconx/services/token_store.dart';

/// Answers like the Express API, without a network.
class FakeServer {
  static const password = 'test-password-1';

  static const code = '123456';

  bool offline = false;
  bool twoFactor = false;
  String plan = 'free';
  bool emailVerified = false;
  bool rulesAccepted = false;
  String reportStatus = 'draft';
  Duration delay = Duration.zero;
  final requests = <String>[];
  final bodies = <Map<String, dynamic>>[];
  final tokens = MemoryTokenStore('refresh-0');

  late final api = ReconApi(
    ApiClient(
      baseUrl: 'http://test',
      client: MockClient(_answer),
      tokens: tokens,
    ),
  );

  Map<String, dynamic> get _user => {
    'name': 'Test Student',
    'email': 'student@example.com',
    'emailVerified': emailVerified,
    'rulesAccepted': rulesAccepted,
    'twoFactor': twoFactor,
    'plan': plan,
  };
  int _session = 0;
  Map<String, dynamic> _newSession() => {
    'user': _user,
    'accessToken': 'access-${++_session}',
    'refreshToken': 'refresh-$_session',
  };

  static const program = {
    'id': 'p1',
    'name': 'Example public program',
    'platform': 'bugcrowd',
    'policyUrl': 'https://bugcrowd.com/engagements/example',
    'inScope': ['*.example.com', 'a-rather-long-subdomain.example.org/shop'],
    'outOfScope': ['blog.example.com'],
    'automation': true,
    'maxRps': 3,
    'headerName': 'X-Bug-Bounty',
    'headerValue': 'student',
    'scans': 2,
    'reports': 1,
  };

  Map<String, dynamic> get _report => {
    'id': 'r1',
    'title': 'No content security policy on example.com',
    'host': 'example.com',
    'programName': 'Example public program',
    'severity': 'high',
    'vrt': 'Lack of Security Headers > Content-Security-Policy',
    'priority': 5,
    'body': '## Summary\nInjected scripts would run.',
    'status': reportStatus,
    'reference': '',
    'reward': 250,
    'updatedAt': '2026-12-20T09:00:00.000Z',
    'review': [
      {'ok': true, 'text': 'Allowed by the scope entry *.example.com.'},
      {'ok': false, 'text': 'Usually rated P5 (informational).'},
    ],
  };

  static final Map<String, dynamic> _summary = {
    'id': 'scan-1',
    'number': 'RX-0001',
    'host': 'example.com',
    'status': 'complete',
    'source': 'manual',
    'error': null,
    'score': 72,
    'grade': 'C',
    'counts': {'critical': 0, 'high': 1, 'medium': 0, 'low': 0, 'info': 0},
    'createdAt': '2026-12-20T09:00:00.000Z',
  };

  static final Map<String, dynamic> details = {
    ..._summary,
    'requests': 12,
    'progress': 1,
    'categories': [
      {'name': 'Web protection', 'score': 82},
    ],
    'steps': [
      {
        'id': 'headers',
        'title': 'Security headers',
        'status': 'done',
        'ms': 800,
      },
    ],
    'log': [
      {'at': '2026-12-20T09:00:01.000Z', 'message': 'Done', 'level': 'info'},
    ],
    'sections': {
      'recon': {
        'ip': ['93.184.216.34'],
        'records': {'SPF': null, 'MX': <String>[]},
        'files': <String, dynamic>{},
      },
    },
    'findings': [
      {
        'id': 'csp-missing',
        'title': 'No content security policy',
        'severity': 'high',
        'category': 'Web protection',
        'reference': 'CWE-693',
        'affected': 'https://example.com/',
        'detail': 'Injected scripts would run.',
        'evidence': 'The header was not sent.',
        'recommendation': 'Send a policy.',
        'fixes': {
          'nginx': 'add_header Content-Security-Policy "default-src \'self\'";',
        },
        'verifySteps': ['Scan again.'],
        'reviewed': false,
        'vulnerabilities': [
          {
            'id': 'CVE-2020-11023',
            'severity': 'medium',
            'summary': 'A long description of the problem in this library.',
            'exploited': true,
            'epss': 0.84,
          },
        ],
      },
    ],
    'owasp': [
      {
        'id': 'A02',
        'name': 'Security Misconfiguration',
        'findings': 1,
        'status': 'issues',
      },
      {
        'id': 'A09',
        'name': 'Security Logging and Alerting Failures',
        'findings': 0,
        'status': 'manual',
      },
    ],
  };

  static final assessment = Assessment.fromJson(_summary);

  Future<http.Response> _answer(http.Request r) async {
    requests.add('${r.method} ${r.url.path}');
    if (r.body.isNotEmpty) bodies.add(jsonDecode(r.body));
    if (delay > Duration.zero) await Future<void>.delayed(delay);
    if (offline) throw http.ClientException('Connection refused');

    http.Response json(Object body, [int status = 200]) =>
        http.Response.bytes(utf8.encode(jsonEncode(body)), status);
    http.Response error(int status, String code, String message) => json({
      'error': {'code': code, 'message': message},
    }, status);

    switch ('${r.method} ${r.url.path}') {
      case 'POST /api/auth/login':
        if (twoFactor && bodies.last['password'] == password) {
          return json({'twoFactorRequired': true, 'challenge': 'challenge-1'});
        }
        return bodies.last['password'] == password
            ? json(_newSession())
            : error(401, 'bad_login', 'Email or password is incorrect.');
      case 'POST /api/auth/login/2fa':
        return bodies.last['challenge'] == 'challenge-1' &&
                bodies.last['code'] == code
            ? json(_newSession())
            : error(401, 'bad_code', 'The code is wrong or was already used.');
      case 'POST /api/auth/register':
        return json(_newSession(), 201);
      case 'POST /api/auth/forgot':
        return json({'delivery': 'email'}, 202);
      case 'POST /api/auth/reset':
        return bodies.last['code'] == code
            ? http.Response('', 204)
            : error(422, 'bad_code', 'The code is wrong or has expired.');
      case 'POST /api/auth/refresh':
        return bodies.last['refreshToken'] == 'refresh-$_session'
            ? json(_newSession())
            : error(401, 'unauthorized', 'Please sign in again.');
    }
    if (r.headers['authorization'] != 'Bearer access-$_session') {
      return error(401, 'unauthorized', 'Please sign in again.');
    }
    return switch ('${r.method} ${r.url.path}') {
      'GET /api/scans' => json({
        'scans': [_summary],
      }),
      'POST /api/scans' => json({
        'scan': {..._summary, 'status': 'running'},
      }, 202),
      'GET /api/scans/scan-1' => json({'scan': details}),
      'GET /api/scans/scan-1/events' => http.Response(
        'event: progress\ndata: ${jsonEncode({'progress': 0.5, 'steps': details['steps'], 'log': details['log']})}\n\n'
        'event: end\ndata: {}\n\n',
        200,
      ),
      'GET /api/dashboard' => json({
        'scans': 1,
        'targets': 1,
        'averageScore': 72,
        'open': {'high': 1},
        'trend': [
          {'score': 60},
          {'score': 72},
        ],
        'unread': 2,
      }),
      'GET /api/targets' => json({
        'targets': [
          for (final verified in [true, false])
            {
              'id': 't-$verified',
              'host': 'a-rather-long-subdomain-name.example.com',
              'verified': verified,
              'verifiedBy': verified ? 'dns' : null,
              'monitor': 'off',
              'nextRunAt': null,
              'proof': {
                'dnsName': '_reconx.example.com',
                'filePath': '/.well-known/reconx-verify.txt',
                'value': 'reconx-verify=abcdefghijklmnopqrstuvwxyz0123456789',
              },
              'scores': [60, 72],
            },
        ],
      }),
      'GET /api/notifications' => json({
        'notifications': [
          {
            'scanId': 'scan-1',
            'level': 'warning',
            'title': 'example.com needs attention',
            'body': 'Score 80 → 72.',
            'read': false,
            'createdAt': '2026-12-20T09:00:00.000Z',
          },
        ],
      }),
      'GET /api/auth/me' => json({'user': _user}),
      'POST /api/auth/verify-email/send' => json({'delivery': 'email'}, 202),
      'POST /api/auth/verify-email' =>
        bodies.last['code'] == code
            ? json({'user': _user..['emailVerified'] = emailVerified = true})
            : error(422, 'bad_code', 'The code is wrong or has expired.'),
      'PATCH /api/auth/me' => json({
        'user': _user..['rulesAccepted'] = rulesAccepted = true,
      }),
      'GET /api/programs' => json({
        'programs': [program],
      }),
      'POST /api/programs' => json({'program': program}, 201),
      'GET /api/programs/p1' => json({'program': program}),
      'POST /api/programs/p1/check' => json({
        'allowed': bodies.last['address'] != 'blog.example.com',
        'reason': 'Excluded by the out-of-scope entry blog.example.com.',
      }),
      'GET /api/submissions' => json({
        'submissions': [_report],
        'stats': {'open': 1, 'accepted': 0, 'rewards': 250, 'acceptance': null},
      }),
      'POST /api/submissions' => json({'submission': _report}, 201),
      'GET /api/submissions/r1' => json({'submission': _report}),
      'PATCH /api/submissions/r1' => json({
        'submission': _report
          ..['status'] = reportStatus = bodies.last['status'] ?? reportStatus,
      }),
      'PATCH /api/scans/scan-1/findings/csp-missing' => http.Response('', 204),
      'GET /api/auth/sessions' => json({
        'sessions': [
          for (final current in [true, false])
            {
              'id': 's-$current',
              'device': 'ReconX app on android',
              'lastSeenAt': '2026-12-20T09:00:00.000Z',
              'current': current,
            },
        ],
      }),
      'POST /api/auth/2fa/setup' => json({
        'secret': 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
        'url': 'otpauth://totp/ReconX:a@b.co?secret=GEZDGNBVGY3TQOJQ',
      }),
      'POST /api/auth/2fa/enable' => json({
        'recoveryCodes': ['aaaaa-11111', 'bbbbb-22222'],
      }),
      'GET /api/plan' => json({
        'current': plan,
        'expiresAt': null,
        'usage': {
          'scans': 20,
          'targets': 1,
          'programs': 1,
          'apiKeys': 1,
          'webhooks': 1,
        },
        'plans': [
          for (final (id, name, limit, extras) in const [
            ('free', 'Free', 20, 0),
            ('pro', 'Pro', 300, 3),
          ])
            {
              'id': id,
              'name': name,
              'price': extras > 0 ? r'$9 / month' : null,
              'scansPerMonth': limit,
              'pagesPerScan': 100,
              'targets': 2,
              'programs': 1,
              'monitoring': ['weekly'],
              'apiKeys': extras,
              'webhooks': extras,
              'whiteLabel': extras > 0,
            },
        ],
      }),
      'GET /api/keys' => json({
        'keys': [
          {
            'id': 'k1',
            'name': 'GitHub Actions',
            'hint': 'rxk_ab12…9xyz',
            'scope': 'scan',
            'lastUsedAt': null,
          },
        ],
      }),
      'POST /api/keys' => json({'key': 'rxk_shown-only-once'}, 201),
      'GET /api/webhooks' => json({
        'webhooks': [
          {
            'id': 'w1',
            'url': 'https://hooks.example.com/a/rather/long/path/reconx',
            'active': true,
            'deliveries': [
              {'status': 'pending', 'response': 'HTTP 500'},
            ],
          },
        ],
      }),
      'POST /api/targets' => error(
        402,
        'plan_limit',
        'The Free plan includes 2 saved targets.',
      ),
      'POST /api/notifications/read' => http.Response('', 204),
      'GET /api/checks' => json({
        'total': 2,
        'modules': [
          {
            'id': 'headers',
            'title': 'Security headers',
            'ownerOnly': false,
            'checks': [
              {'title': 'Missing Referrer-Policy', 'severity': 'low'},
            ],
          },
          {
            'id': 'exposure',
            'title': 'Exposed files',
            'ownerOnly': true,
            'checks': [
              {'title': 'Public file: /.env', 'severity': 'critical'},
            ],
          },
        ],
      }),
      'GET /api/activity' => json({
        'activity': [
          {
            'action': 'scan.started',
            'detail': 'example.com',
            'createdAt': '2026-12-20T09:00:00.000Z',
          },
        ],
      }),
      _ => error(404, 'not_found', 'Not found.'),
    };
  }
}
