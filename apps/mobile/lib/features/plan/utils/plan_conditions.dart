const List<String> weatherPresets = [
  '晴朗',
  '多云',
  '阴天',
  '小雨',
  '大雨',
  '雪',
  '雾',
  '大风',
];

const List<String> timePeriodPresets = ['清晨', '上午', '午后', '傍晚', '日落', '夜晚'];
const List<String> genderOptions = ['女', '男', '其他', '未指定'];
const List<String> photoPosturePresets = ['站', '蹲', '坐', '运动'];
const List<String> shotSizes = ['远景', '全景', '中景', '近景', '特写'];
const List<int> focalLengths = [24, 35, 50, 85, 135];
const int minFocalLength = 8;
const int maxFocalLength = 1200;
const List<String> anglePresets = [
  '俯拍',
  '仰拍',
  '侧拍',
  '远景',
  '中景',
  '近景',
  '特写',
  '平视',
  '过肩',
  '背影',
  '主观',
];
const List<String> themePresets = [
  '电影感纪实',
  '日系清透',
  '复古胶片',
  '法式慵懒',
  '国风氛围',
  '冷调高级',
];
const List<String> basicMovements = ['站', '蹲', '坐', '躺', '趴', '走', '跑', '跳'];

List<String> expandPhotoPostureActions(Iterable<String> values) {
  final result = <String>[];
  final seen = <String>{};
  for (final raw in values) {
    final value = raw.trim();
    if (value.isEmpty) continue;
    final expanded = value == '运动' ? const ['跑', '跳'] : [value];
    for (final item in expanded) {
      if (seen.add(item)) result.add(item);
    }
  }
  return result;
}

String currentSeason([DateTime? now]) {
  final month = (now ?? DateTime.now()).month;
  if (month >= 3 && month <= 5) return '春季';
  if (month >= 6 && month <= 8) return '夏季';
  if (month >= 9 && month <= 11) return '秋季';
  return '冬季';
}

List<String> sceneTimeSlots(String period) {
  return switch (period.trim()) {
    '清晨' => const ['清晨 05:40–06:20', '清晨 06:30–07:10', '清晨 07:20–08:00'],
    '上午' => const ['上午 08:30–09:10', '上午 09:20–10:00', '上午 10:10–10:50'],
    '傍晚' => const ['傍晚 16:50–17:30', '傍晚 17:35–18:10', '傍晚 18:15–18:50'],
    '日落' => const ['日落前 17:10–17:40', '日落 17:45–18:10', '日落后 18:10–18:35'],
    '夜晚' => const ['夜晚 19:30–20:10', '夜晚 20:20–21:00', '夜晚 21:10–21:50'],
    _ => const ['午后 13:30–14:10', '午后 14:20–15:00', '午后 15:10–15:50'],
  };
}

List<String> splitPreferenceList(String value, {int limit = 12}) {
  final seen = <String>{};
  final result = <String>[];
  for (final raw in value.split(RegExp(r'[,，、/|;；\n]+'))) {
    final item = raw.trim();
    if (item.isEmpty || !seen.add(item)) continue;
    result.add(item);
    if (result.length >= limit) break;
  }
  return result;
}
