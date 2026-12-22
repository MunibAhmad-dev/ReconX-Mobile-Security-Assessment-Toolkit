import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:reconx/data/app_store.dart';
import 'package:reconx/screens/developer_screen.dart';
import 'package:reconx/screens/main_shell.dart';
import 'package:reconx/screens/plan_screen.dart';
import 'package:reconx/screens/security_screen.dart';
import 'package:reconx/screens/sign_in_screen.dart';
import 'package:reconx/screens/targets_screen.dart';

import 'fake_server.dart';
import 'helpers.dart';

/// Account security, plans and API keys.
void main() {
  // Do not download fonts during tests.
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);
  late FakeServer server;
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await AppStore.forgetUser();
    server = FakeServer();
    AppStore.api = server.api;
  });

  testWidgets(
    'Two-factor login asks for a code and accepts only the right one',
    (tester) async {
      usePhoneSize(tester);
      server.twoFactor = true;
      await tester.pumpWidget(wrap(const SignInScreen()));
      await tester.pump();
      await tester.enterText(
        find.byType(TextFormField).at(0),
        'student@example.com',
      );
      await tester.enterText(
        find.byType(TextFormField).at(1),
        FakeServer.password,
      );
      await tester.tap(find.text('SIGN IN'));
      await settle(tester);
      expect(find.text('Two-factor login'), findsOneWidget);
      expect(AppStore.user.value, isNull, reason: 'not signed in yet');

      final field = find.descendant(
        of: find.byType(AlertDialog),
        matching: find.byType(TextFormField),
      );
      await tester.enterText(field, '000000');
      await tester.tap(find.text('Sign in'));
      await settle(tester);
      expect(
        find.text('The code is wrong or was already used.'),
        findsOneWidget,
      );

      await tester.enterText(field, FakeServer.code);
      await tester.tap(find.text('Sign in'));
      await settle(tester);
      await settle(tester);
      expect(find.byType(MainShell), findsOneWidget);
      await tester.pump(const Duration(seconds: 1));
    },
  );

  testWidgets('A forgotten password is replaced with a code from the email', (
    tester,
  ) async {
    usePhoneSize(tester);
    await tester.pumpWidget(wrap(const SignInScreen()));
    await tester.pump(const Duration(seconds: 1));
    await tester.tap(find.text('Forgot password?'));
    await settle(tester);
    await tester.enterText(find.byType(TextFormField), 'student@example.com');
    await tester.tap(find.text('SEND CODE'));
    await settle(tester);

    final fields = find.descendant(
      of: find.byType(AlertDialog),
      matching: find.byType(TextFormField),
    );
    await tester.enterText(fields.at(0), FakeServer.code);
    await tester.enterText(fields.at(1), 'short');
    await tester.tap(find.text('Save password'));
    await tester.pump();
    expect(find.text('Password must be at least 8 characters'), findsOneWidget);
    await tester.enterText(fields.at(1), 'a-new-password');
    await tester.tap(find.text('Save password'));
    await settle(tester);
    await settle(tester);
    expect(find.byType(PasswordResetScreen), findsNothing);
    expect(find.text('student@example.com'), findsOneWidget);
    expect(server.requests, contains('POST /api/auth/reset'));
  });

  testWidgets('Turning on two-factor login shows the recovery codes', (
    tester,
  ) async {
    usePhoneSize(tester);
    await tester.pumpWidget(wrap(const TwoFactorSetupScreen()));
    await settle(tester);
    await tester.scrollUntilVisible(
      find.text('ENTER THE CODE'),
      200,
      scrollable: page,
    );
    await settle(tester);
    await tester.tap(find.text('ENTER THE CODE'));
    await settle(tester);
    await tester.enterText(find.byType(TextFormField), FakeServer.code);
    await tester.tap(find.text('Turn on'));
    await settle(tester);
    expect(find.textContaining('aaaaa-11111'), findsOneWidget);
  });

  testWidgets('A plan limit explains itself and leads to the plans', (
    tester,
  ) async {
    usePhoneSize(tester);
    await tester.pumpWidget(wrap(const TargetsScreen()));
    await settle(tester);
    await tester.enterText(find.byType(TextFormField), 'example.com');
    await tester.tap(find.text('ADD TARGET'));
    await settle(tester);
    expect(find.text('The Free plan includes 2 saved targets.'), findsOne);
    await tester.tap(find.text('See plans'));
    await settle(tester);
    expect(find.byType(PlanScreen), findsOneWidget);
    expect(find.text('20 / 20'), findsOneWidget);
  });

  testWidgets('API keys need a paid plan and are shown once', (tester) async {
    usePhoneSize(tester);
    await tester.pumpWidget(wrap(const DeveloperScreen()));
    await settle(tester);
    await settle(tester);
    expect(find.text('Not included in the Free plan'), findsOneWidget);

    server.plan = 'pro';
    await tester.pumpWidget(wrap(DeveloperScreen(key: UniqueKey())));
    await settle(tester);
    await settle(tester);
    await tester.tap(find.text('Scan key'));
    await settle(tester);
    await tester.enterText(find.byType(TextFormField), 'CI');
    await tester.tap(find.text('Create'));
    await settle(tester);
    expect(find.text('rxk_shown-only-once'), findsOneWidget);
    expect(server.bodies.last, {'name': 'CI', 'scope': 'scan'});
  });
}
