import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:multi_ai_platform/core/theme/app_theme.dart';
import 'package:multi_ai_platform/core/theme/theme_store.dart';
import 'package:multi_ai_platform/core/widgets/motion.dart';
import 'package:multi_ai_platform/features/plan/utils/plan_conditions.dart';
import 'package:multi_ai_platform/features/plan/utils/plan_markdown.dart';
import 'package:multi_ai_platform/features/video/data/video_plan_models.dart';
import 'package:multi_ai_platform/features/video/data/video_plan_offline_store.dart';
import 'package:multi_ai_platform/features/video/data/video_plan_template.dart';
import 'package:multi_ai_platform/features/video/utils/video_constants.dart';
import 'package:multi_ai_platform/features/video/video_plan_workspace.dart';
import 'package:multi_ai_platform/features/video/widgets/video_generate_sheet.dart';
import 'package:multi_ai_platform/features/video/widgets/video_shot_editor_sheet.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  VideoGenerateInput sampleInput({String videoType = '剧情短片'}) {
    return VideoGenerateInput(
      topic: '雨夜校园重逢',
      weather: '小雨',
      timePeriod: '夜晚',
      peopleCount: 2,
      characters: const [
        VideoCharacterInput(name: '沈星', gender: '女'),
        VideoCharacterInput(name: '周野', gender: '男'),
      ],
      videoType: videoType,
      durationSec: 30,
      aspectRatio: '16:9',
      scenePreference: '教学楼长廊、雨夜街口',
      mood: '克制、紧张、温柔',
      theme: '雨夜情绪片',
      wardrobe: '黑风衣、白衬衫',
      props: '透明雨伞、旧相机',
      dialogueStyle: '短句、自然口语、停顿感',
    );
  }

  VideoProjectDetail sampleDetail() {
    final project = createLocalVideoTemplate(sampleInput());
    return VideoProjectDetail(
      project: project,
      revision: 1,
      mode: 'template',
      lastEditedBy: 'owner',
      share: const VideoShareStatus(enabled: false, allowReadOriginal: false),
      createdAt: '2026-12-18 10:00:00',
      updatedAt: '2026-12-18 10:00:00',
    );
  }

  group('Video plan template and schema', () {
    test(
      'creates complete shots with valid blocking, dialogue and counters',
      () {
        final project = createLocalVideoTemplate(sampleInput());
        expect(project.roles.length, 2);
        expect(project.roles.first.name, '沈星');
        expect(project.scenes.length, 3);
        expect(project.shots.length, 9);
        expect(project.season, currentSeason());
        expect(project.weather, '小雨');
        expect(project.timePeriod, '夜晚');
        expect(project.videoType, '剧情短片');
        expect(project.totalDurationSec, 30);
        expect(project.aspectRatio, '16:9');
        expect(project.editingPlan, contains('转场'));
        expect(project.editingPlan, contains('结尾'));

        final roleIds = project.roles.map((item) => item.id).toSet();
        final sceneIds = project.scenes.map((item) => item.id).toSet();
        for (final shot in project.shots) {
          expect(sceneIds, contains(shot.sceneId));
          expect(shot.roleIds, isNotEmpty);
          expect(shot.roleIds.every(roleIds.contains), isTrue);
          expect(shot.roleIds, contains(shot.primaryRoleId));
          expect(videoShotSizes, contains(shot.shotSize));
          expect(videoCameraAngles, contains(shot.cameraAngle));
          expect(videoCameraMovements, contains(shot.cameraMovement));
          expect(videoFocalLengths, contains(shot.focalLength));
          expect(videoExpressions, contains(shot.expression));
          expect(shot.durationSec, inInclusiveRange(1, 60));
          expect(shot.blocking.fov, inInclusiveRange(25, 110));
          expect(
            shot.blocking.subjects.map((item) => item.roleId).toSet(),
            shot.roleIds.toSet(),
          );
          expect(shot.plannedTakes, inInclusiveRange(1, 5));
          expect(shot.completedTakes, 0);
        }
        for (final scene in project.scenes) {
          expect(
            scene.shotIds,
            orderedEquals(
              project.shots
                  .where((shot) => shot.sceneId == scene.id)
                  .map((shot) => shot.id),
            ),
          );
        }
      },
    );

    test('MV omits dialogue while talking-head includes lines', () {
      final mv = createLocalVideoTemplate(sampleInput(videoType: 'MV'));
      expect(mv.shots.every((shot) => shot.dialogue.isEmpty), isTrue);

      final talking = createLocalVideoTemplate(sampleInput(videoType: '口播讲解'));
      expect(talking.shots.every((shot) => shot.dialogue.isNotEmpty), isTrue);
      for (final shot in talking.shots) {
        expect(shot.roleIds, contains(shot.dialogue.first.roleId));
        expect(shot.dialogue.first.delivery, '短句、自然口语、停顿感');
      }
    });

    test('JSON round-trip keeps blocking and dialogue intact', () {
      final project = createLocalVideoTemplate(sampleInput());
      final restored = VideoProjectDoc.fromJson(project.toJson()).normalized();
      expect(restored.id, project.id);
      expect(restored.editingPlan, project.editingPlan);
      expect(restored.shots.length, project.shots.length);
      expect(restored.shots.last.toJson(), project.shots.last.toJson());
      expect(
        restored.shots.first.blocking.toJson(),
        project.shots.first.blocking.toJson(),
      );
    });

    test(
      'video plan exports blocking, dialogue and shooting notes to Markdown',
      () {
        final project = createLocalVideoTemplate(sampleInput());
        final markdown = buildVideoPlanMarkdown(project);

        expect(markdown, contains('# 雨夜校园重逢'));
        expect(markdown, contains('## 项目设定'));
        expect(markdown, contains('## 角色设定'));
        expect(markdown, contains('## 分镜与现场执行'));
        expect(markdown, contains('### 第 1 场'));
        expect(markdown, contains('#### 镜头 01'));
        expect(markdown, contains('**相机站位**'));
        expect(markdown, contains('**人物站位**'));
        expect(markdown, contains('**台词**'));
        expect(markdown, contains('**声音设计**'));
        expect(markdown, contains('**剪辑思路**'));
        expect(markdown, contains('**构图与调度提示**'));
      },
    );
  });

  group('Video plan offline store', () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
    });

    test('merges dirty snapshots and supports offline delete queue', () async {
      final store = VideoPlanOfflineStore.instance;
      final detail = sampleDetail();
      final quota = VideoQuota.fromJson(const {
        'member': true,
        'remainingAi': -1,
        'projectLimit': -1,
        'projectsUsed': 1,
      });
      await store.saveServerList(
        VideoProjectListResult(
          projects: [VideoProjectSummary.fromDetail(detail)],
          quota: quota,
        ),
      );
      await store.saveDetail(
        detail,
        dirty: true,
        pendingCreate: true,
        baseProject: detail.project,
      );
      await store.putPending(
        VideoPendingRecord(
          project: detail.project,
          baseRevision: 1,
          baseProject: detail.project,
          updatedAt: detail.updatedAt,
          pendingCreate: true,
        ),
      );
      final merged = await store.loadMergedList();
      expect(merged?.projects.single.dirty, isTrue);
      expect(merged?.projects.single.pendingCreate, isTrue);
      expect(merged?.quota.member, isTrue);

      final renamedProject = detail.project.copyWith(id: 'vp_server_456');
      final renamed = VideoProjectDetail(
        project: renamedProject,
        revision: 1,
        mode: detail.mode,
        lastEditedBy: 'owner',
        share: detail.share,
        createdAt: detail.createdAt,
        updatedAt: detail.updatedAt,
      );
      await store.renameDetail(
        detail.project.id,
        renamed,
        baseProject: renamedProject,
      );
      expect(await store.loadPending(), isEmpty);
      expect(await store.loadDetail('vp_server_456'), isNotNull);

      await store.queueDelete('vp_server_456');
      expect(await store.loadPendingDeletes(), contains('vp_server_456'));
      final afterDelete = await store.loadMergedList();
      expect(
        afterDelete?.projects.any((item) => item.id == 'vp_server_456'),
        isFalse,
      );
    });
  });

  testWidgets('video workspace switches script, blocking and field views', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390 * 3, 844 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final detail = sampleDetail();
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.build(
          brightness: Brightness.dark,
          palette: appPalettes[2],
          radiusStyle: AppRadiusStyle.soft,
        ),
        home: VideoPlanWorkspace(
          initialDetail: detail,
          cachedBaseProject: detail.project,
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('故事与视听设定'), findsOneWidget);
    expect(find.text('角色档案'), findsOneWidget);

    await tester.tap(find.text('机位站位'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.textContaining('机位站位图按俯视视角'), findsOneWidget);

    await tester.tap(find.text('现场执行'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('现场拍摄进度'), findsOneWidget);
  });

  testWidgets('video workspace imports plan content into document tool', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(390 * 3, 844 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final detail = sampleDetail();

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.build(
          brightness: Brightness.light,
          palette: appPalettes.first,
          radiusStyle: AppRadiusStyle.soft,
        ),
        home: VideoPlanWorkspace(
          initialDetail: detail,
          cachedBaseProject: detail.project,
        ),
      ),
    );
    await tester.pumpAndSettle();

    final documentImport = find.text('导入文档');
    expect(documentImport, findsOneWidget);
    await tester.ensureVisible(documentImport);
    await tester.tap(documentImport);
    await tester.pumpAndSettle();
    expect(find.text('MD 转文档'), findsOneWidget);
    expect(find.text('Word'), findsOneWidget);
    final prefs = await SharedPreferences.getInstance();
    expect(
      prefs.getString('markdown_document_state_v1'),
      contains('## 分镜与现场执行'),
    );
    await tester.tap(find.byTooltip('返回'));
    await tester.pumpAndSettle();

    final imageImport = find.text('导入转图');
    await tester.ensureVisible(imageImport);
    await tester.tap(imageImport);
    await tester.pumpAndSettle();
    expect(find.text('MD 转图'), findsOneWidget);
    final imageRaw = prefs.getString('markdown_image_state_v1');
    expect(imageRaw, isNotNull);
    expect(imageRaw, contains('## 分镜与现场执行'));
    expect(tester.takeException(), isNull);
  });

  testWidgets('video shot editor saves blocking and dialogue-compatible data', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390 * 3, 844 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final detail = sampleDetail();
    VideoShot? saved;

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.build(
          brightness: Brightness.light,
          palette: appPalettes.first,
          radiusStyle: AppRadiusStyle.soft,
        ),
        home: Scaffold(
          body: Builder(
            builder: (context) => Center(
              child: FilledButton(
                onPressed: () async {
                  saved = await AppBottomSheet.show<VideoShot>(
                    context: context,
                    builder: (_) => VideoShotEditorSheet(
                      roles: detail.project.roles,
                      scenes: detail.project.scenes,
                    ),
                  );
                },
                child: const Text('打开镜头编辑'),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('打开镜头编辑'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);

    final save = find.widgetWithText(FilledButton, '保存视频镜头');
    await tester.ensureVisible(save);
    await tester.tap(save);
    await tester.pumpAndSettle();
    expect(saved, isNotNull);
    expect(saved!.roleIds, contains(saved!.primaryRoleId));
    expect(
      saved!.blocking.subjects.map((item) => item.roleId).toSet(),
      saved!.roleIds.toSet(),
    );
  });

  testWidgets('video generate form submits normalized form values', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390 * 3, 844 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    VideoGenerateInput? submitted;
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.build(
          brightness: Brightness.light,
          palette: appPalettes.first,
          radiusStyle: AppRadiusStyle.soft,
        ),
        home: Scaffold(
          body: Builder(
            builder: (context) => Center(
              child: FilledButton(
                onPressed: () async {
                  submitted = await AppBottomSheet.show<VideoGenerateInput>(
                    context: context,
                    builder: (_) => const VideoGenerateSheet(),
                  );
                },
                child: const Text('打开视频生成'),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('打开视频生成'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    await tester.enterText(find.byType(TextField).first, '咖啡店三十秒宣传片');
    final submit = find.widgetWithText(FilledButton, '生成视频策划');
    await tester.ensureVisible(submit);
    await tester.tap(submit);
    await tester.pumpAndSettle();
    expect(submitted?.topic, '咖啡店三十秒宣传片');
    expect(submitted?.season, currentSeason());
    expect(submitted?.aspectRatio, '9:16');
    expect(submitted?.durationSec, 60);
  });
}
