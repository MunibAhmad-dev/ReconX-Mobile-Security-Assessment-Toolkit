import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:reconx/data/app_store.dart';
import 'package:reconx/data/models.dart';
import 'package:reconx/data/validators.dart';
import 'package:reconx/screens/activity_screen.dart';
import 'package:reconx/screens/checks_screen.dart';
import 'package:reconx/screens/compare_screen.dart';
import 'package:reconx/screens/developer_screen.dart';
import 'package:reconx/screens/finding_detail_screen.dart';
import 'package:reconx/screens/main_shell.dart';
import 'package:reconx/screens/new_assessment_screen.dart';
import 'package:reconx/screens/notifications_screen.dart';
import 'package:reconx/screens/onboarding_screen.dart';
import 'package:reconx/screens/plan_screen.dart';
import 'package:reconx/screens/report_screen.dart';
import 'package:reconx/screens/results_screen.dart';
import 'package:reconx/screens/security_screen.dart';
import 'package:reconx/screens/settings_screen.dart';
import 'package:reconx/screens/sign_in_screen.dart';
import 'package:reconx/screens/targets_screen.dart';
import 'package:reconx/widgets/load_state.dart';
import 'package:reconx/widgets/floating_nav.dart';

import 'fake_server.dart';
import 'helpers.dart';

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

  group('Validators', () {
    test('target rejects empty and invalid input', () {
      expect(Validators.target(''), isNotNull);
      expect(Validators.target('not a domain'), isNotNull);
      expect(Validators.target('https://Example.com/path'), isNull);
      expect(Validators.target('192.168.1.10'), isNull);
    });

    test('email and password rules', () {
      expect(Validators.email(''), 'Email is required');
      expect(Validators.email('abc'), isNotNull);
      expect(Validators.email('a@b.co'), isNull);
      expect(Validators.password('short'), isNotNull);
      expect(Validators.password('longenough'), isNull);
    });
  });

  testWidgets('Onboarding pages lead to consent, which unlocks sign-in', (
    tester,
  ) async {
    usePhoneSize(tester);
    await tester.pumpWidget(wrap(const OnboardingScreen()));
    await tester.pump();

    // Page 1 → page 2 with "Next", then "Skip" jumps to the consent page.
    expect(find.text('NEXT'), findsOneWidget);
    await tester.tap(find.text('NEXT'));
    await settle(tester);
    await settle(tester);
    expect(find.text('Three steps.\nOne clear report.'), findsOneWidget);
    await tester.tap(find.text('Skip'));
    await settle(tester);
    await settle(tester);

    // Button is disabled until consent is given.
    await tester.tap(find.text('I UNDERSTAND'));
    await tester.pump();
    expect(find.byType(SignInScreen), findsNothing);

    await tester.tap(find.byType(Checkbox));
    await tester.pump();
    await tester.tap(find.text('I UNDERSTAND'));
    await settle(tester);
    expect(find.byType(SignInScreen), findsOneWidget);
  });

  testWidgets('Sign-in form rejects empty and invalid input, then signs in', (
    tester,
  ) async {
    usePhoneSize(tester);
    await tester.pumpWidget(wrap(const SignInScreen()));
    await tester.pump();

    // Empty form → required-field errors, no navigation.
    await tester.tap(find.text('SIGN IN'));
    await tester.pump();
    expect(find.text('Email is required'), findsOneWidget);
    expect(find.text('Password is required'), findsOneWidget);
    expect(find.byType(MainShell), findsNothing);

    // Invalid email + short password → format errors.
    await tester.enterText(find.byType(TextFormField).at(0), 'munib');
    await tester.enterText(find.byType(TextFormField).at(1), '123');
    await tester.tap(find.text('SIGN IN'));
    await tester.pump();
    expect(
      find.text('Enter a valid email, e.g. name@example.com'),
      findsOneWidget,
    );
    expect(find.text('Password must be at least 8 characters'), findsOneWidget);

    // Expected failure 1: the server refuses the password.
    await tester.enterText(
      find.byType(TextFormField).at(0),
      'student@example.com',
    );
    await tester.enterText(find.byType(TextFormField).at(1), 'wrong-password');
    await tester.tap(find.text('SIGN IN'));
    await settle(tester);
    expect(find.text('Email or password is incorrect.'), findsOneWidget);

    // Expected failure 2: no connection.
    server.offline = true;
    await tester.tap(find.text('SIGN IN'));
    await settle(tester);
    expect(find.textContaining('Cannot reach the ReconX server'), findsOne);
    expect(find.byType(MainShell), findsNothing);
    server.offline = false;

    // Success: a second tap while loading must not send a second request.
    await tester.enterText(
      find.byType(TextFormField).at(1),
      FakeServer.password,
    );
    server.requests.clear();
    server.delay = const Duration(milliseconds: 300);
    await tester.tap(find.text('SIGN IN'));
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    await tester.tap(
      find.byType(CircularProgressIndicator),
      warnIfMissed: false,
    );
    await tester.pump(const Duration(milliseconds: 400));
    await settle(tester);
    expect(find.byType(MainShell), findsOneWidget);
    expect(AppStore.user.value?.email, 'student@example.com');
    expect(server.requests.where((r) => r.contains('login')), hasLength(1));
    await tester.pump(const Duration(seconds: 1));
  });

  testWidgets('New assessment form shows validation errors', (tester) async {
    usePhoneSize(tester);
    await tester.pumpWidget(wrap(const NewAssessmentScreen(showBack: true)));
    await tester.pump();

    await tester.scrollUntilVisible(
      find.text('BEGIN ASSESSMENT'),
      200,
      scrollable: page,
    );
    await tester.pump(
      const Duration(milliseconds: 700),
    ); // let the entrance animation finish
    await tester.tap(find.text('BEGIN ASSESSMENT'));
    await tester.pump();
    await tester.scrollUntilVisible(
      find.text('Enter a target domain or URL'),
      -200,
      scrollable: page,
    );
    expect(find.text('Enter a target domain or URL'), findsOneWidget);
    expect(
      find.text('You must confirm authorization before scanning'),
      findsOneWidget,
    );

    await tester.enterText(find.byType(TextFormField), 'bad domain');
    // Live re-validation: the error updates while typing, before resubmitting.
    await tester.pump();
    expect(find.text('Enter a valid domain, e.g. example.com'), findsOneWidget);
    FocusManager.instance.primaryFocus?.unfocus();
    await tester.pump(const Duration(milliseconds: 700));
    await tester.scrollUntilVisible(
      find.text('BEGIN ASSESSMENT'),
      200,
      scrollable: page,
    );
    await tester.pump(
      const Duration(milliseconds: 700),
    ); // let the entrance animation finish
    await tester.tap(find.text('BEGIN ASSESSMENT'));
    await tester.pump();
    await tester.scrollUntilVisible(
      find.text('Enter a valid domain, e.g. example.com'),
      -200,
      scrollable: page,
    );
    expect(find.text('Enter a valid domain, e.g. example.com'), findsOneWidget);
  });

  testWidgets('Settings opens from Home and back returns', (tester) async {
    usePhoneSize(tester);
    await tester.pumpWidget(wrap(const MainShell()));
    await tester.pump();

    await tester.tap(find.byIcon(Icons.settings_outlined).first);
    await settle(tester);
    expect(find.byType(SettingsScreen), findsOneWidget);

    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await settle(tester);
    expect(find.byType(SettingsScreen), findsNothing);
  });

  testWidgets('System back on another tab returns to Home', (tester) async {
    usePhoneSize(tester);
    AppStore.assessments.value = [FakeServer.assessment];
    await tester.pumpWidget(wrap(const MainShell()));
    await tester.pump();

    await tester.tap(find.text('HISTORY'));
    await settle(tester);
    expect(find.text('Recent activity'), findsOneWidget);

    // Simulate the Android back button.
    await tester.binding.handlePopRoute();
    await settle(tester);
    expect(find.byType(MainShell), findsOneWidget);
    final nav = tester.widget<FloatingNavigation>(
      find.byType(FloatingNavigation),
    );
    expect(nav.currentIndex, 0);
  });

  testWidgets('History shows an empty state when there are no assessments', (
    tester,
  ) async {
    usePhoneSize(tester);
    await tester.pumpWidget(wrap(const MainShell()));
    await tester.pump();

    await tester.scrollUntilVisible(
      find.text('No assessments yet'),
      200,
      scrollable: page,
    ); // Home
    await tester.tap(find.text('HISTORY'));
    await tester.pump();
    expect(find.text('No saved assessments'), findsOneWidget);
    await tester.tap(find.text('REPORTS'));
    await tester.pump();
    expect(find.text('No reports yet'), findsOneWidget);
  });

  testWidgets('Results severity filter shows findings or an empty state', (
    tester,
  ) async {
    usePhoneSize(tester);
    await tester.pumpWidget(
      wrap(ResultsScreen(assessment: FakeServer.assessment)),
    );
    await tester.pump(const Duration(seconds: 1));

    await tester.tap(find.text('Critical'));
    await tester.pump();
    expect(find.text('No critical findings'), findsOneWidget);

    await tester.tap(find.text('High'));
    await settle(tester);
    expect(find.text('No content security policy'), findsOneWidget);
  });

  testWidgets('A failed load shows an error, and retry recovers', (
    tester,
  ) async {
    usePhoneSize(tester);
    server.offline = true;
    await tester.pumpWidget(
      wrap(ResultsScreen(assessment: FakeServer.assessment)),
    );
    await settle(tester);
    expect(find.text('Could not load'), findsOneWidget);

    server.offline = false;
    await tester.tap(find.text('TRY AGAIN'));
    await settle(tester);
    expect(find.text('Could not load'), findsNothing);
    expect(find.text('Score by area'), findsOneWidget);
  });

  testWidgets('A scan starts with consent and follows live progress', (
    tester,
  ) async {
    usePhoneSize(tester);
    await tester.pumpWidget(wrap(const NewAssessmentScreen(showBack: true)));
    await tester.pump();
    await tester.enterText(find.byType(TextFormField), 'example.com');
    FocusManager.instance.primaryFocus?.unfocus();
    await Scrollable.ensureVisible(
      tester.element(find.byType(Checkbox)),
      alignment: 0.5,
    );
    await tester.pump(const Duration(milliseconds: 700));
    await tester.tap(find.byType(Checkbox));
    await tester.scrollUntilVisible(
      find.text('BEGIN ASSESSMENT'),
      200,
      scrollable: page,
    );
    await tester.pump(const Duration(milliseconds: 700));
    await tester.tap(find.text('BEGIN ASSESSMENT'));
    await settle(tester);
    // Closing the event stream completes outside the fake test clock.
    await tester.runAsync(() => Future<void>.delayed(Duration.zero));
    await settle(tester);

    final start = server.bodies.firstWhere((b) => b['target'] != null);
    expect(start['authorized'], true);
    expect(start['modules'], isNot(contains('exposure')), reason: 'owner only');
    expect(find.text('Scan complete'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('VIEW RESULTS'),
      200,
      scrollable: page,
    );
  });

  testWidgets('Every screen fits a small phone with large text', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(720, 1280); // 360 x 640
    tester.view.devicePixelRatio = 2;
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    AppStore.assessments.value = [FakeServer.assessment];
    final a = FakeServer.assessment;
    server.plan = 'pro';
    final finding = AssessmentDetails.fromJson(FakeServer.details).findings[0];
    for (final screen in [
      const MainShell(),
      ResultsScreen(assessment: a),
      ReportScreen(assessment: a),
      FindingDetailScreen(finding: finding, assessment: a),
      const TargetsScreen(),
      const NotificationsScreen(),
      const ActivityScreen(),
      const SettingsScreen(),
      const CompareScreen(),
      const SecurityScreen(),
      const TwoFactorSetupScreen(),
      const PasswordResetScreen(),
      const PlanScreen(),
      const DeveloperScreen(),
      const ChecksScreen(),
    ]) {
      await tester.pumpWidget(
        wrap(KeyedSubtree(key: UniqueKey(), child: screen)),
      );
      await settle(tester);
      await settle(tester);
      expect(find.byType(LoadFailed), findsNothing, reason: '$screen');
      // An overflow would be reported as a test exception.
      for (var i = 0; i < 6; i++) {
        await tester.drag(page, const Offset(0, -500), warnIfMissed: false);
        await tester.pump(const Duration(milliseconds: 100));
      }
      final problem = tester.takeException();
      expect(
        problem is FlutterError ? problem.toStringDeep() : problem,
        isNull,
        reason: '$screen',
      );
    }
  });

  testWidgets('text is shown when the device does not allow copying', (
    tester,
  ) async {
    final messenger = tester.binding.defaultBinaryMessenger;
    messenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'Clipboard.setData') {
        throw PlatformException(code: 'copy_fail');
      }
      return null;
    });
    addTearDown(
      () => messenger.setMockMethodCallHandler(SystemChannels.platform, null),
    );
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Builder(
            builder: (context) => TextButton(
              onPressed: () => copyText(context, 'http://link', 'Copied.'),
              child: const Text('Copy'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Copy'));
    await tester.pumpAndSettle();
    expect(find.text('http://link'), findsOneWidget);
    expect(find.text('Copied.'), findsNothing);
  });
}
