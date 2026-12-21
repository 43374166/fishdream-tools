import 'dart:convert';
import 'dart:typed_data';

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
import 'package:multi_ai_platform/features/plan/utils/photo_shot_copy.dart';
import 'package:multi_ai_platform/features/plan/utils/photo_upload.dart';
import 'package:multi_ai_platform/features/plan/utils/plan_markdown.dart';
import 'package:multi_ai_platform/features/plan/widgets/photo_editor_sheets.dart';
import 'package:multi_ai_platform/features/plan/widgets/photo_generate_sheet.dart';
import 'package:multi_ai_platform/features/plan/widgets/plan_select_field.dart';
import 'package:multi_ai_platform/features/plan/widgets/photo_reference_image.dart';
import 'package:multi_ai_platform/features/plan/widgets/photo_views.dart';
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

    test('uses user story, female default and sport posture expansion', () {
      const story = '女生放学后在老街等朋友，两人沿着旧街慢慢走到海边，在日落时告别。';
      final project = createLocalPhotoTemplate(
        PhotoGenerateInput(
          topic: '放学后的告别',
          story: story,
          characters: const [PhotoCharacterInput(name: '小夏', gender: '')],
          actions: const ['运动'],
        ),
      );

      expect(project.storyPremise, story);
      expect(project.roles.first.gender, '女');
      expect(project.scenes[0].storyBeat, contains('女生放学后在老街等朋友'));
      expect(project.scenes[1].storyBeat, contains('两人沿着旧街慢慢走到海边'));
      expect(project.shots[0].movement, '跑');
      expect(project.shots[1].movement, '跳');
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

    test('templates keep concise pose and photographer instructions', () {
      final project = createLocalPhotoTemplate(sampleInput());
      expect(project.scenes.first.storyBeat, contains('故事开始'));
      expect(photoPoseCue(project.shots.first), isNotEmpty);
      expect(photoPoseCue(project.shots.first), isNot(startsWith('站：')));
      expect(photoCameraCue(project.shots.first), contains('35mm'));
      expect(photoCameraCue(project.shots.first), contains('三分线'));
      expect(photoActionTypeLabel(project.shots.first), isNotEmpty);
    });

    test('story ordering follows scene order and normalizes references', () {
      final project = createLocalPhotoTemplate(sampleInput());
      final shuffled = project.copyWith(shots: project.shots.reversed.toList());
      final ordered = orderedStoryShots(shuffled);
      expect(
        ordered.take(3).map((shot) => shot.id),
        orderedEquals(['sh_01', 'sh_02', 'sh_03']),
      );

      final missingReference = project.copyWith(
        shots: [
          project.shots.first.copyWith(referenceAssetId: 'missing_asset'),
          ...project.shots.skip(1),
        ],
      );
      expect(
        missingReference.normalized().shots.first.referenceAssetId,
        isNull,
      );

      final withAsset = missingReference.copyWith(
        assets: const {
          'asset_1': PhotoAsset(id: 'asset_1', url: '/uploads/a.jpg'),
        },
        shots: [
          project.shots.first.copyWith(referenceAssetId: 'asset_1'),
          ...project.shots.skip(1),
        ],
      );
      expect(withAsset.normalized().shots.first.referenceAssetId, 'asset_1');
    });

    test('photo upload preparation validates magic bytes and file names', () {
      final jpeg = preparePhotoUpload(
        Uint8List.fromList([0xFF, 0xD8, 0xFF, 0xE0]),
        now: DateTime.fromMillisecondsSinceEpoch(123),
      );
      expect(jpeg.fileName, 'photo_ref_123.jpg');
      expect(jpeg.mimeType, 'image/jpeg');

      final png = preparePhotoUpload(
        Uint8List.fromList([
          0x89,
          0x50,
          0x4E,
          0x47,
          0x0D,
          0x0A,
          0x1A,
          0x0A,
          0x00,
        ]),
      );
      expect(png.fileName, endsWith('.png'));
      expect(png.mimeType, 'image/png');

      final webp = preparePhotoUpload(
        Uint8List.fromList([
          ...'RIFF'.codeUnits,
          0,
          0,
          0,
          0,
          ...'WEBP'.codeUnits,
        ]),
      );
      expect(webp.fileName, endsWith('.webp'));
      expect(webp.mimeType, 'image/webp');

      expect(
        () => preparePhotoUpload(Uint8List.fromList([1, 2, 3])),
        throwsFormatException,
      );
      expect(
        () => preparePhotoUpload(Uint8List(maxPhotoUploadBytes + 1)),
        throwsFormatException,
      );
      expect(
        resolvePhotoAssetUrl('/uploads/photo-plan/a.jpg'),
        startsWith('https://tools.fishdream.xyz:10443/uploads/'),
      );
    });

    test('custom focal lengths are preserved within the supported range', () {
      final project = createLocalPhotoTemplate(sampleInput());
      final custom = project.copyWith(
        shots: [
          project.shots.first.copyWith(focalLength: 40),
          ...project.shots.skip(1),
        ],
      );
      expect(custom.normalized().shots.first.focalLength, 40);

      final tooWide = project.copyWith(
        shots: [
          project.shots.first.copyWith(focalLength: 2000),
          ...project.shots.skip(1),
        ],
      );
      expect(tooWide.normalized().shots.first.focalLength, 50);
    });

    test('generation only uses the focal lengths supplied by the user', () {
      final base = sampleInput();
      final input = PhotoGenerateInput(
        topic: base.topic,
        weather: base.weather,
        timePeriod: base.timePeriod,
        characters: base.characters,
        peopleCount: base.peopleCount,
        duration: base.duration,
        scenePreference: base.scenePreference,
        mood: base.mood,
        theme: base.theme,
        wardrobe: base.wardrobe,
        props: base.props,
        actions: base.actions,
        angles: const ['特写', '全景'],
        focalLengths: const [28, 40, 70],
      );
      final project = createLocalPhotoTemplate(input);

      expect(
        project.shots.take(4).map((shot) => shot.focalLength),
        orderedEquals([28, 40, 70, 28]),
      );
      expect(
        project.shots.every(
          (shot) => const [28, 40, 70].contains(shot.focalLength),
        ),
        isTrue,
      );
    });

    test('photo plan exports complete Markdown with example images', () {
      final project = createLocalPhotoTemplate(sampleInput());
      final withImage = project.copyWith(
        assets: const {
          'asset_1': PhotoAsset(
            id: 'asset_1',
            url: '/uploads/photo-plan/example.jpg',
          ),
        },
        shots: [
          project.shots.first.copyWith(referenceAssetId: 'asset_1'),
          ...project.shots.skip(1),
        ],
      );
      final markdown = buildPhotoPlanMarkdown(withImage);

      expect(markdown, contains('# 夏日海边的告别'));
      expect(markdown, contains('## 项目设定'));
      expect(markdown, contains('## 角色卡'));
      expect(markdown, contains('## 拍摄剧本'));
      expect(markdown, contains('### 第 1 场'));
      expect(markdown, contains('#### 动作 01'));
      expect(
        markdown,
        contains('![动作 01 · 站](/uploads/photo-plan/example.jpg)'),
      );
      expect(markdown, contains('**模特摆姿**'));
      expect(markdown, contains('**摄影师怎么拍**'));
      expect(markdown, contains('35mm'));
      expect(markdown.indexOf('动作 01'), lessThan(markdown.indexOf('动作 02')));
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
    expect(find.text('故事分镜'), findsOneWidget);
    expect(find.textContaining('模特'), findsWidgets);

    await tester.tap(find.text('故事板'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('SHOT 01'), findsOneWidget);

    await tester.tap(find.text('现场执行'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('现场逐镜拍摄'), findsOneWidget);
    expect(find.text('模特摆姿'), findsNWidgets(9));
    expect(find.text('摄影师怎么拍'), findsNWidgets(9));
    expect(find.text('完成本镜'), findsNWidgets(9));
  });

  testWidgets('shot editor exposes example upload and focused instructions', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390 * 3, 844 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final detail = sampleDetail();
    const asset = PhotoAsset(id: 'asset_1', url: '', thumbUrl: '');

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.build(
          brightness: Brightness.light,
          palette: appPalettes.first,
          radiusStyle: AppRadiusStyle.soft,
        ),
        home: Scaffold(
          body: PhotoShotEditorSheet(
            initial: detail.project.shots.first,
            roles: detail.project.roles,
            scenes: detail.project.scenes,
            assets: const {'asset_1': asset},
            palette: detail.project.colorPalette,
            onUploadReference:
                ({
                  required Uint8List bytes,
                  required String fileName,
                  required String mimeType,
                }) async {
                  return const PhotoAsset(
                    id: 'asset_2',
                    url: '/uploads/photo-plan/new.jpg',
                  );
                },
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.text('镜头例图'), findsOneWidget);
    expect(find.text('上传例图'), findsOneWidget);
    expect(find.text('模特摆姿（给模特看）'), findsOneWidget);
    expect(find.text('摄影师提示（给摄影师看）'), findsOneWidget);
    final uploadButton = tester.widget<FilledButton>(
      find.byKey(const ValueKey('upload-reference-button')),
    );
    expect(uploadButton.onPressed, isNotNull);

    final existing = find.byKey(const ValueKey('reference-asset-asset_1'));
    await tester.ensureVisible(existing);
    await tester.tap(existing);
    await tester.pump();
    expect(find.text('更换例图'), findsOneWidget);

    final customFocalChip = find.text('自定义焦段');
    await tester.ensureVisible(customFocalChip);
    await tester.tap(customFocalChip);
    await tester.pump();
    final focalInput = find.byKey(const ValueKey('custom-focal-input'));
    await tester.ensureVisible(focalInput);
    await tester.enterText(focalInput, '2000');
    await tester.pump();
    expect(find.text('请输入 8–1200mm 之间的焦段'), findsOneWidget);
    await tester.enterText(focalInput, '40');
    await tester.pump();
    expect(find.text('请输入 8–1200mm 之间的焦段'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'field mode shows one story page with pose, camera and completion',
    (tester) async {
      tester.view.physicalSize = const Size(390 * 3, 844 * 3);
      tester.view.devicePixelRatio = 3;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      var project = createLocalPhotoTemplate(sampleInput());

      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.build(
            brightness: Brightness.light,
            palette: appPalettes.first,
            radiusStyle: AppRadiusStyle.soft,
          ),
          home: Scaffold(
            body: SingleChildScrollView(
              child: StatefulBuilder(
                builder: (context, setState) {
                  return PhotoFieldView(
                    project: project,
                    onEditShot: (_) {},
                    onCheckedChanged: (shot, checked) {
                      setState(() {
                        project = project.copyWith(
                          shots: [
                            for (final item in project.shots)
                              if (item.id == shot.id)
                                item.copyWith(
                                  checked: checked,
                                  doneCount: checked ? item.count : 0,
                                )
                              else
                                item,
                          ],
                        );
                      });
                    },
                  );
                },
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
      expect(find.text('现场逐镜拍摄'), findsOneWidget);
      expect(find.text('按故事顺序 · 上下滑动查看下一个动作'), findsOneWidget);
      expect(find.byType(PageView), findsNothing);
      expect(find.text('模特摆姿'), findsNWidgets(9));
      expect(find.text('摄影师怎么拍'), findsNWidgets(9));
      expect(find.text('完成本镜'), findsNWidgets(9));
      expect(find.textContaining('动作类型 ·'), findsNWidgets(9));
      expect(find.textContaining('故事 ·'), findsNWidgets(3));
      expect(find.text('动作 01 / 09'), findsOneWidget);
      expect(find.text('下一个动作 ↓'), findsNWidgets(6));
      expect(find.text('进入下一场故事 ↓'), findsNWidgets(2));
      expect(
        tester
            .widgetList<PhotoReferenceVisual>(find.byType(PhotoReferenceVisual))
            .every((visual) => visual.fit == BoxFit.contain),
        isTrue,
      );

      final firstCard = find.byKey(const ValueKey('sh_01'));
      final completeButton = find.descendant(
        of: firstCard,
        matching: find.text('完成本镜'),
      );
      await tester.ensureVisible(completeButton);
      await tester.tap(completeButton);
      await tester.pump();
      expect(
        find.descendant(of: firstCard, matching: find.text('已完成 · 点击撤销')),
        findsOneWidget,
      );
      expect(find.text('1/9 已完成'), findsOneWidget);

      final secondLabel = find.text('动作 02 / 09');
      await tester.ensureVisible(secondLabel);
      await tester.pumpAndSettle();
      expect(secondLabel, findsOneWidget);
      expect(tester.getCenter(secondLabel).dy, inInclusiveRange(0, 844));
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('photo workspace and shot editor fit a narrow dark screen', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320 * 3, 720 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final theme = AppTheme.build(
      brightness: Brightness.dark,
      palette: appPalettes.first,
      radiusStyle: AppRadiusStyle.soft,
    );
    final detail = sampleDetail();

    await tester.pumpWidget(
      MaterialApp(
        theme: theme,
        home: PhotoPlanWorkspace(
          initialDetail: detail,
          cachedBaseProject: detail.project,
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);

    await tester.tap(find.text('故事板'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);

    await tester.tap(find.text('现场执行'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);

    await tester.pumpWidget(
      MaterialApp(
        theme: theme,
        home: Scaffold(
          body: PhotoShotEditorSheet(
            initial: detail.project.shots.first,
            roles: detail.project.roles,
            scenes: detail.project.scenes,
            assets: detail.project.assets,
            palette: detail.project.colorPalette,
            onUploadReference:
                ({
                  required Uint8List bytes,
                  required String fileName,
                  required String mimeType,
                }) async {
                  return const PhotoAsset(id: 'asset_new', url: '');
                },
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'photo workspace imports into image and document tools in one tap',
    (tester) async {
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
          home: PhotoPlanWorkspace(
            initialDetail: detail,
            cachedBaseProject: detail.project,
          ),
        ),
      );
      await tester.pumpAndSettle();

      final imageImport = find.text('导入转图');
      expect(imageImport, findsOneWidget);
      await tester.ensureVisible(imageImport);
      await tester.tap(imageImport);
      await tester.pumpAndSettle();
      expect(find.text('MD 转图'), findsOneWidget);
      expect(find.byTooltip('返回'), findsOneWidget);

      final prefs = await SharedPreferences.getInstance();
      final imageState =
          jsonDecode(prefs.getString('markdown_image_state_v1')!) as Map;
      expect(imageState['markdown'], contains('## 拍摄剧本'));
      expect(imageState['markdown'], contains('**模特摆姿**'));

      await tester.tap(find.byTooltip('返回'));
      await tester.pumpAndSettle();

      final documentImport = find.text('导入文档');
      await tester.ensureVisible(documentImport);
      await tester.tap(documentImport);
      await tester.pumpAndSettle();
      expect(find.text('MD 转文档'), findsOneWidget);
      expect(find.text('Word'), findsOneWidget);
      final documentRaw = prefs.getString('markdown_document_state_v1');
      expect(documentRaw, isNotNull);
      expect(documentRaw, contains('## 拍摄剧本'));
      expect(tester.takeException(), isNull);
    },
  );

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

    final genderField = tester.widget<PlanSelectField<String>>(
      find.byType(PlanSelectField<String>),
    );
    expect(genderField.value, '女');
    for (final level in const ['远景', '中景', '近景', '特写']) {
      final chip = tester.widget<FilterChip>(
        find.ancestor(of: find.text(level), matching: find.byType(FilterChip)),
      );
      expect(
        chip.selected,
        isTrue,
        reason: '$level should be selected by default',
      );
    }

    await tester.enterText(find.byType(TextField).first, '城市雨夜重逢');
    await tester.enterText(
      find.byType(TextField).at(1),
      '女生在雨夜街口等朋友，两人一起走到天桥看城市灯光。',
    );
    final sportChip = find.widgetWithText(FilterChip, '运动');
    await tester.ensureVisible(sportChip);
    await tester.tap(sportChip);
    await tester.pump();
    final focalInput = find.byKey(
      const ValueKey('generate-custom-focal-input'),
    );
    await tester.ensureVisible(focalInput);
    await tester.enterText(focalInput, '40');
    await tester.pump();
    final submit = find.widgetWithText(FilledButton, '生成拍摄策划');
    await tester.ensureVisible(submit);
    await tester.drag(
      find.byType(SingleChildScrollView).last,
      const Offset(0, -140),
    );
    await tester.pumpAndSettle();
    await tester.tap(submit);
    await tester.pumpAndSettle();

    expect(submitted?.topic, '城市雨夜重逢');
    expect(submitted?.story, '女生在雨夜街口等朋友，两人一起走到天桥看城市灯光。');
    expect(submitted?.season, currentSeason());
    expect(submitted?.peopleCount, 1);
    expect(submitted?.characters.first.gender, '女');
    expect(submitted?.angles, orderedEquals(['远景', '中景', '近景', '特写']));
    expect(submitted?.actions, orderedEquals(['跑', '跳']));
    expect(submitted?.focalLengths, contains(40));
  });
}
