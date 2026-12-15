import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'package:reconx/data/app_store.dart';
import 'package:reconx/data/sample_data.dart';
import 'package:reconx/data/validators.dart';
import 'package:reconx/screens/main_shell.dart';
import 'package:reconx/screens/new_assessment_screen.dart';
import 'package:reconx/screens/onboarding_screen.dart';
import 'package:reconx/screens/results_screen.dart';
import 'package:reconx/screens/settings_screen.dart';
import 'package:reconx/screens/sign_in_screen.dart';
import 'package:reconx/theme/app_theme.dart';
import 'package:reconx/widgets/floating_nav.dart';

Widget _wrap(Widget child) => MaterialApp(theme: buildAppTheme(), home: child);

/// Use a typical phone screen (390 x 844 logical pixels).
void _usePhoneSize(WidgetTester tester) {
  tester.view.physicalSize = const Size(1170, 2532);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
}

/// The page's main ListView (text fields contain their own Scrollables).
final _page = find.byType(Scrollable).first;

/// Lets a page transition finish (screens with endless animations never "settle").
Future<void> _settle(WidgetTester tester) async {
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 600));
}

void main() {
  // Do not download fonts during tests.
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);
  setUp(AppStore.reset);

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
    _usePhoneSize(tester);
    await tester.pumpWidget(_wrap(const OnboardingScreen()));
    await tester.pump();

    // Page 1 → page 2 with "Next", then "Skip" jumps to the consent page.
    expect(find.text('NEXT'), findsOneWidget);
    await tester.tap(find.text('NEXT'));
    await _settle(tester);
    await _settle(tester);
    expect(find.text('Three steps.\nOne clear report.'), findsOneWidget);
    await tester.tap(find.text('Skip'));
    await _settle(tester);
    await _settle(tester);

    // Button is disabled until consent is given.
    await tester.tap(find.text('I UNDERSTAND'));
    await tester.pump();
    expect(find.byType(SignInScreen), findsNothing);

    await tester.tap(find.byType(Checkbox));
    await tester.pump();
    await tester.tap(find.text('I UNDERSTAND'));
    await _settle(tester);
    expect(find.byType(SignInScreen), findsOneWidget);
  });

  testWidgets('Sign-in form rejects empty and invalid input, then signs in', (
    tester,
  ) async {
    _usePhoneSize(tester);
    await tester.pumpWidget(_wrap(const SignInScreen()));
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

    // Valid input → loading, then the app opens.
    await tester.enterText(
      find.byType(TextFormField).at(0),
      'munib@example.com',
    );
    await tester.enterText(find.byType(TextFormField).at(1), 'password123');
    await tester.tap(find.text('SIGN IN'));
    await tester.pump(const Duration(seconds: 1));
    await _settle(tester);
    expect(find.byType(MainShell), findsOneWidget);
    expect(AppStore.user.value?.email, 'munib@example.com');
  });

  testWidgets('New assessment form shows validation errors', (tester) async {
    _usePhoneSize(tester);
    await tester.pumpWidget(_wrap(const NewAssessmentScreen(showBack: true)));
    await tester.pump();

    await tester.scrollUntilVisible(
      find.text('BEGIN ASSESSMENT'),
      200,
      scrollable: _page,
    );
    await tester.pump(
      const Duration(milliseconds: 700),
    ); // let the entrance animation finish
    await tester.tap(find.text('BEGIN ASSESSMENT'));
    await tester.pump();
    await tester.scrollUntilVisible(
      find.text('Enter a target domain or URL'),
      -200,
      scrollable: _page,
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
      scrollable: _page,
    );
    await tester.pump(
      const Duration(milliseconds: 700),
    ); // let the entrance animation finish
    await tester.tap(find.text('BEGIN ASSESSMENT'));
    await tester.pump();
    await tester.scrollUntilVisible(
      find.text('Enter a valid domain, e.g. example.com'),
      -200,
      scrollable: _page,
    );
    expect(find.text('Enter a valid domain, e.g. example.com'), findsOneWidget);
  });

  testWidgets('Settings opens from Home and back returns', (tester) async {
    _usePhoneSize(tester);
    await tester.pumpWidget(_wrap(const MainShell()));
    await tester.pump();

    await tester.tap(find.byIcon(Icons.settings_outlined).first);
    await _settle(tester);
    expect(find.byType(SettingsScreen), findsOneWidget);

    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await _settle(tester);
    expect(find.byType(SettingsScreen), findsNothing);
  });

  testWidgets('System back on another tab returns to Home', (tester) async {
    _usePhoneSize(tester);
    await tester.pumpWidget(_wrap(const MainShell()));
    await tester.pump();

    await tester.tap(find.text('HISTORY'));
    await _settle(tester);
    expect(find.text('Recent activity'), findsOneWidget);

    // Simulate the Android back button.
    await tester.binding.handlePopRoute();
    await _settle(tester);
    expect(find.byType(MainShell), findsOneWidget);
    final nav = tester.widget<FloatingNavigation>(
      find.byType(FloatingNavigation),
    );
    expect(nav.currentIndex, 0);
  });

  testWidgets('History shows an empty state when there are no assessments', (
    tester,
  ) async {
    _usePhoneSize(tester);
    AppStore.clearHistory();
    await tester.pumpWidget(_wrap(const MainShell()));
    await tester.pump();

    expect(find.text('No assessments yet'), findsOneWidget); // Home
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
    _usePhoneSize(tester);
    await tester.pumpWidget(
      _wrap(ResultsScreen(assessment: SampleData.assessments.first)),
    );
    await tester.pump(const Duration(seconds: 1));

    await tester.tap(find.text('Critical'));
    await tester.pump();
    expect(find.text('No critical findings'), findsOneWidget);

    await tester.tap(find.text('High'));
    await tester.pump();
    expect(find.text('Review CSP directives'), findsOneWidget);
  });
}
