import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:reconx/data/app_store.dart';
import 'package:reconx/data/models.dart';
import 'package:reconx/screens/bug_reports_screen.dart';
import 'package:reconx/screens/checks_screen.dart';
import 'package:reconx/screens/finding_detail_screen.dart';
import 'package:reconx/screens/main_shell.dart';
import 'package:reconx/screens/new_assessment_screen.dart';
import 'package:reconx/screens/programs_screen.dart';
import 'package:reconx/screens/setup_screen.dart';
import 'package:reconx/screens/sign_in_screen.dart';
import 'package:reconx/widgets/load_state.dart';

import 'fake_server.dart';
import 'helpers.dart';

/// Setup after sign-up, programs, triage and bug reports.
void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);
  late FakeServer server;
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await AppStore.forgetUser();
    server = FakeServer();
    AppStore.api = server.api;
  });

  Future<void> show(WidgetTester tester, Finder finder) async {
    await tester.scrollUntilVisible(finder, 200, scrollable: page);
    await Scrollable.ensureVisible(tester.element(finder), alignment: 0.5);
    await settle(tester);
  }

  testWidgets('A new account verifies its email and accepts the rules', (
    tester,
  ) async {
    usePhoneSize(tester);
    await tester.pumpWidget(wrap(const SignInScreen()));
    await tester.pump(const Duration(seconds: 1));
    await tester.tap(find.textContaining('Create an account'));
    await settle(tester);
    for (final (i, text) in [
      'Test Student',
      'student@example.com',
      FakeServer.password,
      FakeServer.password,
    ].indexed) {
      await tester.enterText(find.byType(TextFormField).at(i), text);
    }
    await tester.tap(find.text('CREATE ACCOUNT'));
    await settle(tester);
    await settle(tester);
    expect(find.byType(SetupScreen), findsOneWidget);
    expect(find.text('STEP 2 OF 3'), findsOneWidget);

    await tester.tap(find.text('SEND ME A CODE'));
    await settle(tester);
    await tester.enterText(find.byType(TextFormField), FakeServer.code);
    await tester.tap(find.text('Verify'));
    await settle(tester);
    expect(find.text('STEP 3 OF 3'), findsOneWidget);

    await tester.tap(find.text('OPEN WORKSPACE'));
    await settle(tester);
    expect(find.byType(MainShell), findsNothing, reason: 'nothing chosen yet');
    await tester.tap(find.text('Bug bounty'));
    await tester.tap(find.byType(Checkbox));
    await settle(tester);
    await tester.tap(find.text('OPEN WORKSPACE'));
    await settle(tester);
    await settle(tester);
    expect(find.byType(MainShell), findsOneWidget);
    expect(
      server.bodies,
      contains(equals({'purpose': 'hunter', 'rulesAccepted': true})),
    );
    await tester.pump(const Duration(seconds: 1));
  });

  testWidgets('A program answers whether an address is in scope', (
    tester,
  ) async {
    usePhoneSize(tester);
    await tester.pumpWidget(wrap(const ProgramsScreen()));
    await settle(tester);
    await tester.tap(find.text('Example public program'));
    await settle(tester);
    await settle(tester);
    await tester.enterText(find.byType(TextFormField), 'blog.example.com');
    await show(tester, find.text('Check address'));
    await tester.tap(find.text('Check address'));
    await settle(tester);
    expect(find.textContaining('Excluded by'), findsOneWidget);
    expect(find.byIcon(Icons.block_rounded), findsOneWidget);
  });

  testWidgets('A program is saved only after confirming its rules', (
    tester,
  ) async {
    usePhoneSize(tester);
    await tester.pumpWidget(wrap(const ProgramFormScreen()));
    await settle(tester);
    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), 'Example');
    await tester.enterText(fields.at(1), 'https://bugcrowd.com/engagements/x');
    await tester.enterText(fields.at(2), '*.example.com\n\n app.example.org ');
    await show(tester, find.text('SAVE PROGRAM'));
    await tester.tap(find.text('SAVE PROGRAM'));
    await settle(tester);
    expect(server.requests, isEmpty);
    await tester.pump(const Duration(seconds: 5)); // the message disappears
    await settle(tester);
    await tester.tap(find.byType(Checkbox));
    await tester.tap(find.text('SAVE PROGRAM'));
    await settle(tester);
    expect(server.bodies.last['inScope'], ['*.example.com', 'app.example.org']);
    expect(server.bodies.last['automation'], isFalse, reason: 'off by default');
    expect(server.bodies.last['confirmed'], isTrue);
  });

  testWidgets('A finding gets a decision, a note and a bug report', (
    tester,
  ) async {
    usePhoneSize(tester);
    final details = AssessmentDetails.fromJson(FakeServer.details);
    await tester.pumpWidget(
      wrap(
        FindingDetailScreen(
          finding: details.findings.first,
          assessment: FakeServer.assessment,
        ),
      ),
    );
    await settle(tester);
    await show(tester, find.text('Add note'));
    await tester.tap(find.text('CONFIRMED'));
    await settle(tester);
    expect(server.bodies.last, {'status': 'confirmed'});

    await tester.tap(find.text('Add note'));
    await settle(tester);
    await tester.enterText(find.byType(TextFormField), 'Seen in the browser.');
    await tester.tap(find.text('Save'));
    await settle(tester);
    expect(server.bodies.last, {'note': 'Seen in the browser.'});
    expect(find.text('Edit note'), findsOneWidget);

    await show(tester, find.text('WRITE BUG REPORT'));
    await tester.tap(find.text('WRITE BUG REPORT'));
    await settle(tester);
    await settle(tester);
    expect(find.byType(BugReportScreen), findsOneWidget);
    expect(find.text('Usually rated P5 (informational).'), findsOneWidget);
    await show(tester, find.text('SUBMITTED'));
    await tester.tap(find.text('SUBMITTED'));
    await settle(tester);
    expect(server.reportStatus, 'submitted');
    expect(server.bodies.last['body'], contains('## Summary'));
  });

  testWidgets('The new screens fit a small phone with large text', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(640, 1136);
    tester.view.devicePixelRatio = 2;
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    for (final screen in const [
      SetupScreen(),
      ProgramsScreen(),
      ProgramScreen(id: 'p1'),
      ProgramFormScreen(),
      BugReportsScreen(),
      BugReportScreen(id: 'r1'),
    ]) {
      await tester.pumpWidget(
        wrap(KeyedSubtree(key: UniqueKey(), child: screen)),
      );
      await settle(tester);
      await settle(tester);
      expect(find.byType(LoadFailed), findsNothing, reason: '$screen');
      for (var i = 0; i < 6; i++) {
        await tester.drag(page, const Offset(0, -400));
        await tester.pump(const Duration(milliseconds: 200));
      }
      expect(tester.takeException(), isNull, reason: '$screen');
    }
  });

  testWidgets('All modules can be turned on, with an API address', (
    tester,
  ) async {
    usePhoneSize(tester);
    await tester.pumpWidget(wrap(const NewAssessmentScreen(showBack: true)));
    await tester.pump();
    await tester.enterText(find.byType(TextFormField).first, 'example.com');
    FocusManager.instance.primaryFocus?.unfocus();
    await show(tester, find.byType(Checkbox));
    await tester.tap(find.byType(Checkbox));
    await show(tester, find.text('Turn on all'));
    await tester.tap(find.text('Turn on all'));
    await settle(tester);

    final field = find.widgetWithText(TextFormField, '/openapi.json');
    await show(tester, field);
    await tester.enterText(field, '/docs/api.json');
    FocusManager.instance.primaryFocus?.unfocus();
    await show(tester, find.text('BEGIN ASSESSMENT'));
    await tester.tap(find.text('BEGIN ASSESSMENT'));
    await settle(tester);
    await tester.runAsync(() => Future<void>.delayed(Duration.zero));
    await settle(tester);

    final start = server.bodies.firstWhere((b) => b['modules'] != null);
    expect(start['modules'], hasLength(10));
    expect(start['apiSpec'], '/docs/api.json');
  });

  testWidgets('The list of checks opens per module', (tester) async {
    usePhoneSize(tester);
    await tester.pumpWidget(wrap(const ChecksScreen()));
    await settle(tester);
    expect(find.textContaining('2 checks in 2 modules'), findsOneWidget);
    expect(find.text('Public file: /.env'), findsNothing);
    await tester.tap(find.text('Exposed files'));
    await settle(tester);
    expect(find.text('Public file: /.env'), findsOneWidget);
  });
}
