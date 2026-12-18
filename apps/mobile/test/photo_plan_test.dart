import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:multi_ai_platform/core/theme/app_theme.dart';
import 'package:multi_ai_platform/core/theme/theme_store.dart';
import 'package:multi_ai_platform/core/widgets/motion.dart';
import 'package:multi_ai_platform/features/plan/data/photo_action_library.dart';
import 'package:multi_ai_platform/features/plan/data/photo_plan_models.dart';
import 'package:multi_ai_platform/features/plan/data/photo_plan_offline_store.dart';
import 'package:multi_ai_platform/features/plan/data/photo_plan_template.dart';
import 'package:multi_ai_platform/features/plan/photo_plan_workspace.dart';
import 'package:multi_ai_platform/features/plan/utils/plan_conditions.dart';
import 'package:multi_ai_platform/features/plan/widgets/photo_generate_sheet.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  PhotoGenerateInput sampleInput() {
    return PhotoGenerateInput(
      topic: '夏日海边的告别',
      weather: '多云',
      timePeriod: '傍晚',
      peopleCount: 2,
      characters: const [
        PhotoCharacterInput(name: '林夏', gender: '女'),
        PhotoCharacterInput(name: '陈屿', gender: '男'),
      ],
      theme: '日系清透',
      wardrobe: '白衬衫、浅蓝牛仔',
      props: '相机、透明雨伞',
      actions: const ['站', '回眸看向镜头'],
      angles: const ['仰拍', '低机位 30°'],
      mood: '克制、期待、释然',
      scenePreference: '海边堤岸、临海公路',
    );
  }

  PhotoProjectDetail sampleDetail() {
    final project = createLocalPhotoTemplate(sampleInput());
    return PhotoProjectDetail(
      project: project,
      revision: 1,
      mode: 'template',
      lastEditedBy: 'owner',
      share: const PhotoShareStatus(enabled: false, allowReadOriginal: false),
      createdAt: '2026-12-18 10:00:00',
      updatedAt: '2026-12-18 10:00:00',
    );
  }

  group('Photo plan template and schema', () {
    test('creates a complete backend-compatible project from the form', () {
      final project = createLocalPhotoTemplate(sampleInput());

      expect(project.roles.length, 2);
      expect(project.roles.first.name, '林夏');
      expect(project.roles[1].gender, '男');
      expect(project.scenes.length, 3);
      expect(project.shots.length, 9);
      expect(project.season, currentSeason());
      expect(project.weather, '多云');
      expect(project.timePeriod, '傍晚');
      expect(project.theme, '日系清透');

      final roleIds = project.roles.map((item) => item.id).toSet();
      final sceneIds = project.scenes.map((item) => item.id).toSet();
      for (final shot in project.shots) {
        expect(getPhotoAction(shot.pose), isNotNull);
        expect(shotSizes, contains(shot.shotSize));
        expect(focalLengths, contains(shot.focalLength));
        expect(shot.count, inInclusiveRange(2, 5));
        expect(shot.doneCount, 0);
        expect(roleIds, contains(shot.roleId));
        expect(sceneIds, contains(shot.sceneId));
      }
      for (final scene in project.scenes) {
        final expectedIds = project.shots
            .where((shot) => shot.sceneId == scene.id)
            .map((shot) => shot.id)
            .toList();
        expect(scene.shotIds, orderedEquals(expectedIds));
      }
    });

    test('preserves action and angle preferences in generated shots', () {
      final project = createLocalPhotoTemplate(sampleInput());
      expect(project.shots.first.pose, 'basic_stand');
      expect(project.shots[1].pose, 'custom_action');
      expect(project.shots[1].movement, '回眸看向镜头');
      expect(project.shots.first.angle, '仰拍');
      expect(project.shots[1].angle, '低机位 30°');
    });

    test('JSON round-trip preserves roles, scenes and shots', () {
      final project = createLocalPhotoTemplate(sampleInput());
      final restored = PhotoProjectDoc.fromJson(project.toJson()).normalized();
      expect(restored.id, project.id);
      expect(restored.roles.length, project.roles.length);
      expect(restored.scenes.length, project.scenes.length);
      expect(restored.shots.length, project.shots.length);
      expect(restored.shots.last.toJson(), project.shots.last.toJson());
    });
  });

  group('Photo plan offline store', () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
    });

    test(
      'caches server list, merges dirty details and renames local ids',
      () async {
        final store = PhotoPlanOfflineStore.instance;
        final detail = sampleDetail();
        final summary = PhotoProjectSummary.fromDetail(detail);
        final quota = PhotoQuota.fromJson(const {
          'member': false,
          'remainingAi': 28,
          'projectLimit': 50,
          'projectsUsed': 1,
        });
        await store.saveServerList(
          PhotoProjectListResult(projects: [summary], quota: quota),
        );
        await store.saveDetail(
          detail,
          dirty: true,
          pendingCreate: true,
          baseProject: detail.project,
        );
        await store.putPending(
          PhotoPendingRecord(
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
        expect(merged?.quota.remainingAi, 28);

        final serverProject = detail.project.copyWith(id: 'pp_server_123');
        final renamed = PhotoProjectDetail(
          project: serverProject,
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
          baseProject: serverProject,
        );
        expect(await store.loadPending(), isEmpty);
        expect(await store.loadDetail('pp_server_123'), isNotNull);

        await store.queueDelete('pp_server_123');
        final afterDelete = await store.loadMergedList();
        expect(
          afterDelete?.projects.any((item) => item.id == 'pp_server_123'),
          isFalse,
        );
        expect(await store.loadPendingDeletes(), contains('pp_server_123'));
        await store.removePendingDelete('pp_server_123');
        expect(await store.loadPendingDeletes(), isEmpty);
      },
    );
  });

  testWidgets('photo workspace switches script, storyboard and field views', (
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
          brightness: Brightness.light,
          palette: appPalettes.first,
          radiusStyle: AppRadiusStyle.soft,
        ),
        home: PhotoPlanWorkspace(
          initialDetail: detail,
          cachedBaseProject: detail.project,
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('故事梗概'), findsOneWidget);
    expect(find.text('角色卡'), findsOneWidget);

    await tester.tap(find.text('故事板'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('SHOT 01'), findsOneWidget);

    await tester.tap(find.text('现场执行'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('现场拍摄进度'), findsOneWidget);
  });

  testWidgets('photo generate form returns a valid input on a phone viewport', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390 * 3, 844 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    PhotoGenerateInput? submitted;

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.build(
          brightness: Brightness.dark,
          palette: appPalettes.first,
          radiusStyle: AppRadiusStyle.soft,
        ),
        home: Scaffold(
          body: Builder(
            builder: (context) => Center(
              child: FilledButton(
                onPressed: () async {
                  submitted = await AppBottomSheet.show<PhotoGenerateInput>(
                    context: context,
                    builder: (_) => const PhotoGenerateSheet(),
                  );
                },
                child: const Text('打开生成表单'),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('打开生成表单'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);

    await tester.enterText(find.byType(TextField).first, '城市雨夜重逢');
    final submit = find.widgetWithText(FilledButton, '生成拍摄策划');
    await tester.ensureVisible(submit);
    await tester.tap(submit);
    await tester.pumpAndSettle();

    expect(submitted?.topic, '城市雨夜重逢');
    expect(submitted?.season, currentSeason());
    expect(submitted?.peopleCount, 1);
  });
}
