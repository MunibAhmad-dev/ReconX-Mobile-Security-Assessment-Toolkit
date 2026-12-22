import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;

import 'token_store.dart';

/// A failed request, with a message that can be shown to the user.
class ApiException implements Exception {
  final String code;
  final String message;

  /// Errors for single form fields, e.g. {'email': 'Email is already registered'}.
  final Map<String, String> fields;

  const ApiException(this.code, this.message, [this.fields = const {}]);

  bool get isOffline => code == 'offline';

  @override
  String toString() => message;
}

/// Sends requests to the Express API: adds the access token, renews it when it
/// expires, and turns every failure into an [ApiException].
class ApiClient {
  final String baseUrl;
  final http.Client _http;
  final TokenStore _tokens;

  /// Called when the session can no longer be renewed.
  void Function()? onSessionExpired;

  String? _accessToken;
  Future<Map<String, dynamic>>? _renewing;

  /// Shown to the user in the list of signed-in devices.
  static final _device = kIsWeb
      ? 'ReconX web app'
      : 'ReconX app on ${defaultTargetPlatform.name}';

  static const _timeout = Duration(seconds: 25);

  ApiClient({required this.baseUrl, http.Client? client, TokenStore? tokens})
    : _http = client ?? http.Client(),
      _tokens = tokens ?? SecureTokenStore();

  Future<bool> get hasSession async => await _tokens.read() != null;

  Future<void> saveSession(Map<String, dynamic> json) async {
    _accessToken = json['accessToken'] as String;
    await _tokens.write(json['refreshToken'] as String);
  }

  Future<void> clearSession() async {
    _accessToken = null;
    await _tokens.clear();
  }

  Future<String?> readRefreshToken() => _tokens.read();

  /// Sends a request and returns the decoded JSON (empty for 204 responses).
  Future<Map<String, dynamic>> send(
    String method,
    String path, {
    Map<String, dynamic>? body,
    bool auth = true,
  }) async {
    final bytes = await sendForBytes(method, path, body: body, auth: auth);
    if (bytes.isEmpty) return const {};
    try {
      return jsonDecode(utf8.decode(bytes)) as Map<String, dynamic>;
    } on FormatException {
      throw _unexpected;
    }
  }

  Future<Uint8List> sendForBytes(
    String method,
    String path, {
    Map<String, dynamic>? body,
    bool auth = true,
  }) async {
    final response = await _guard(() async {
      final streamed = await _open(method, path, body: body, auth: auth);
      return http.Response.fromStream(streamed);
    });
    if (response.statusCode >= 400) throw _parseError(response.body);
    return response.bodyBytes;
  }

  /// Opens a server-sent event stream and yields (event, data) pairs.
  Stream<(String, Map<String, dynamic>)> events(String path) async* {
    final response = await _guard(() => _open('GET', path));
    if (response.statusCode != 200) {
      throw _parseError(await response.stream.bytesToString());
    }
    var event = 'message';
    try {
      // The server sends a heartbeat every 15 s, so 40 s of silence means the
      // connection is gone.
      final lines = response.stream
          .timeout(const Duration(seconds: 40))
          .transform(utf8.decoder)
          .transform(const LineSplitter());
      await for (final line in lines) {
        if (line.startsWith('event: ')) {
          event = line.substring(7);
        } else if (line.startsWith('data: ')) {
          yield (event, jsonDecode(line.substring(6)) as Map<String, dynamic>);
          event = 'message';
        }
      }
    } on ApiException {
      rethrow;
    } catch (_) {
      throw _offline;
    }
  }

  Future<http.StreamedResponse> _open(
    String method,
    String path, {
    Map<String, dynamic>? body,
    bool auth = true,
  }) async {
    Future<http.StreamedResponse> attempt() {
      final request = http.Request(method, Uri.parse('$baseUrl$path'));
      request.headers['x-reconx-client'] = _device;
      if (auth) request.headers['authorization'] = 'Bearer $_accessToken';
      if (body != null) {
        request.headers['content-type'] = 'application/json';
        request.body = jsonEncode(body);
      }
      return _http.send(request);
    }

    if (auth && _accessToken == null) await renewSession();
    var response = await attempt();
    if (auth && response.statusCode == 401) {
      await response.stream.drain<void>();
      await renewSession();
      response = await attempt();
    }
    return response;
  }

  /// Gets new tokens. Requests that expire at the same moment share one
  /// renewal, because each refresh token can be used only once.
  Future<Map<String, dynamic>> renewSession() =>
      _renewing ??= _renew().whenComplete(() => _renewing = null);

  Future<Map<String, dynamic>> _renew() async {
    final token = await _tokens.read();
    if (token == null) {
      onSessionExpired?.call();
      throw const ApiException('unauthorized', 'Please sign in again.');
    }
    final response = await _guard(
      () => _http.post(
        Uri.parse('$baseUrl/api/auth/refresh'),
        headers: {'content-type': 'application/json'},
        body: jsonEncode({'refreshToken': token}),
      ),
    );
    if (response.statusCode == 401) {
      await clearSession();
      onSessionExpired?.call();
      throw _parseError(response.body);
    }
    if (response.statusCode != 200) throw _parseError(response.body);
    final json = jsonDecode(response.body) as Map<String, dynamic>;
    await saveSession(json);
    return json;
  }

  static const _offline = ApiException(
    'offline',
    'Cannot reach the ReconX server. Check your connection and try again.',
  );
  static const _unexpected = ApiException(
    'server_error',
    'The server sent an unexpected answer. Try again later.',
  );

  Future<T> _guard<T>(Future<T> Function() request) async {
    try {
      return await request().timeout(_timeout);
    } on ApiException {
      rethrow;
    } catch (_) {
      throw _offline; // no network, refused, timed out
    }
  }

  static ApiException _parseError(String body) {
    try {
      final error = (jsonDecode(body) as Map)['error'] as Map;
      return ApiException(
        error['code'] as String,
        error['message'] as String,
        ((error['fields'] as Map?) ?? const {}).cast<String, String>(),
      );
    } catch (_) {
      return _unexpected;
    }
  }
}
