import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../data/app_store.dart';

/// Shared motion tokens so every animation in the app feels related.
class Motion {
  Motion._();

  static const fast = Duration(milliseconds: 160);
  static const medium = Duration(milliseconds: 320);
  static const slow = Duration(milliseconds: 560);

  /// Delay between items in a staggered entrance.
  static const stagger = Duration(milliseconds: 55);

  static const emphasized = Cubic(0.2, 0.0, 0.0, 1.0);

  /// True when the user turned off "Motion effects" in Settings.
  static bool get reduced => !AppStore.motionEnabled.value;
}

/// Fades and slides its child up into place, optionally after a [delay].
/// Used for staggered screen entrances.
class Reveal extends StatefulWidget {
  final Widget child;
  final Duration delay;
  final double offsetY;
  final Duration duration;

  const Reveal({
    super.key,
    required this.child,
    this.delay = Duration.zero,
    this.offsetY = 22,
    this.duration = Motion.slow,
  });

  @override
  State<Reveal> createState() => _RevealState();
}

class _RevealState extends State<Reveal> with SingleTickerProviderStateMixin {
  late final AnimationController _c;
  late final Animation<double> _t;

  @override
  void initState() {
    super.initState();
    final total = widget.delay + widget.duration;
    _c = AnimationController(vsync: this, duration: total);
    // The delay is part of the controller's timeline, so no timers are needed.
    final start = total.inMicroseconds == 0
        ? 0.0
        : widget.delay.inMicroseconds / total.inMicroseconds;
    _t = CurvedAnimation(
      parent: _c,
      curve: Interval(start, 1, curve: Motion.emphasized),
    );
    if (Motion.reduced) {
      _c.value = 1;
    } else {
      _c.forward();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _t,
      child: widget.child,
      builder: (context, child) => Opacity(
        opacity: _t.value.clamp(0.0, 1.0),
        child: Transform.translate(
          offset: Offset(0, widget.offsetY * (1 - _t.value)),
          child: child,
        ),
      ),
    );
  }
}

/// Gives any tappable surface a soft "press-in" scale.
/// It only listens to the pointer, so the child's own InkWell still handles the tap.
class Pressable extends StatefulWidget {
  final Widget child;
  final bool enabled;
  final double scale;

  const Pressable({
    super.key,
    required this.child,
    this.enabled = true,
    this.scale = 0.97,
  });

  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable> {
  bool _down = false;

  void _set(bool v) {
    if (!widget.enabled || _down == v) return;
    setState(() => _down = v);
  }

  @override
  Widget build(BuildContext context) {
    return Listener(
      onPointerDown: (_) => _set(true),
      onPointerUp: (_) => _set(false),
      onPointerCancel: (_) => _set(false),
      child: AnimatedScale(
        scale: _down ? widget.scale : 1,
        duration: _down ? const Duration(milliseconds: 90) : Motion.medium,
        curve: _down ? Curves.easeOut : Curves.easeOutBack,
        child: widget.child,
      ),
    );
  }
}

/// Light haptic tick for taps on primary controls.
void tapFeedback() {
  if (AppStore.hapticsEnabled.value) HapticFeedback.selectionClick();
}

/// Counts a number up from 0 (e.g. "04" scans, "91" best score).
/// Text that is not a number is shown as-is.
class AnimatedCount extends StatelessWidget {
  final String value;
  final TextStyle style;
  final int pad;

  const AnimatedCount(
    this.value, {
    super.key,
    required this.style,
    this.pad = 2,
  });

  @override
  Widget build(BuildContext context) {
    final target = int.tryParse(value);
    if (target == null) return Text(value, style: style);
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: target.toDouble()),
      duration: Motion.reduced
          ? Duration.zero
          : const Duration(milliseconds: 1100),
      curve: Curves.easeOutCubic,
      builder: (context, v, _) =>
          Text(v.round().toString().padLeft(pad, '0'), style: style),
    );
  }
}

/// A diagonal band of light that sweeps across its child every few seconds.
/// Used on the primary gradient buttons.
class Shimmer extends StatefulWidget {
  final Widget child;
  final BorderRadius borderRadius;
  final bool enabled;

  const Shimmer({
    super.key,
    required this.child,
    required this.borderRadius,
    this.enabled = true,
  });

  @override
  State<Shimmer> createState() => _ShimmerState();
}

class _ShimmerState extends State<Shimmer> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 3400),
  );

  @override
  void initState() {
    super.initState();
    AppStore.motionEnabled.addListener(_sync);
    _sync();
  }

  void _sync() {
    if (widget.enabled && !Motion.reduced) {
      _c.repeat();
    } else {
      _c.stop();
    }
  }

  @override
  void didUpdateWidget(covariant Shimmer oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.enabled != widget.enabled) _sync();
  }

  @override
  void dispose() {
    AppStore.motionEnabled.removeListener(_sync);
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        widget.child,
        Positioned.fill(
          child: IgnorePointer(
            child: ClipRRect(
              borderRadius: widget.borderRadius,
              child: AnimatedBuilder(
                animation: _c,
                builder: (context, _) {
                  // Sweep during the first 40% of the cycle, then rest.
                  final t = (_c.value / 0.4).clamp(0.0, 1.0);
                  if (t <= 0 || t >= 1) return const SizedBox.shrink();
                  return FractionalTranslation(
                    translation: Offset(
                      -1.2 + 2.4 * Curves.easeInOut.transform(t),
                      0,
                    ),
                    child: Transform(
                      transform: Matrix4.skewX(-0.35),
                      child: const DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            colors: [
                              Color(0x00FFFFFF),
                              Color(0x2EFFFFFF),
                              Color(0x00FFFFFF),
                            ],
                            stops: [0.35, 0.5, 0.65],
                          ),
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
          ),
        ),
      ],
    );
  }
}

/// A slowly rotating cyan → violet light that runs around a rounded border.
/// Used to make the home hero card feel alive.
class GlowBorder extends StatefulWidget {
  final Widget child;
  final double radius;
  final double width;

  const GlowBorder({
    super.key,
    required this.child,
    required this.radius,
    this.width = 1.4,
  });

  @override
  State<GlowBorder> createState() => _GlowBorderState();
}

class _GlowBorderState extends State<GlowBorder>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 6),
  );

  @override
  void initState() {
    super.initState();
    AppStore.motionEnabled.addListener(_sync);
    _sync();
  }

  void _sync() => Motion.reduced ? _c.stop() : _c.repeat();

  @override
  void dispose() {
    AppStore.motionEnabled.removeListener(_sync);
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return CustomPaint(
      foregroundPainter: _GlowBorderPainter(_c, widget.radius, widget.width),
      child: widget.child,
    );
  }
}

class _GlowBorderPainter extends CustomPainter {
  final Animation<double> anim;
  final double radius;
  final double width;

  _GlowBorderPainter(this.anim, this.radius, this.width) : super(repaint: anim);

  @override
  void paint(Canvas canvas, Size size) {
    final rrect = RRect.fromRectAndRadius(
      (Offset.zero & size).deflate(width / 2),
      Radius.circular(radius),
    );
    final shader = SweepGradient(
      transform: GradientRotation(anim.value * 2 * math.pi),
      colors: const [
        Color(0x143B82F6),
        Color(0xCC60A5FA),
        Color(0x663B82F6),
        Color(0x143B82F6),
        Color(0x143B82F6),
      ],
      stops: const [0, 0.12, 0.26, 0.42, 1],
    ).createShader(Offset.zero & size);

    // Soft glow pass, then the crisp line.
    canvas.drawRRect(
      rrect,
      Paint()
        ..shader = shader
        ..style = PaintingStyle.stroke
        ..strokeWidth = width * 3
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 4),
    );
    canvas.drawRRect(
      rrect,
      Paint()
        ..shader = shader
        ..style = PaintingStyle.stroke
        ..strokeWidth = width,
    );
  }

  @override
  bool shouldRepaint(covariant _GlowBorderPainter old) => false;
}

/// Page transition used for every pushed screen: the new page rises and
/// fades in while the old one recedes slightly.
class PremiumPageTransitionsBuilder extends PageTransitionsBuilder {
  const PremiumPageTransitionsBuilder();

  @override
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) {
    final inCurve = CurvedAnimation(
      parent: animation,
      curve: Motion.emphasized,
      reverseCurve: Curves.easeInCubic,
    );
    final outCurve = CurvedAnimation(
      parent: secondaryAnimation,
      curve: Motion.emphasized,
    );

    return ScaleTransition(
      scale: Tween(begin: 1.0, end: 0.94).animate(outCurve),
      child: FadeTransition(
        opacity: inCurve,
        child: SlideTransition(
          position: Tween(
            begin: const Offset(0, 0.06),
            end: Offset.zero,
          ).animate(inCurve),
          child: ScaleTransition(
            scale: Tween(begin: 0.98, end: 1.0).animate(inCurve),
            child: child,
          ),
        ),
      ),
    );
  }
}

/// A route that simply cross-fades (used after the splash screen).
class FadeRoute<T> extends PageRouteBuilder<T> {
  FadeRoute(Widget page)
    : super(
        transitionDuration: const Duration(milliseconds: 700),
        pageBuilder: (_, _, _) => page,
        transitionsBuilder: (_, a, _, child) => FadeTransition(
          opacity: CurvedAnimation(parent: a, curve: Curves.easeOut),
          child: child,
        ),
      );
}
