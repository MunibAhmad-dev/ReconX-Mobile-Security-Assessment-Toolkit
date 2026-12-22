import 'package:flutter/foundation.dart';

/// Where the ReconX server is.
///
/// Default: the Express server on this computer. Inside the Android emulator
/// that computer is reached as 10.0.2.2. For a real phone or a deployed server:
///   flutter run --dart-define=API_URL=https://api.example.com
class AppConfig {
  AppConfig._();

  static const _fromBuild = String.fromEnvironment('API_URL');

  static final String apiUrl = _fromBuild.isNotEmpty
      ? _fromBuild.replaceAll(RegExp(r'/+$'), '')
      : (!kIsWeb && defaultTargetPlatform == TargetPlatform.android)
      ? 'http://10.0.2.2:4000'
      : 'http://localhost:4000';

  /// The practice target runs next to a local server only.
  static final bool hasPracticeTarget = const {
    'localhost',
    '127.0.0.1',
    '10.0.2.2',
  }.contains(Uri.parse(apiUrl).host);
}
