import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:reconx/screens/coverage_section.dart';
import 'package:reconx/widgets/pill_tabs.dart';

Future<void> _show(WidgetTester tester, Widget child, {double text = 1}) async {
  tester.view.physicalSize = const Size(320, 640);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    MaterialApp(
      home: MediaQuery(
        data: MediaQueryData(textScaler: TextScaler.linear(text)),
        child: Scaffold(body: SingleChildScrollView(child: child)),
      ),
    ),
  );
}

void main() {
  testWidgets('shows checked pages, the limit and more pages on request', (
    tester,
  ) async {
    await _show(
      tester,
      CoverageSection({
        'pages': {
          'checked': 100,
          'found': 126,
          'notChecked': 26,
          'broken': 0,
          'note': 'The limit of 100 pages was reached.',
          'pages': [
            {'path': '/contact', 'status': 200, 'issues': 2},
            for (var i = 1; i < 100; i++)
              {'path': '/products/$i', 'status': 200, 'issues': 0},
          ],
        },
      }),
    );
    expect(find.text('100 checked'), findsOneWidget);
    expect(find.text('The limit of 100 pages was reached.'), findsOneWidget);
    expect(
      find.textContaining('2 issue'),
      findsNothing,
    ); // badges are upper case
    expect(find.text('2 ISSUES'), findsOneWidget);
    expect(find.text('/products/99'), findsNothing);

    await tester.ensureVisible(find.text('Show more (80)'));
    await tester.tap(find.text('Show more (80)'));
    await tester.pump();
    expect(find.text('/products/99'), findsOneWidget);
  });

  testWidgets('lists open API endpoints first and explains the others', (
    tester,
  ) async {
    await _show(
      tester,
      const CoverageSection({
        'apis': {
          'spec': 'https://shop.example.com/openapi.json',
          'title': 'Shop API',
          'total': 3,
          'called': 2,
          'endpoints': [
            {
              'method': 'POST',
              'path': '/orders',
              'result': 'not-called',
              'note': 'Could change data',
            },
            {
              'method': 'GET',
              'path': '/customers',
              'result': 'protected',
              'status': 401,
            },
            {
              'method': 'GET',
              'path': '/orders',
              'result': 'open',
              'status': 200,
            },
          ],
        },
      }),
      text: 1.5,
    );
    expect(tester.takeException(), isNull);
    double y(String text) => tester.getTopLeft(find.text(text)).dy;
    expect(y('GET /orders') < y('GET /customers'), isTrue);
    expect(y('GET /customers') < y('POST /orders'), isTrue);
    expect(find.text('Could change data'), findsOneWidget);
  });

  testWidgets('five tabs fit on a small phone with large text', (tester) async {
    await _show(
      tester,
      PillTabs(
        tabs: const ['Findings', 'Pages', 'DNS', 'Web', 'Tech'],
        selected: 0,
        onChanged: (_) {},
      ),
      text: 2,
    );
    expect(tester.takeException(), isNull);
  });
}
