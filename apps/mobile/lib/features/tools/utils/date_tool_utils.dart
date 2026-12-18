import 'package:lunar/lunar.dart';

DateTime dateOnly(DateTime value) =>
    DateTime(value.year, value.month, value.day);

DateTime addCalendarDays(DateTime base, int days) {
  return DateTime(base.year, base.month, base.day + days);
}

int daysBetweenDates(DateTime from, DateTime to) {
  final start = DateTime.utc(from.year, from.month, from.day);
  final end = DateTime.utc(to.year, to.month, to.day);
  return end.difference(start).inDays;
}

String dateKey(DateTime date) {
  return '${date.year.toString().padLeft(4, '0')}-${date.month.toString().padLeft(2, '0')}-${date.day.toString().padLeft(2, '0')}';
}

DateTime? dateFromKey(String value) {
  final parts = value.split('-');
  if (parts.length != 3) return null;
  final year = int.tryParse(parts[0]);
  final month = int.tryParse(parts[1]);
  final day = int.tryParse(parts[2]);
  if (year == null || month == null || day == null) return null;
  final date = DateTime(year, month, day);
  if (date.year != year || date.month != month || date.day != day) return null;
  return date;
}

const _weekdays = ['星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];

String formatChineseDate(DateTime date, {bool includeWeekday = true}) {
  final base = '${date.year}年${date.month}月${date.day}日';
  if (!includeWeekday) return base;
  return '$base ${_weekdays[date.weekday - 1]}';
}

class LunarDateInfo {
  const LunarDateInfo({
    required this.solarDate,
    required this.lunarYear,
    required this.lunarMonth,
    required this.lunarDay,
    required this.lunarMonthName,
    required this.lunarDayName,
    required this.zodiac,
    required this.yearGanZhi,
    required this.monthGanZhi,
    required this.dayGanZhi,
    required this.timeGanZhi,
  });

  final DateTime solarDate;
  final int lunarYear;
  final int lunarMonth;
  final int lunarDay;
  final String lunarMonthName;
  final String lunarDayName;
  final String zodiac;
  final String yearGanZhi;
  final String monthGanZhi;
  final String dayGanZhi;
  final String? timeGanZhi;

  String get lunarLabel => '农历$yearGanZhi年$lunarMonthName月$lunarDayName';

  String get zodiacLabel => '属$zodiac';

  String get dateGanZhiLabel => '$yearGanZhi年 $monthGanZhi月 $dayGanZhi日';

  String get ganZhiLabel =>
      timeGanZhi == null ? dateGanZhiLabel : '$dateGanZhiLabel $timeGanZhi时';
}

LunarDateInfo lunarDateInfo(DateTime date, {bool includeTime = false}) {
  final lunar = Lunar.fromDate(date);
  return LunarDateInfo(
    solarDate: dateOnly(date),
    lunarYear: lunar.getYear(),
    lunarMonth: lunar.getMonth(),
    lunarDay: lunar.getDay(),
    lunarMonthName: lunar.getMonthInChinese(),
    lunarDayName: lunar.getDayInChinese(),
    zodiac: lunar.getYearShengXiao(),
    yearGanZhi: lunar.getYearInGanZhi(),
    monthGanZhi: lunar.getMonthInGanZhi(),
    dayGanZhi: lunar.getDayInGanZhi(),
    timeGanZhi: includeTime ? lunar.getTimeInGanZhi() : null,
  );
}

class DateReminderEvent {
  const DateReminderEvent({
    required this.id,
    required this.date,
    required this.title,
    required this.note,
    required this.colorValue,
  });

  final String id;
  final String date;
  final String title;
  final String note;
  final int colorValue;

  factory DateReminderEvent.fromJson(Map<String, dynamic> json) {
    return DateReminderEvent(
      id: json['id']?.toString() ?? '',
      date: json['date']?.toString() ?? '',
      title: json['title']?.toString() ?? '',
      note: json['note']?.toString() ?? '',
      colorValue:
          int.tryParse(json['colorValue']?.toString() ?? '') ?? 0xFFF97316,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'date': date,
    'title': title,
    'note': note,
    'colorValue': colorValue,
  };
}
