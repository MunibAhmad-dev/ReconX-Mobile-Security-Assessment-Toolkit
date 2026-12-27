import 'package:flutter/widgets.dart';

/// Keeps a part of a long, scrolling screen alive while it is out of view.
/// A form needs this: its fields must still exist when the button is pressed.
class StayLoaded extends StatefulWidget {
  final Widget child;

  const StayLoaded({super.key, required this.child});

  @override
  State<StayLoaded> createState() => _StayLoadedState();
}

class _StayLoadedState extends State<StayLoaded>
    with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return widget.child;
  }
}
