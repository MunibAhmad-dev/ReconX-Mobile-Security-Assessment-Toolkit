import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Remembers the refresh token between app starts.
abstract interface class TokenStore {
  Future<String?> read();
  Future<void> write(String token);
  Future<void> clear();
}

/// Encrypted storage (Android Keystore / iOS Keychain).
class SecureTokenStore implements TokenStore {
  static const _key = 'refresh_token';
  final _storage = const FlutterSecureStorage();

  @override
  Future<String?> read() async {
    try {
      return await _storage.read(key: _key);
    } catch (_) {
      return null; // unreadable storage means: ask the user to sign in
    }
  }

  @override
  Future<void> write(String token) => _storage.write(key: _key, value: token);

  @override
  Future<void> clear() => _storage.delete(key: _key);
}

/// Used by tests.
class MemoryTokenStore implements TokenStore {
  String? token;
  MemoryTokenStore([this.token]);

  @override
  Future<String?> read() async => token;
  @override
  Future<void> write(String token) async => this.token = token;
  @override
  Future<void> clear() async => token = null;
}
