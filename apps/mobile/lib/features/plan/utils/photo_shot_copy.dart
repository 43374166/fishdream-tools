import '../data/photo_action_library.dart';
import '../data/photo_plan_models.dart';

bool isPhotoShotCompleted(PhotoShot shot) =>
    shot.checked || (shot.count > 0 && shot.doneCount >= shot.count);

String photoActionTypeLabel(PhotoShot shot) {
  final action = getPhotoAction(shot.pose);
  final category = action?.category.trim() ?? '';
  if (category.isNotEmpty) return category;
  final movement = shot.movement.trim();
  if (movement.isEmpty) return '动作';
  if (movement == '自定义') return '自定义动作';
  return '$movement姿';
}

String photoPoseCue(PhotoShot shot) {
  final action = getPhotoAction(shot.pose);
  final actionName = action?.name ?? photoActionName(shot.pose);
  var text = shot.action.trim();
  for (final separator in const ['：', ':', ' - ', '—']) {
    final prefix = '$actionName$separator';
    if (text.startsWith(prefix)) {
      text = text.substring(prefix.length).trim();
      break;
    }
  }
  if (text.isEmpty) text = action?.keyPoints.trim() ?? '';
  if (text.isEmpty) return '肩膀放松，手脚自然错开，视线给出明确方向。';
  return text;
}

String photoCameraCue(PhotoShot shot) {
  final note = shot.note.trim();
  if (note.isNotEmpty) return note;
  final framing = switch (shot.shotSize) {
    '远景' => '先把环境拍完整，人物放在三分线一侧',
    '全景' => '拍全身并留一点环境，头顶保留呼吸空间',
    '中景' => '带到腰部以上，注意肩线和手势不贴边',
    '近景' => '靠近面部与肩膀，背景保持干净',
    '特写' => '只留关键局部，对焦眼睛或手部细节',
    _ => '保持人物与背景分离，给视线方向留出空间',
  };
  final angle = shot.angle.trim().isEmpty ? '平视' : shot.angle.trim();
  return '${shot.focalLength}mm $angle，$framing；连拍抓动作最舒展的一帧。';
}

List<PhotoShot> orderedStoryShots(PhotoProjectDoc project) {
  final byId = {for (final shot in project.shots) shot.id: shot};
  final ordered = <PhotoShot>[];
  final seen = <String>{};
  for (final scene in project.scenes) {
    for (final id in scene.shotIds) {
      final shot = byId[id];
      if (shot != null && shot.sceneId == scene.id && seen.add(shot.id)) {
        ordered.add(shot);
      }
    }
    for (final shot in project.shots) {
      if (shot.sceneId == scene.id && seen.add(shot.id)) {
        ordered.add(shot);
      }
    }
  }
  for (final shot in project.shots) {
    if (seen.add(shot.id)) ordered.add(shot);
  }
  return ordered;
}

int photoSceneIndex(PhotoProjectDoc project, String sceneId) {
  final index = project.scenes.indexWhere((scene) => scene.id == sceneId);
  return index < 0 ? 0 : index;
}
