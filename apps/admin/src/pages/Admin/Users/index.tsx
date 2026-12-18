import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Avatar,
  Button,
  Card,
  Descriptions,
  Input,
  Modal,
  Select,
  SideSheet,
  Space,
  Spin,
  Table,
  Tag,
  Toast,
  Typography,
} from '@douyinfe/semi-ui';
import {
  IconEdit,
  IconEyeOpened,
  IconRefresh,
  IconSearch,
} from '@douyinfe/semi-icons';
import type { ColumnProps } from '@douyinfe/semi-ui/lib/es/table';
import {
  fetchAdminUserDetail,
  fetchAdminUsers,
  updateAdminUserStatus,
} from '@/api/AdminUsers';

const { Text, Title } = Typography;
const PAGE_SIZE = 12;

const EMPTY_SUMMARY: Api.AdminUsers.Summary = {
  totalUsers: 0,
  activeUsers: 0,
  memberUsers: 0,
  newThisMonth: 0,
};

const STATUS_OPTIONS: Array<{ label: string; value: string }> = [
  { label: '全部账号状态', value: '-1' },
  { label: '正常', value: '1' },
  { label: '停用', value: '0' },
];

const MEMBERSHIP_OPTIONS: Array<{ label: string; value: string }> = [
  { label: '全部会员类型', value: 'all' },
  { label: 'VIP 会员', value: 'member' },
  { label: '普通用户', value: 'nonmember' },
];

const AdminUsersPage: React.FC = () => {
  const [rows, setRows] = useState<Api.AdminUsers.UserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] =
    useState<Api.AdminUsers.Summary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [pageNum, setPageNum] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [status, setStatus] = useState<string>('-1');
  const [membership, setMembership] = useState<string>('all');
  const [detailVisible, setDetailVisible] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<Api.AdminUsers.UserDetail | null>(null);
  const [editVisible, setEditVisible] = useState(false);
  const [editTarget, setEditTarget] = useState<Api.AdminUsers.UserRow | null>(null);
  const [editStatus, setEditStatus] = useState<'0' | '1'>('1');
  const [editSaving, setEditSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetchAdminUsers({
        pageNum,
        pageSize: PAGE_SIZE,
        keyword: appliedKeyword.trim() || undefined,
        status: status === '-1' ? undefined : Number(status),
        membership:
          membership === 'all'
            ? undefined
            : (membership as 'member' | 'nonmember'),
      });
      if (response.error || !response.data) {
        Toast.error(requestMessage(response.error));
        return;
      }
      setRows(response.data.rows ?? []);
      setTotal(Number(response.data.total) || 0);
      setSummary(response.data.summary ?? EMPTY_SUMMARY);
    } finally {
      setLoading(false);
    }
  }, [appliedKeyword, membership, pageNum, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const applySearch = () => {
    setPageNum(1);
    setAppliedKeyword(keyword.trim());
  };

  const resetSearch = () => {
    setKeyword('');
    setAppliedKeyword('');
    setStatus('-1');
    setMembership('all');
    setPageNum(1);
  };

  const handleViewDetail = useCallback(async (record: Api.AdminUsers.UserRow) => {
    setDetail(null);
    setDetailVisible(true);
    setDetailLoading(true);
    try {
      const response = await fetchAdminUserDetail(record.id);
      if (response.error || !response.data) {
        Toast.error(requestMessage(response.error));
        setDetailVisible(false);
        return;
      }
      setDetail(response.data);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const handleEditStatus = useCallback((record: Api.AdminUsers.UserRow) => {
    if (record.isSuperAdmin) {
      Toast.info('超级管理员账号状态受保护，不能在此停用');
      return;
    }
    setEditTarget(record);
    setEditStatus(Number(record.accountStatus) === 1 ? '1' : '0');
    setEditVisible(true);
  }, []);

  const submitStatusEdit = async () => {
    if (!editTarget) return;
    setEditSaving(true);
    try {
      const response = await updateAdminUserStatus(editTarget.id, {
        status: editStatus === '1' ? 1 : 0,
      });
      if (response.error || !response.data) {
        Toast.error(requestMessage(response.error));
        return;
      }
      Toast.success(editStatus === '1' ? '用户已启用' : '用户已停用');
      setEditVisible(false);
      if (detail && detail.id === editTarget.id) {
        setDetail(response.data);
      }
      await load();
    } finally {
      setEditSaving(false);
    }
  };

  const columns = useMemo<ColumnProps<Api.AdminUsers.UserRow>[]>(
    () => [
      {
        title: '用户',
        dataIndex: 'username',
        width: 300,
        render: (_value, record) => {
          const name = record.nickname || record.username;
          return (
            <div className="admin-users-user-cell">
              <Avatar size="small" color="blue">
                {name.slice(0, 1).toUpperCase()}
              </Avatar>
              <div>
                <Space spacing={6}>
                  <Text strong>{name}</Text>
                  {record.isSuperAdmin ? (
                    <Tag color="violet" size="small">
                      超级管理员
                    </Tag>
                  ) : null}
                  {record.qqBound ? (
                    <Tag color="blue" size="small">
                      已绑 QQ
                    </Tag>
                  ) : null}
                </Space>
                <Text type="tertiary" size="small" className="admin-users-user-meta">
                  @{record.username}
                  {record.email ? ` · ${record.email}` : ' · 未填写邮箱'}
                  {record.phone ? ` · ${record.phone}` : ''}
                </Text>
              </div>
            </div>
          );
        },
      },
      {
        title: '角色',
        dataIndex: 'roleNames',
        width: 160,
        render: (value: string) => (
          <Text ellipsis={{ showTooltip: true }}>{value || '未分配角色'}</Text>
        ),
      },
      {
        title: '账户状态',
        dataIndex: 'accountStatus',
        width: 100,
        render: (value: number) => (
          <Tag color={Number(value) === 1 ? 'green' : 'red'} size="small">
            {Number(value) === 1 ? '正常' : '停用'}
          </Tag>
        ),
      },
      {
        title: '会员状态',
        dataIndex: 'isMember',
        width: 170,
        render: (_value, record) => {
          if (record.isSuperAdmin) {
            return (
              <Tag color="violet" size="small">
                管理员
              </Tag>
            );
          }
          if (!record.isMember) {
            return (
              <Tag color="grey" size="small">
                普通用户
              </Tag>
            );
          }
          return (
            <div className="admin-users-membership">
              <Tag color="orange" size="small">
                {record.planName || '会员'}
              </Tag>
              <Text type="tertiary" size="small">
                {record.permanent ? '永久有效' : record.expiresAt || '已开通'}
              </Text>
            </div>
          );
        },
      },
      {
        title: 'AI 使用',
        dataIndex: 'aiTaskCount',
        width: 100,
        align: 'right',
        render: (value: number) => (
          <Text strong>{Number(value || 0).toLocaleString()} 次</Text>
        ),
      },
      {
        title: '注册时间',
        dataIndex: 'createdAt',
        width: 165,
        render: (value: string) => value || '-',
      },
      {
        title: '最近登录',
        dataIndex: 'lastLoginTime',
        width: 165,
        render: (value: string) => value || '从未登录',
      },
      {
        title: '操作',
        key: 'operate',
        width: 160,
        fixed: 'right',
        render: (_value, record) => (
          <Space spacing={4}>
            <Button
              size="small"
              theme="borderless"
              icon={<IconEyeOpened />}
              onClick={() => void handleViewDetail(record)}
            >
              详情
            </Button>
            <Button
              size="small"
              theme="borderless"
              icon={<IconEdit />}
              disabled={record.isSuperAdmin}
              title={
                record.isSuperAdmin
                  ? '超级管理员账号状态受保护'
                  : '编辑账号状态'
              }
              onClick={() => handleEditStatus(record)}
            >
              编辑
            </Button>
          </Space>
        ),
      },
    ],
    [handleEditStatus, handleViewDetail]
  );

  const pagination = {
    currentPage: pageNum,
    pageSize: PAGE_SIZE,
    total,
    onPageChange: (page: number) => setPageNum(page),
  };

  const detailRows = detail
    ? [
        { key: '用户 ID', value: detail.id },
        { key: '用户名', value: detail.username || '-' },
        { key: '昵称', value: detail.nickname || '-' },
        { key: '邮箱', value: detail.email || '-' },
        { key: '手机号', value: detail.phone || '-' },
        {
          key: '账号状态',
          value: (
            <Tag color={Number(detail.accountStatus) === 1 ? 'green' : 'red'} size="small">
              {Number(detail.accountStatus) === 1 ? '正常' : '停用'}
            </Tag>
          ),
        },
        { key: '角色', value: detail.roleNames || '未分配角色' },
        {
          key: 'QQ 绑定',
          value: detail.qqBound ? (
            <Space spacing={6} wrap>
              <Tag color="blue" size="small">
                已绑定
              </Tag>
              <Text>{detail.qqNickname || 'QQ 用户'}</Text>
              {detail.qqBoundAt ? (
                <Text type="tertiary" size="small">
                  {detail.qqBoundAt}
                </Text>
              ) : null}
            </Space>
          ) : (
            <Text type="tertiary">未绑定 QQ</Text>
          ),
        },
        {
          key: '会员状态',
          value: detail.isSuperAdmin ? (
            <Tag color="violet" size="small">
              超级管理员
            </Tag>
          ) : detail.isMember ? (
            <Tag color="orange" size="small">
              {detail.planName || '会员'}
            </Tag>
          ) : (
            <Tag color="grey" size="small">
              普通用户
            </Tag>
          ),
        },
        {
          key: '会员到期',
          value: detail.isMember
            ? detail.permanent
              ? '永久有效'
              : detail.expiresAt || '-'
            : '-',
        },
        { key: '会员备注', value: detail.membershipNotes || '-' },
        { key: 'AI 使用次数', value: `${Number(detail.aiTaskCount || 0).toLocaleString()} 次` },
        { key: '注册时间', value: detail.createdAt || '-' },
        { key: '最近登录', value: detail.lastLoginTime || '从未登录' },
        { key: '个性签名', value: detail.signature || '-' },
      ]
    : [];

  return (
    <div className="ai-page admin-users-page">
      <header className="ai-page-head">
        <div>
          <h1>用户管理</h1>
          <Text className="ai-page-subtitle">
            查看本软件的全部注册用户、角色、会员状态和 AI 使用情况。密码与密钥不会在此接口中返回。
          </Text>
        </div>
        <Button icon={<IconRefresh />} loading={loading} onClick={() => void load()}>
          刷新
        </Button>
      </header>

      <section className="admin-users-summary">
        <SummaryCard label="全部用户" value={summary.totalUsers} tone="blue" />
        <SummaryCard label="正常账号" value={summary.activeUsers} tone="green" />
        <SummaryCard label="VIP 会员" value={summary.memberUsers} tone="orange" />
        <SummaryCard label="本月新增" value={summary.newThisMonth} tone="violet" />
      </section>

      <Card bodyStyle={{ padding: 16 }}>
        <div className="admin-users-toolbar">
          <Input
            value={keyword}
            onChange={setKeyword}
            onEnterPress={applySearch}
            prefix={<IconSearch />}
            placeholder="搜索用户名、昵称、邮箱或手机号"
            showClear
            style={{ width: 320, maxWidth: '100%' }}
          />
          <Select<string>
            value={status}
            onChange={(value) => {
              setStatus(String(value ?? '-1'));
              setPageNum(1);
            }}
            optionList={STATUS_OPTIONS}
            style={{ width: 150 }}
          />
          <Select<string>
            value={membership}
            onChange={(value) => {
              setMembership(String(value ?? 'all'));
              setPageNum(1);
            }}
            optionList={MEMBERSHIP_OPTIONS}
            style={{ width: 160 }}
          />
          <Button type="primary" icon={<IconSearch />} onClick={applySearch}>
            搜索
          </Button>
          <Button onClick={resetSearch}>重置</Button>
        </div>

        <div className="admin-users-table-head">
          <div>
            <Title heading={5} style={{ margin: 0 }}>
              软件用户列表
            </Title>
            <Text type="tertiary" size="small">
              共 {total.toLocaleString()} 位用户
            </Text>
          </div>
          <Text type="tertiary" size="small">
            当前页 {rows.length} 条
          </Text>
        </div>

        <Table
          loading={loading}
          columns={columns}
          dataSource={rows}
          pagination={pagination}
          rowKey="id"
          empty="没有找到符合条件的软件用户"
        />
      </Card>

      <SideSheet
        title="用户详情"
        size="medium"
        visible={detailVisible}
        onCancel={() => setDetailVisible(false)}
        bodyStyle={{ padding: '18px 20px 28px' }}
      >
        {detailLoading || !detail ? (
          <div className="admin-users-detail-loading">
            <Spin size="large" />
          </div>
        ) : (
          <>
            <div className="admin-users-detail-head">
              <Avatar size="large" color="blue" src={detail.avatar || undefined}>
                {(detail.nickname || detail.username || 'U').slice(0, 1).toUpperCase()}
              </Avatar>
              <div>
                <Space spacing={6} wrap>
                  <Title heading={4} style={{ margin: 0 }}>
                    {detail.nickname || detail.username}
                  </Title>
                  <Tag
                    color={Number(detail.accountStatus) === 1 ? 'green' : 'red'}
                    size="small"
                  >
                    {Number(detail.accountStatus) === 1 ? '正常' : '停用'}
                  </Tag>
                  {detail.qqBound ? (
                    <Tag color="blue" size="small">
                      已绑 QQ
                    </Tag>
                  ) : null}
                </Space>
                <Text type="tertiary" size="small">
                  @{detail.username} · 用户 ID {detail.id}
                </Text>
              </div>
            </div>

            <Descriptions
              className="admin-users-detail-table"
              layout="horizontal"
              size="small"
              column={1}
              data={detailRows}
            />
          </>
        )}
      </SideSheet>

      <Modal
        title={`编辑用户状态 · ${editTarget?.nickname || editTarget?.username || ''}`}
        visible={editVisible}
        confirmLoading={editSaving}
        okText="保存修改"
        onOk={() => void submitStatusEdit()}
        onCancel={() => setEditVisible(false)}
      >
        <div className="admin-users-edit-summary">
          <Avatar size="small" color="blue">
            {(editTarget?.nickname || editTarget?.username || 'U').slice(0, 1).toUpperCase()}
          </Avatar>
          <div>
            <Text strong>{editTarget?.nickname || editTarget?.username}</Text>
            <Text type="tertiary" size="small" style={{ display: 'block' }}>
              @{editTarget?.username} · {editTarget?.email || '未填写邮箱'}
            </Text>
          </div>
        </div>

        <label className="admin-users-status-field">
          <Text strong>账号状态</Text>
          <Select<string>
            value={editStatus}
            onChange={(value) => setEditStatus(String(value) === '1' ? '1' : '0')}
            optionList={[
              { label: '正常（允许登录）', value: '1' },
              { label: '停用（禁止登录）', value: '0' },
            ]}
            style={{ width: '100%', marginTop: 8 }}
          />
        </label>

        {editStatus === '0' ? (
          <div className="admin-users-status-warning">
            停用后该用户将无法继续登录，当前已签发的登录令牌也会失效。
          </div>
        ) : null}
      </Modal>
    </div>
  );
};

const SummaryCard: React.FC<{
  label: string;
  value: number;
  tone: 'blue' | 'green' | 'orange' | 'violet';
}> = ({ label, value, tone }) => (
  <div className={`admin-users-summary-card is-${tone}`}>
    <span>{label}</span>
    <strong>{Number(value || 0).toLocaleString()}</strong>
  </div>
);

function requestMessage(error: unknown) {
  if (!error) return '请求失败';
  const candidate = error as {
    message?: string;
    response?: { data?: { msg?: string } };
  };
  return candidate.response?.data?.msg || candidate.message || '请求失败';
}

export default AdminUsersPage;
