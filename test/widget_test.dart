import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'package:reconx/screens/main_shell.dart';
import 'package:reconx/screens/onboarding_screen.dart';
import 'package:reconx/screens/settings_screen.dart';
import 'package:reconx/theme/app_theme.dart';

Widget _wrap(Widget child) => MaterialApp(theme: buildAppTheme(), home: child);

/// Use a typical phone screen (390 x 844 logical pixels).
void _usePhoneSize(WidgetTester tester) {
  tester.view.physicalSize = const Size(1170, 2532);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
}

void main() {
  // Do not download fonts during tests.
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  testWidgets('Onboarding button unlocks after consent and opens the app', (tester) async {
    _usePhoneSize(tester);
    await tester.pumpWidget(_wrap(const OnboardingScreen()));
    await tester.pump();

    await tester.scrollUntilVisible(find.text('I UNDERSTAND'), 200);
    expect(find.text('I UNDERSTAND'), findsOneWidget);

    // Tapping before consent does nothing.
    await tester.tap(find.text('I UNDERSTAND'));
    await tester.pump();
    expect(find.byType(MainShell), findsNothing);

    await tester.tap(find.byType(Checkbox));
    await tester.pump();
    await tester.tap(find.text('I UNDERSTAND'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    expect(find.byType(MainShell), findsOneWidget);
  });

  testWidgets('Settings opens from Home and back returns', (tester) async {
    _usePhoneSize(tester);
    await tester.pumpWidget(_wrap(const MainShell()));
    await tester.pump();

    await tester.tap(find.byIcon(Icons.settings_outlined).first);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.byType(SettingsScreen), findsOneWidget);

    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.byType(SettingsScreen), findsNothing);
  });

  testWidgets('Bottom navigation switches to History', (tester) async {
    _usePhoneSize(tester);
    await tester.pumpWidget(_wrap(const MainShell()));
    await tester.pump();

    await tester.tap(find.text('HISTORY'));
    await tester.pump();
    expect(find.text('portal.example.net'), findsOneWidget);
  });
}
