import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:multi_ai_platform/app.dart';

void main() {
  testWidgets('app bootstraps its providers', (tester) async {
    await tester.pumpWidget(const MultiAiApp());
    expect(find.byType(CircularProgressIndicator), findsOneWidget);
  });
}
