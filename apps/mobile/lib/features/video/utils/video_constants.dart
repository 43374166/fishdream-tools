const List<String> videoTypes = ['剧情短片', '短视频', '口播讲解', '宣传片', 'MV', '广告创意'];

const List<String> videoStylePresets = [
  '电影感纪实',
  '雨夜情绪片',
  '日系清新',
  '复古胶片',
  '悬疑冷调',
  '温暖生活流',
];

const List<int> videoDurationPresets = [15, 30, 60, 120, 180, 300];

const List<String> videoAspectRatios = ['9:16', '16:9', '1:1', '4:5'];

const List<String> videoShotSizes = [
  '大远景',
  '远景',
  '全景',
  '中景',
  '近景',
  '特写',
  '大特写',
];

const List<String> videoCameraAngles = [
  '平视',
  '俯拍',
  '仰拍',
  '过肩',
  '主观',
  '侧面',
  '背影',
  '顶拍',
];

const List<String> videoCameraMovements = [
  '固定',
  '推镜',
  '拉镜',
  '摇镜',
  '移镜',
  '跟拍',
  '环绕',
  '升降',
  '手持',
  '变焦',
];

const List<int> videoFocalLengths = [18, 24, 35, 50, 85, 135];

const List<String> videoExpressions = [
  '平静',
  '克制',
  '期待',
  '紧张',
  '开心',
  '难过',
  '惊讶',
  '坚定',
  '疲惫',
  '温柔',
  '愤怒',
  '放松',
];

const List<String> videoDirections = [
  '上',
  '右上',
  '右',
  '右下',
  '下',
  '左下',
  '左',
  '左上',
];

const List<String> videoIntExtOptions = ['内景', '外景', '内外景'];

String formatDuration(int seconds) {
  if (seconds < 60) return '$seconds 秒';
  final minutes = seconds ~/ 60;
  final rest = seconds % 60;
  return rest == 0 ? '$minutes 分钟' : '$minutes 分 $rest 秒';
}

String aspectRatioLabel(String ratio) {
  return switch (ratio) {
    '9:16' => '9:16 竖屏',
    '16:9' => '16:9 横屏',
    '1:1' => '1:1 方形',
    '4:5' => '4:5 竖版',
    _ => ratio,
  };
}
