declare namespace Api {
  namespace AdminUsers {
    interface Summary {
      totalUsers: number;
      activeUsers: number;
      memberUsers: number;
      newThisMonth: number;
    }

    interface UserRow {
      id: number;
      username: string;
      nickname: string;
      email: string;
      phone: string;
      accountStatus: number;
      roleNames: string;
      isSuperAdmin: boolean;
      qqBound: boolean;
      isMember: boolean;
      membershipStatus: string;
      planName: string;
      expiresAt: string;
      permanent: boolean;
      aiTaskCount: number;
      createdAt: string;
      lastLoginTime: string;
    }

    interface UserDetail extends UserRow {
      avatar: string;
      gender: number;
      birthday: string;
      signature: string;
      qqNickname: string;
      qqAvatarUrl: string;
      qqBoundAt: string;
      membershipNotes: string;
      membershipGrantedBy: string;
      membershipUpdatedAt: string;
    }

    interface UpdateStatusRequest {
      status: 0 | 1;
    }

    interface Result {
      rows: UserRow[];
      total: number;
      summary: Summary;
    }

    interface SearchParams {
      pageNum: number;
      pageSize: number;
      keyword?: string;
      status?: number;
      membership?: 'member' | 'nonmember';
    }
  }
}
