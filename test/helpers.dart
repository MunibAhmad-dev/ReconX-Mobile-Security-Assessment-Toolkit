import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:reconx/screens/plan_screen.dart';
import 'package:reconx/theme/app_theme.dart';

Widget wrap(Widget child) => MaterialApp(
  theme: buildAppTheme(),
  home: child,
  routes: {'/plan': (_) => const PlanScreen()},
);

/// Use a typical phone screen (390 x 844 logical pixels).
void usePhoneSize(WidgetTester tester) {
  tester.view.physicalSize = const Size(1170, 2532);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
}

/// The page's main ListView (text fields contain their own Scrollables).
final page = find.byType(Scrollable).first;

/// Lets a page transition finish (screens with endless animations never "settle").
Future<void> settle(WidgetTester tester) async {
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 600));
}
