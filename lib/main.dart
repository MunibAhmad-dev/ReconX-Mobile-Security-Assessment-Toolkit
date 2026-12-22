import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'data/app_store.dart';
import 'screens/plan_screen.dart';
import 'screens/sign_in_screen.dart';
import 'screens/splash_screen.dart';
import 'theme/app_theme.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  // Light status-bar icons on the dark background.
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.light,
      statusBarBrightness: Brightness.dark,
    ),
  );
  runApp(const ReconXApp());
}

class ReconXApp extends StatefulWidget {
  const ReconXApp({super.key});

  @override
  State<ReconXApp> createState() => _ReconXAppState();
}

class _ReconXAppState extends State<ReconXApp> {
  final _navigator = GlobalKey<NavigatorState>();

  @override
  void initState() {
    super.initState();
    AppStore.api.client.onSessionExpired = _onSessionExpired;
  }

  /// The server ended the session: return to sign-in from any screen.
  void _onSessionExpired() {
    if (AppStore.user.value == null) return; // the splash screen handles this
    AppStore.forgetUser();
    _navigator.currentState?.pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const SignInScreen()),
      (route) => false,
    );
    final context = _navigator.currentContext;
    if (context != null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Your session has expired. Please sign in again.'),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      navigatorKey: _navigator,
      title: 'ReconX',
      debugShowCheckedModeBanner: false,
      theme: buildAppTheme(),
      home: const SplashScreen(),
      // Opened by name, because any screen can reach a plan limit.
      routes: {'/plan': (_) => const PlanScreen()},
    );
  }
}
