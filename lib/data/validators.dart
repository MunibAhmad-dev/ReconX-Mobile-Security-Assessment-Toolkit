/// Form validation rules used by every form in the app.
/// Each function returns an error message, or null when the value is valid
/// (the signature Flutter's `TextFormField.validator` expects).
class Validators {
  Validators._();

  static final _email = RegExp(r'^[\w.+-]+@[\w-]+(\.[\w-]+)+$');
  static final _domain = RegExp(
    r'^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$',
  );
  static final _ipv4 = RegExp(r'^(\d{1,3}\.){3}\d{1,3}$');
  static final _practice = RegExp(r'^localhost:\d{2,5}$');

  static String? required(String? value, String field) {
    if (value == null || value.trim().isEmpty) return '$field is required';
    return null;
  }

  static String? name(String? value) {
    final error = required(value, 'Name');
    if (error != null) return error;
    if (value!.trim().length < 2) return 'Name must be at least 2 characters';
    return null;
  }

  static String? email(String? value) {
    final error = required(value, 'Email');
    if (error != null) return error;
    if (!_email.hasMatch(value!.trim())) {
      return 'Enter a valid email, e.g. name@example.com';
    }
    return null;
  }

  static String? password(String? value) {
    if (value == null || value.isEmpty) return 'Password is required';
    if (value.length < 8) return 'Password must be at least 8 characters';
    return null;
  }

  static String? code(String? value) =>
      (value ?? '').trim().length < 6 ? 'Enter the code' : null;

  static String? webAddress(String? value) {
    final uri = Uri.tryParse((value ?? '').trim());
    if (uri == null || !uri.isScheme('https') && !uri.isScheme('http')) {
      return 'Enter a full address, e.g. https://example.com/hooks';
    }
    return uri.host.isEmpty ? 'Enter a full address' : null;
  }

  /// Turns "https://Example.com/path" into "example.com".
  static String cleanTarget(String raw) {
    var t = raw.trim().toLowerCase();
    t = t.replaceFirst(RegExp(r'^https?://'), '');
    final slash = t.indexOf('/');
    if (slash != -1) t = t.substring(0, slash);
    return t.replaceFirst(RegExp(r'[?#].*$'), '');
  }

  static String? target(String? value) {
    if (value == null || value.trim().isEmpty) {
      return 'Enter a target domain or URL';
    }
    final t = cleanTarget(value);
    // First check only; the server decides what may really be scanned.
    if (_practice.hasMatch(t) || _ipv4.hasMatch(t) || _domain.hasMatch(t)) {
      return null;
    }
    return 'Enter a valid domain, e.g. example.com';
  }
}
