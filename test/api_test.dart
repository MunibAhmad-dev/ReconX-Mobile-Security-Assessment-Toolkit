import 'package:flutter_test/flutter_test.dart';
import 'package:reconx/data/models.dart';
import 'package:reconx/services/api_client.dart';

import 'fake_server.dart';

void main() {
  late FakeServer server;
  setUp(() => server = FakeServer());

  test('several requests share one token renewal', () async {
    await (server.api.assessments(), server.api.dashboard()).wait;
    expect(server.requests.where((r) => r.contains('refresh')), hasLength(1));
    expect(server.tokens.token, 'refresh-1');
  });

  test('a rejected session is cleared and reported', () async {
    var expired = false;
    server.api.client.onSessionExpired = () => expired = true;
    server.tokens.token = 'old-token';
    await expectLater(server.api.assessments(), throwsA(isA<ApiException>()));
    expect(expired, true);
    expect(server.tokens.token, isNull);
  });

  test('losing the connection keeps the session', () async {
    server.offline = true;
    await expectLater(
      server.api.assessments(),
      throwsA(isA<ApiException>().having((e) => e.isOffline, 'offline', true)),
    );
    expect(server.tokens.token, 'refresh-0');
  });

  test('live progress ends when the scan ends', () async {
    final states = await server.api.watch('scan-1').toList();
    expect(states.single.progress, 0.5);
    expect(states.single.steps.single.title, 'Security headers');
  });

  test('dates are shown relative to today', () {
    final now = DateTime(2026, 12, 22, 10);
    expect(
      formatWhen(DateTime(2026, 12, 22, 0, 5), now: now),
      'Today · 12:05 AM',
    );
    expect(
      formatWhen(DateTime(2026, 12, 21, 23), now: now),
      'Yesterday · 11:00 PM',
    );
    expect(
      formatWhen(DateTime(2025, 11, 27, 12), now: now),
      '27 Nov 2025 · 12:00 PM',
    );
  });
}
