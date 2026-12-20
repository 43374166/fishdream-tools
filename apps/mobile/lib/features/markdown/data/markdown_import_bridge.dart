import 'package:flutter/foundation.dart';

class ImportedMarkdownPayload {
  const ImportedMarkdownPayload({required this.markdown, required this.source});

  final String markdown;
  final String source;
}

/// Lets the persistent MD-to-image tab pick up content imported from a
/// photography or video plan workspace without rebuilding the whole app shell.
final ValueNotifier<ImportedMarkdownPayload?> markdownImageImportRequests =
    ValueNotifier<ImportedMarkdownPayload?>(null);

void requestMarkdownImageImport({
  required String markdown,
  required String source,
}) {
  markdownImageImportRequests.value = ImportedMarkdownPayload(
    markdown: markdown,
    source: source,
  );
}
