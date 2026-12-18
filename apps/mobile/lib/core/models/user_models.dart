int _intValue(dynamic value) => int.tryParse(value?.toString() ?? '') ?? 0;

double _doubleValue(dynamic value) =>
    double.tryParse(value?.toString() ?? '') ?? 0;

bool _boolValue(dynamic value) => value == true || value?.toString() == 'true';

class UserInfo {
  const UserInfo({
    required this.id,
    required this.userId,
    required this.nickname,
    required this.avatar,
    required this.gender,
    required this.birthday,
    required this.signature,
    required this.createdAt,
    required this.updatedAt,
  });

  final int id;
  final int userId;
  final String nickname;
  final String avatar;
  final int gender;
  final String birthday;
  final String signature;
  final String createdAt;
  final String updatedAt;

  factory UserInfo.fromJson(Map<String, dynamic> json) {
    return UserInfo(
      id: _intValue(json['id']),
      userId: _intValue(json['userId']),
      nickname: json['nickname']?.toString() ?? '',
      avatar: json['avatar']?.toString() ?? '',
      gender: _intValue(json['gender']),
      birthday: json['birthday']?.toString() ?? '',
      signature: json['signature']?.toString() ?? '',
      createdAt: json['createdAt']?.toString() ?? '',
      updatedAt: json['updatedAt']?.toString() ?? '',
    );
  }
}

class QqBinding {
  const QqBinding({
    required this.bound,
    required this.nickname,
    required this.avatarUrl,
    required this.boundAt,
    required this.canUnbind,
  });

  final bool bound;
  final String nickname;
  final String avatarUrl;
  final String boundAt;
  final bool canUnbind;

  factory QqBinding.fromJson(Map<String, dynamic> json) {
    return QqBinding(
      bound: _boolValue(json['bound']),
      nickname: json['nickname']?.toString() ?? '',
      avatarUrl: json['avatarUrl']?.toString() ?? '',
      boundAt: json['boundAt']?.toString() ?? '',
      canUnbind: _boolValue(json['canUnbind']),
    );
  }
}

class UserProfile {
  const UserProfile({
    required this.id,
    required this.username,
    required this.email,
    required this.phone,
    required this.status,
    required this.lastLoginTime,
    required this.createdAt,
    required this.updatedAt,
    required this.roles,
    required this.permissions,
    required this.superadmin,
    this.userInfo,
    this.qqBinding,
  });

  final int id;
  final String username;
  final String email;
  final String phone;
  final int status;
  final String lastLoginTime;
  final String createdAt;
  final String updatedAt;
  final List<String> roles;
  final List<String> permissions;
  final bool superadmin;
  final UserInfo? userInfo;
  final QqBinding? qqBinding;

  String get nickname {
    final value = userInfo?.nickname.trim() ?? '';
    return value.isEmpty ? username : value;
  }

  String get avatarUrl => userInfo?.avatar.trim() ?? '';

  String get signature => userInfo?.signature.trim() ?? '';

  int get gender => userInfo?.gender ?? 0;

  String get birthday => userInfo?.birthday.trim() ?? '';

  bool get accountEnabled => status == 1;

  factory UserProfile.fromJson(Map<String, dynamic> json) {
    final rawInfo = json['userInfo'];
    final rawQq = json['qqBinding'];
    return UserProfile(
      id: _intValue(json['id']),
      username: json['username']?.toString() ?? '',
      email: json['email']?.toString() ?? '',
      phone: json['phone']?.toString() ?? '',
      status: _intValue(json['status']),
      lastLoginTime: json['lastLoginTime']?.toString() ?? '',
      createdAt: json['createdAt']?.toString() ?? '',
      updatedAt: json['updatedAt']?.toString() ?? '',
      roles: [
        for (final item in (json['roles'] as List<dynamic>? ?? const []))
          item.toString(),
      ],
      permissions: [
        for (final item in (json['permissions'] as List<dynamic>? ?? const []))
          item.toString(),
      ],
      superadmin: _boolValue(json['superadmin']),
      userInfo: rawInfo is Map
          ? UserInfo.fromJson(rawInfo.cast<String, dynamic>())
          : null,
      qqBinding: rawQq is Map
          ? QqBinding.fromJson(rawQq.cast<String, dynamic>())
          : null,
    );
  }
}

class UpdateProfileRequest {
  const UpdateProfileRequest({
    required this.email,
    required this.phone,
    required this.nickname,
    required this.gender,
    required this.birthday,
    required this.signature,
  });

  final String email;
  final String phone;
  final String nickname;
  final int gender;
  final String birthday;
  final String signature;

  Map<String, dynamic> toJson() => {
    'email': email.trim(),
    'phone': phone.trim(),
    'nickname': nickname.trim(),
    'gender': gender,
    'birthday': birthday.trim(),
    'signature': signature.trim(),
  };
}

class MembershipFeatures {
  const MembershipFeatures({
    required this.freeMonthlyAuditQuota,
    required this.memberMonthlyAuditQuota,
    required this.historyFreeRetentionDays,
    required this.historyMemberRetentionDays,
    required this.imageAuditRequired,
    required this.fullReportRequired,
    required this.planFreeMonthlyAiQuota,
    required this.planMemberMonthlyAiQuota,
    required this.planFreeProjectLimit,
    required this.planMemberProjectLimit,
    required this.videoPlanFreeMonthlyAiQuota,
    required this.videoPlanMemberMonthlyAiQuota,
    required this.videoPlanFreeProjectLimit,
    required this.videoPlanMemberProjectLimit,
    required this.gadgetFreeDailyQuota,
    required this.gadgetMemberDailyQuota,
    required this.gadgetFreeMaxLongEdge,
    required this.gadgetMemberMaxLongEdge,
    required this.gadgetFreeAllowZip,
    required this.gadgetMemberAllowZip,
    required this.gadgetFreeWatermarkEnabled,
    required this.gadgetMemberWatermarkEnabled,
    required this.gadgetWatermarkText,
    required this.gadgetWatermarkOpacity,
    required this.contractDraftRequired,
    required this.dataAnalysisAiRequired,
    required this.wechatArticleAiRequired,
    required this.pptAiRequired,
    required this.markdownAiRequired,
    required this.registerVipDays,
  });

  final int freeMonthlyAuditQuota;
  final int memberMonthlyAuditQuota;
  final int historyFreeRetentionDays;
  final int historyMemberRetentionDays;
  final bool imageAuditRequired;
  final bool fullReportRequired;
  final int planFreeMonthlyAiQuota;
  final int planMemberMonthlyAiQuota;
  final int planFreeProjectLimit;
  final int planMemberProjectLimit;
  final int videoPlanFreeMonthlyAiQuota;
  final int videoPlanMemberMonthlyAiQuota;
  final int videoPlanFreeProjectLimit;
  final int videoPlanMemberProjectLimit;
  final int gadgetFreeDailyQuota;
  final int gadgetMemberDailyQuota;
  final int gadgetFreeMaxLongEdge;
  final int gadgetMemberMaxLongEdge;
  final bool gadgetFreeAllowZip;
  final bool gadgetMemberAllowZip;
  final bool gadgetFreeWatermarkEnabled;
  final bool gadgetMemberWatermarkEnabled;
  final String gadgetWatermarkText;
  final double gadgetWatermarkOpacity;
  final bool contractDraftRequired;
  final bool dataAnalysisAiRequired;
  final bool wechatArticleAiRequired;
  final bool pptAiRequired;
  final bool markdownAiRequired;
  final int registerVipDays;

  factory MembershipFeatures.fromJson(Map<String, dynamic> json) {
    return MembershipFeatures(
      freeMonthlyAuditQuota: _intValue(json['freeMonthlyAuditQuota']),
      memberMonthlyAuditQuota: _intValue(json['memberMonthlyAuditQuota']),
      historyFreeRetentionDays: _intValue(json['historyFreeRetentionDays']),
      historyMemberRetentionDays: _intValue(json['historyMemberRetentionDays']),
      imageAuditRequired: _boolValue(json['imageAuditRequired']),
      fullReportRequired: _boolValue(json['fullReportRequired']),
      planFreeMonthlyAiQuota: _intValue(json['planFreeMonthlyAiQuota']),
      planMemberMonthlyAiQuota: _intValue(json['planMemberMonthlyAiQuota']),
      planFreeProjectLimit: _intValue(json['planFreeProjectLimit']),
      planMemberProjectLimit: _intValue(json['planMemberProjectLimit']),
      videoPlanFreeMonthlyAiQuota: _intValue(
        json['videoPlanFreeMonthlyAiQuota'],
      ),
      videoPlanMemberMonthlyAiQuota: _intValue(
        json['videoPlanMemberMonthlyAiQuota'],
      ),
      videoPlanFreeProjectLimit: _intValue(json['videoPlanFreeProjectLimit']),
      videoPlanMemberProjectLimit: _intValue(
        json['videoPlanMemberProjectLimit'],
      ),
      gadgetFreeDailyQuota: _intValue(json['gadgetFreeDailyQuota']),
      gadgetMemberDailyQuota: _intValue(json['gadgetMemberDailyQuota']),
      gadgetFreeMaxLongEdge: _intValue(json['gadgetFreeMaxLongEdge']),
      gadgetMemberMaxLongEdge: _intValue(json['gadgetMemberMaxLongEdge']),
      gadgetFreeAllowZip: _boolValue(json['gadgetFreeAllowZip']),
      gadgetMemberAllowZip: _boolValue(json['gadgetMemberAllowZip']),
      gadgetFreeWatermarkEnabled: _boolValue(
        json['gadgetFreeWatermarkEnabled'],
      ),
      gadgetMemberWatermarkEnabled: _boolValue(
        json['gadgetMemberWatermarkEnabled'],
      ),
      gadgetWatermarkText:
          json['gadgetWatermarkText']?.toString() ?? '鱼梦工具 · 免费版',
      gadgetWatermarkOpacity: _doubleValue(json['gadgetWatermarkOpacity']),
      contractDraftRequired: _boolValue(json['contractDraftRequired']),
      dataAnalysisAiRequired: _boolValue(json['dataAnalysisAiRequired']),
      wechatArticleAiRequired: _boolValue(json['wechatArticleAiRequired']),
      pptAiRequired: _boolValue(json['pptAiRequired']),
      markdownAiRequired: _boolValue(json['markdownAiRequired']),
      registerVipDays: _intValue(json['registerVipDays']),
    );
  }
}

class MembershipStatus {
  const MembershipStatus({
    required this.active,
    required this.superadmin,
    required this.planName,
    required this.expiresAt,
    required this.permanent,
    required this.status,
    required this.features,
    required this.monthlyQuota,
    required this.monthlyUsed,
    required this.remainingAudits,
    required this.historyRetentionDays,
  });

  final bool active;
  final bool superadmin;
  final String planName;
  final String expiresAt;
  final bool permanent;
  final String status;
  final MembershipFeatures features;
  final int monthlyQuota;
  final int monthlyUsed;
  final int remainingAudits;
  final int historyRetentionDays;

  bool get isMember => active || superadmin;

  factory MembershipStatus.fromJson(Map<String, dynamic> json) {
    final rawFeatures = json['features'];
    return MembershipStatus(
      active: _boolValue(json['active']),
      superadmin: _boolValue(json['superadmin']),
      planName: json['planName']?.toString() ?? '免费用户',
      expiresAt: json['expiresAt']?.toString() ?? '',
      permanent: _boolValue(json['permanent']),
      status: json['status']?.toString() ?? '',
      features: rawFeatures is Map
          ? MembershipFeatures.fromJson(rawFeatures.cast<String, dynamic>())
          : MembershipFeatures.fromJson(const {}),
      monthlyQuota: _intValue(json['monthlyQuota']),
      monthlyUsed: _intValue(json['monthlyUsed']),
      remainingAudits: _intValue(json['remainingAudits']),
      historyRetentionDays: _intValue(json['historyRetentionDays']),
    );
  }
}

class MembershipPublicInfo {
  const MembershipPublicInfo({required this.registerVipDays});

  final int registerVipDays;

  factory MembershipPublicInfo.fromJson(Map<String, dynamic> json) {
    return MembershipPublicInfo(
      registerVipDays: _intValue(json['registerVipDays']),
    );
  }
}
