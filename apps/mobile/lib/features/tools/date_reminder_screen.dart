import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/widgets/motion.dart';
import '../../core/widgets/premium_widgets.dart';
import 'utils/date_tool_utils.dart';
import 'widgets/lunar_date_summary.dart';
import 'widgets/tool_components.dart';

enum _DateToolTab { countdown, offset, reminders }

class DateReminderScreen extends StatefulWidget {
  const DateReminderScreen({super.key});

  @override
  State<DateReminderScreen> createState() => _DateReminderScreenState();
}

class _DateReminderScreenState extends State<DateReminderScreen> {
  static const _stateKey = 'date_tools_state_v1';
  static const _eventColors = [
    Color(0xFFF97316),
    Color(0xFFEF4444),
    Color(0xFFEAB308),
    Color(0xFF22C55E),
    Color(0xFF14B8A6),
    Color(0xFF8B5CF6),
    Color(0xFFEC4899),
    Color(0xFF3B82F6),
  ];

  final _eventTitle = TextEditingController();
  final _eventNote = TextEditingController();
  final _offsetController = TextEditingController(text: '100');
  _DateToolTab _tab = _DateToolTab.countdown;
  final DateTime _today = dateOnly(DateTime.now());
  DateTime _targetDate = addCalendarDays(dateOnly(DateTime.now()), 30);
  DateTime _baseDate = dateOnly(DateTime.now());
  DateTime _reminderDate = dateOnly(DateTime.now());
  int _eventColorValue = _eventColors.first.toARGB32();
  List<DateReminderEvent> _events = [];
  bool _initialized = false;

  @override
  void initState() {
    super.initState();
    _restoreState();
    _offsetController.addListener(_onOffsetChanged);
  }

  @override
  void dispose() {
    _offsetController.removeListener(_onOffsetChanged);
    _eventTitle.dispose();
    _eventNote.dispose();
    _offsetController.dispose();
    super.dispose();
  }

  void _onOffsetChanged() {
    if (_initialized && mounted) setState(() {});
  }

  Future<void> _restoreState() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_stateKey);
    if (raw != null && raw.isNotEmpty) {
      try {
        final map = (jsonDecode(raw) as Map).cast<String, dynamic>();
        _targetDate =
            dateFromKey(map['targetDate']?.toString() ?? '') ?? _targetDate;
        _baseDate = dateFromKey(map['baseDate']?.toString() ?? '') ?? _baseDate;
        _reminderDate =
            dateFromKey(map['reminderDate']?.toString() ?? '') ?? _reminderDate;
        final offset = int.tryParse(map['offsetDays']?.toString() ?? '');
        if (offset != null) _offsetController.text = '$offset';
        final rawEvents = map['events'];
        _events = [
          if (rawEvents is List)
            for (final item in rawEvents)
              if (item is Map)
                DateReminderEvent.fromJson(item.cast<String, dynamic>()),
        ];
      } catch (_) {
        // Keep defaults if local state is corrupted.
      }
    }
    if (mounted) {
      setState(() => _initialized = true);
    }
  }

  Future<void> _saveState() async {
    if (!_initialized) return;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _stateKey,
      jsonEncode({
        'targetDate': dateKey(_targetDate),
        'baseDate': dateKey(_baseDate),
        'reminderDate': dateKey(_reminderDate),
        'offsetDays': int.tryParse(_offsetController.text.trim()) ?? 0,
        'events': _events.map((event) => event.toJson()).toList(),
      }),
    );
  }

  Future<DateTime?> _pickDate(DateTime initial, String helpText) async {
    return showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(1970),
      lastDate: DateTime(2100, 12, 31),
      helpText: helpText,
      cancelText: '取消',
      confirmText: '确定',
    );
  }

  Future<void> _chooseTarget() async {
    final picked = await _pickDate(_targetDate, '选择倒计时目标日期');
    if (picked == null) return;
    setState(() => _targetDate = dateOnly(picked));
    await _saveState();
  }

  Future<void> _chooseBase() async {
    final picked = await _pickDate(_baseDate, '选择起算日期');
    if (picked == null) return;
    setState(() => _baseDate = dateOnly(picked));
    await _saveState();
  }

  Future<void> _chooseReminderDate() async {
    final picked = await _pickDate(_reminderDate, '选择提醒日期');
    if (picked == null) return;
    setState(() => _reminderDate = dateOnly(picked));
    await _saveState();
  }

  void _setQuickTarget(int days) {
    setState(() => _targetDate = addCalendarDays(_today, days));
    _saveState();
  }

  void _setOffset(int value) {
    _offsetController.text = '$value';
    _offsetController.selection = TextSelection.collapsed(
      offset: _offsetController.text.length,
    );
    _saveState();
  }

  Future<void> _addEvent() async {
    final title = _eventTitle.text.trim();
    if (title.isEmpty) {
      showToolMessage(context, '请输入提醒或纪念日名称');
      return;
    }
    final event = DateReminderEvent(
      id: '${DateTime.now().microsecondsSinceEpoch}',
      date: dateKey(_reminderDate),
      title: title,
      note: _eventNote.text.trim(),
      colorValue: _eventColorValue,
    );
    setState(() {
      _events = [..._events, event];
      _eventTitle.clear();
      _eventNote.clear();
    });
    await _saveState();
    if (mounted) {
      showToolMessage(context, '已添加到 ${formatChineseDate(_reminderDate)}');
    }
  }

  Future<void> _removeEvent(String id) async {
    setState(() => _events = _events.where((event) => event.id != id).toList());
    await _saveState();
  }

  @override
  Widget build(BuildContext context) {
    return ToolPageScaffold(
      title: '日期提醒',
      subtitle: '查看今天、计算重要日子的倒计时、推算日期，并在本机保存纪念日与提醒。',
      icon: Icons.calendar_month_rounded,
      accent: const Color(0xFFF0713A),
      badge: '自动保存到本机',
      children: [
        _buildTodayCard(context),
        ToolSegment<_DateToolTab>(
          value: _tab,
          options: const [
            (_DateToolTab.countdown, '倒计时'),
            (_DateToolTab.offset, '日期推算'),
            (_DateToolTab.reminders, '纪念日'),
          ],
          onChanged: (value) => setState(() => _tab = value),
        ),
        FadeSlideSwitcher(
          child: switch (_tab) {
            _DateToolTab.countdown => _buildCountdown(context),
            _DateToolTab.offset => _buildOffset(context),
            _DateToolTab.reminders => _buildReminders(context),
          },
        ),
      ],
    );
  }

  Widget _buildTodayCard(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final now = DateTime.now();
    final startOfYear = DateTime(_today.year, 1, 1);
    final nextYear = DateTime(_today.year + 1, 1, 1);
    final passed = daysBetweenDates(startOfYear, _today) + 1;
    final remaining = daysBetweenDates(_today, addCalendarDays(nextYear, -1));
    final progress = (passed / (passed + remaining)).clamp(0, 1).toDouble();
    return PremiumCard(
      padding: const EdgeInsets.all(17),
      gradient: LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [
          const Color(0xFFFF8A4C).withValues(alpha: 0.18),
          scheme.surface.withValues(alpha: 0.92),
        ],
      ),
      borderColor: const Color(0xFFFF8A4C).withValues(alpha: 0.23),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 44,
                height: 44,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: const Color(0xFFFF8A4C).withValues(alpha: 0.16),
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Text(
                  '${_today.day}',
                  style: const TextStyle(
                    color: Color(0xFFF0713A),
                    fontSize: 18,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      formatChineseDate(_today),
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      '${_today.year} 年第 $passed 天 · 今年还剩 $remaining 天',
                      style: TextStyle(
                        color: scheme.onSurfaceVariant,
                        fontSize: 11.5,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          ClipRRect(
            borderRadius: BorderRadius.circular(99),
            child: LinearProgressIndicator(
              value: progress,
              minHeight: 7,
              color: const Color(0xFFF0713A),
            ),
          ),
          const SizedBox(height: 12),
          LunarDateSummary(
            date: now,
            includeTime: true,
            accent: const Color(0xFFF0713A),
          ),
        ],
      ),
    );
  }

  Widget _buildCountdown(BuildContext context) {
    final diff = daysBetweenDates(_today, _targetDate);
    final accent = const Color(0xFFF0713A);
    final scheme = Theme.of(context).colorScheme;
    return Column(
      key: const ValueKey('countdown'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ToolSectionCard(
          title: '目标日期',
          icon: Icons.event_available_rounded,
          trailing: TextButton(
            onPressed: _chooseTarget,
            child: const Text('选择日期'),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                formatChineseDate(_targetDate),
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 10),
              LunarDateSummary(date: _targetDate, accent: accent),
              const SizedBox(height: 11),
              Wrap(
                spacing: 7,
                runSpacing: 7,
                children: [
                  for (final days in const [7, 30, 100, 365, 520, 1314])
                    ActionChip(
                      label: Text('+$days 天'),
                      onPressed: () => _setQuickTarget(days),
                    ),
                ],
              ),
            ],
          ),
        ),
        PremiumCard(
          padding: const EdgeInsets.symmetric(vertical: 25, horizontal: 16),
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [
              accent.withValues(alpha: 0.18),
              scheme.surface.withValues(alpha: 0.92),
            ],
          ),
          borderColor: accent.withValues(alpha: 0.24),
          child: Column(
            children: [
              Text(
                diff > 0
                    ? '距离目标还有'
                    : diff == 0
                    ? '目标日就是'
                    : '目标日已经过去',
                style: TextStyle(
                  color: scheme.onSurfaceVariant,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                '${diff.abs()}',
                style: TextStyle(
                  color: accent,
                  fontSize: 64,
                  height: 1,
                  fontWeight: FontWeight.w900,
                  letterSpacing: -2,
                ),
              ),
              const SizedBox(height: 5),
              Text(
                diff == 0 ? '今天' : '天',
                style: TextStyle(
                  color: scheme.onSurfaceVariant,
                  fontWeight: FontWeight.w700,
                ),
              ),
              if (diff.abs() >= 7) ...[
                const SizedBox(height: 10),
                Text(
                  '约 ${(diff.abs() / 7).toStringAsFixed(1)} 周 · 约 ${(diff.abs() / 30).toStringAsFixed(1)} 个月',
                  style: TextStyle(
                    color: scheme.onSurfaceVariant,
                    fontSize: 11.5,
                  ),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildOffset(BuildContext context) {
    final offset = int.tryParse(_offsetController.text.trim()) ?? 0;
    final result = addCalendarDays(_baseDate, offset);
    final scheme = Theme.of(context).colorScheme;
    return Column(
      key: const ValueKey('offset'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ToolSectionCard(
          title: '起算日期',
          icon: Icons.today_rounded,
          trailing: TextButton(
            onPressed: _chooseBase,
            child: const Text('选择日期'),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                formatChineseDate(_baseDate),
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 10),
              LunarDateSummary(date: _baseDate),
            ],
          ),
        ),
        ToolSectionCard(
          title: '往前或往后推算',
          subtitle: '正数向后推算，负数向前推算',
          icon: Icons.compare_arrows_rounded,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  IconButton.outlined(
                    onPressed: () => _setOffset(offset - 1),
                    icon: const Icon(Icons.remove_rounded),
                  ),
                  const SizedBox(width: 9),
                  Expanded(
                    child: TextField(
                      controller: _offsetController,
                      keyboardType: const TextInputType.numberWithOptions(
                        signed: true,
                      ),
                      textAlign: TextAlign.center,
                      inputFormatters: [
                        FilteringTextInputFormatter.allow(
                          RegExp(r'^-?\d{0,5}'),
                        ),
                      ],
                      decoration: const InputDecoration(
                        labelText: '相差天数',
                        suffixText: '天',
                      ),
                    ),
                  ),
                  const SizedBox(width: 9),
                  IconButton.filledTonal(
                    onPressed: () => _setOffset(offset + 1),
                    icon: const Icon(Icons.add_rounded),
                  ),
                ],
              ),
              const SizedBox(height: 11),
              Wrap(
                spacing: 7,
                runSpacing: 7,
                children: [
                  for (final value in const [-365, -30, -7, 7, 30, 100, 365])
                    ActionChip(
                      label: Text(value > 0 ? '+$value 天' : '$value 天'),
                      onPressed: () => _setOffset(value),
                    ),
                ],
              ),
            ],
          ),
        ),
        PremiumCard(
          padding: const EdgeInsets.all(20),
          backgroundColor: scheme.primary.withValues(alpha: 0.08),
          borderColor: scheme.primary.withValues(alpha: 0.2),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                '推算结果',
                style: TextStyle(
                  color: scheme.onSurfaceVariant,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                formatChineseDate(result),
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: scheme.primary,
                  fontSize: 23,
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.4,
                ),
              ),
              const SizedBox(height: 7),
              Text(
                dateKey(result),
                style: TextStyle(
                  color: scheme.onSurfaceVariant,
                  fontFamily: 'monospace',
                  fontSize: 12.5,
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 12),
              LunarDateSummary(date: result),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildReminders(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final sorted = [..._events]..sort((a, b) => a.date.compareTo(b.date));
    final upcoming = sorted.where((event) {
      final date = dateFromKey(event.date);
      return date != null && daysBetweenDates(_today, date) >= 0;
    }).toList();
    final past = sorted.where((event) {
      final date = dateFromKey(event.date);
      return date == null || daysBetweenDates(_today, date) < 0;
    }).toList();
    return Column(
      key: const ValueKey('reminders'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ToolSectionCard(
          title: '添加纪念日 / 提醒',
          icon: Icons.add_alert_outlined,
          trailing: TextButton(
            onPressed: _chooseReminderDate,
            child: Text('${_reminderDate.month}月${_reminderDate.day}日'),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                formatChineseDate(_reminderDate),
                style: TextStyle(
                  color: scheme.primary,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 9),
              LunarDateSummary(
                date: _reminderDate,
                accent: scheme.primary,
                dense: true,
              ),
              const SizedBox(height: 11),
              TextField(
                controller: _eventTitle,
                maxLength: 60,
                decoration: const InputDecoration(
                  labelText: '名称',
                  hintText: '例如：生日、纪念日、项目截止日',
                  counterText: '',
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _eventNote,
                maxLength: 160,
                maxLines: 2,
                decoration: const InputDecoration(
                  labelText: '备注（选填）',
                  counterText: '',
                ),
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final color in _eventColors)
                    GestureDetector(
                      onTap: () =>
                          setState(() => _eventColorValue = color.toARGB32()),
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 170),
                        width: 30,
                        height: 30,
                        decoration: BoxDecoration(
                          color: color,
                          shape: BoxShape.circle,
                          border: Border.all(
                            color: _eventColorValue == color.toARGB32()
                                ? scheme.onSurface
                                : Colors.transparent,
                            width: 2.5,
                          ),
                        ),
                        child: _eventColorValue == color.toARGB32()
                            ? const Icon(
                                Icons.check_rounded,
                                color: Colors.white,
                                size: 17,
                              )
                            : null,
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 13),
              FilledButton.icon(
                onPressed: _addEvent,
                icon: const Icon(Icons.add_rounded, size: 18),
                label: const Text('添加到日历提醒'),
              ),
            ],
          ),
        ),
        if (_events.isEmpty)
          PremiumCard(
            padding: const EdgeInsets.all(24),
            child: Column(
              children: [
                Icon(
                  Icons.event_note_outlined,
                  size: 36,
                  color: scheme.onSurfaceVariant,
                ),
                const SizedBox(height: 9),
                const Text(
                  '还没有保存的纪念日',
                  style: TextStyle(fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 5),
                Text(
                  '添加后会自动保存在本机，随时查看倒计时。',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: scheme.onSurfaceVariant,
                    fontSize: 12,
                  ),
                ),
              ],
            ),
          )
        else ...[
          if (upcoming.isNotEmpty) ...[
            _EventGroup(
              title: '即将到来 · ${upcoming.length}',
              events: upcoming,
              today: _today,
              onDelete: _removeEvent,
            ),
          ],
          if (past.isNotEmpty) ...[
            _EventGroup(
              title: '已过去 · ${past.length}',
              events: past,
              today: _today,
              onDelete: _removeEvent,
            ),
          ],
        ],
      ],
    );
  }
}

class _EventGroup extends StatelessWidget {
  const _EventGroup({
    required this.title,
    required this.events,
    required this.today,
    required this.onDelete,
  });

  final String title;
  final List<DateReminderEvent> events;
  final DateTime today;
  final ValueChanged<String> onDelete;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return ToolSectionCard(
      title: title,
      icon: Icons.event_note_rounded,
      child: Column(
        children: [
          for (var i = 0; i < events.length; i++) ...[
            if (i > 0) const SizedBox(height: 8),
            Builder(
              builder: (context) {
                final event = events[i];
                final color = Color(event.colorValue);
                final date = dateFromKey(event.date);
                final diff = date == null ? 0 : daysBetweenDates(today, date);
                return Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: scheme.surfaceContainer.withValues(alpha: 0.6),
                    borderRadius: BorderRadius.circular(13),
                    border: Border(left: BorderSide(color: color, width: 4)),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    event.title,
                                    style: const TextStyle(
                                      fontWeight: FontWeight.w800,
                                      fontSize: 13.5,
                                    ),
                                  ),
                                ),
                                AppPill(
                                  label: diff == 0
                                      ? '今天'
                                      : diff > 0
                                      ? '还有 $diff 天'
                                      : '已过 ${diff.abs()} 天',
                                  color: color,
                                ),
                              ],
                            ),
                            const SizedBox(height: 4),
                            Text(
                              date == null
                                  ? event.date
                                  : formatChineseDate(
                                      date,
                                      includeWeekday: false,
                                    ),
                              style: TextStyle(
                                color: scheme.onSurfaceVariant,
                                fontSize: 11.5,
                              ),
                            ),
                            if (date != null) ...[
                              const SizedBox(height: 5),
                              LunarDateSummary(
                                date: date,
                                accent: color,
                                dense: true,
                                framed: false,
                              ),
                            ],
                            if (event.note.isNotEmpty) ...[
                              const SizedBox(height: 4),
                              Text(
                                event.note,
                                style: TextStyle(
                                  color: scheme.onSurfaceVariant,
                                  fontSize: 12,
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                      IconButton(
                        tooltip: '删除提醒',
                        onPressed: () => onDelete(event.id),
                        icon: Icon(
                          Icons.delete_outline_rounded,
                          size: 19,
                          color: scheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                );
              },
            ),
          ],
        ],
      ),
    );
  }
}
