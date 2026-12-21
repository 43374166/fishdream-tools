import 'package:flutter/material.dart';

class PlanSelectField<T> extends StatelessWidget {
  const PlanSelectField({
    super.key,
    required this.label,
    required this.value,
    required this.items,
    required this.onChanged,
    this.prefixIcon,
  });

  final String label;
  final T value;
  final List<DropdownMenuItem<T>> items;
  final ValueChanged<T?> onChanged;
  final IconData? prefixIcon;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final radius = BorderRadius.circular(14);
    final fillColor = Color.alphaBlend(
      scheme.primary.withValues(alpha: 0.035),
      scheme.surfaceContainerLowest,
    );
    return InputDecorator(
      decoration: InputDecoration(
        labelText: label,
        prefixIcon: prefixIcon == null
            ? null
            : Icon(prefixIcon, size: 20, color: scheme.primary),
        filled: true,
        fillColor: fillColor,
        contentPadding: EdgeInsets.fromLTRB(
          prefixIcon == null ? 13 : 10,
          4,
          8,
          4,
        ),
        border: OutlineInputBorder(
          borderRadius: radius,
          borderSide: BorderSide(color: scheme.outlineVariant),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: radius,
          borderSide: BorderSide(
            color: scheme.outlineVariant.withValues(alpha: 0.86),
          ),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: radius,
          borderSide: BorderSide(
            color: scheme.primary.withValues(alpha: 0.72),
            width: 1.5,
          ),
        ),
        floatingLabelStyle: TextStyle(
          color: scheme.primary,
          fontWeight: FontWeight.w700,
        ),
      ),
      child: DropdownButtonHideUnderline(
        child: DropdownButton<T>(
          value: value,
          isExpanded: true,
          isDense: true,
          itemHeight: 48,
          menuMaxHeight: 320,
          dropdownColor: scheme.surfaceContainerHigh,
          borderRadius: BorderRadius.circular(16),
          icon: Container(
            width: 29,
            height: 29,
            decoration: BoxDecoration(
              color: scheme.primary.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(9),
              border: Border.all(color: scheme.primary.withValues(alpha: 0.22)),
            ),
            child: Icon(
              Icons.keyboard_arrow_down_rounded,
              size: 19,
              color: scheme.primary,
            ),
          ),
          style: TextStyle(
            color: scheme.onSurface,
            fontSize: 13.5,
            fontWeight: FontWeight.w600,
          ),
          items: items,
          onChanged: onChanged,
        ),
      ),
    );
  }
}
