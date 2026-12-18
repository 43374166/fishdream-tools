import 'package:flutter_test/flutter_test.dart';
import 'package:multi_ai_platform/core/legal/legal_content.dart';
import 'package:multi_ai_platform/core/models/auth_models.dart';
import 'package:multi_ai_platform/core/models/user_models.dart';

void main() {
  test(
    'parses the real user profile DTO including QQ binding and user info',
    () {
      final profile = UserProfile.fromJson({
        'id': 7,
        'username': 'dreamer',
        'email': 'dreamer@example.com',
        'phone': '13800000000',
        'status': 1,
        'lastLoginTime': '2026-12-18 10:00:00',
        'createdAt': '2026-01-01 09:00:00',
        'updatedAt': '2026-12-18 10:00:00',
        'roles': ['user'],
        'permissions': <String>[],
        'superadmin': false,
        'userInfo': {
          'id': 3,
          'userId': 7,
          'nickname': '追光者',
          'avatar': 'https://example.com/avatar.jpg',
          'gender': 2,
          'birthday': '2000-05-06',
          'signature': '把日常拍成电影',
        },
        'qqBinding': {
          'bound': true,
          'nickname': 'QQ 昵称',
          'avatarUrl': 'https://example.com/qq.jpg',
          'boundAt': '2026-12-18 10:00:00',
          'canUnbind': true,
        },
      });

      expect(profile.id, 7);
      expect(profile.nickname, '追光者');
      expect(profile.gender, 2);
      expect(profile.avatarUrl, 'https://example.com/avatar.jpg');
      expect(profile.qqBinding?.bound, isTrue);
      expect(profile.qqBinding?.canUnbind, isTrue);
    },
  );

  test('parses membership status and keeps unlimited quota as -1', () {
    final status = MembershipStatus.fromJson({
      'active': true,
      'superadmin': false,
      'planName': '标准会员',
      'expiresAt': '2027-12-18 00:00:00',
      'permanent': false,
      'status': 'active',
      'monthlyQuota': 50,
      'monthlyUsed': 3,
      'remainingAudits': 47,
      'historyRetentionDays': -1,
      'features': {
        'planMemberMonthlyAiQuota': -1,
        'videoPlanMemberProjectLimit': -1,
        'registerVipDays': 7,
      },
    });

    expect(status.isMember, isTrue);
    expect(status.features.planMemberMonthlyAiQuota, -1);
    expect(status.features.videoPlanMemberProjectLimit, -1);
    expect(status.features.registerVipDays, 7);
    expect(status.remainingAudits, 47);
  });

  test('parses QQ QR status token envelope', () {
    final status = QqQrStatus.fromJson({
      'status': 'confirmed',
      'expiresAt': '2026-12-18T12:00:00Z',
      'token': {
        'accessToken': 'Bearer access',
        'refreshToken': 'Bearer refresh',
        'userId': 7,
      },
    });
    expect(status.status, 'confirmed');
    expect(status.token?['accessToken'], 'Bearer access');
  });

  test('bundled legal documents match the web version and are complete', () {
    expect(currentLegalVersion, '2026-12-17');
    expect(termsDocument.sections.length, 13);
    expect(privacyDocument.sections.length, 12);
    expect(termsDocument.title, '用户协议');
    expect(privacyDocument.title, '隐私政策');
    expect(termsDocument.sections.first.title, contains('协议范围'));
  });
}
