import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Card,
  Checkbox,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Space,
  Table,
  Tag,
  Toast,
  Typography,
} from '@douyinfe/semi-ui';
import {
  IconRefresh,
  IconSearch,
  IconSetting,
  IconUser,
} from '@douyinfe/semi-icons';
import type { ColumnProps } from '@douyinfe/semi-ui/lib/es/table';
import { useNavigate } from 'react-router-dom';
import {
  fetchMembershipUsers,
  grantMembership,
  revokeMembership,
} from '@/api/Membership';

const { Text } = Typography;
const PAGE_SIZE = 12;

const MembershipUsersAdmin: React.FC = () => {
  const navigate = useNavigate();
  const [rows, setRows] = useState<Api.Membership.AdminUserItem[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [memberOnly, setMemberOnly] = useState(false);
  const [usersLoading, setUsersLoading] = useState(false);
  const [grantVisible, setGrantVisible] = useState(false);
  const [grantUser, setGrantUser] =
    useState<Api.Membership.AdminUserItem | null>(null);
  const [grantSaving, setGrantSaving] = useState(false);
  const [planName, setPlanName] = useState('标准会员');
  const [days, setDays] = useState(30);
  const [permanent, setPermanent] = useState(false);
  const [notes, setNotes] = useState('');

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const response = await fetchMembershipUsers({
        pageNum,
        pageSize: PAGE_SIZE,
        keyword: keyword.trim() || undefined,
        filter: memberOnly ? 'member' : undefined,
      });
      if (response.error || !response.data) {
        Toast.error(requestMessage(response.error));
        return;
      }
      setRows(response.data.rows ?? []);
      setTotal(response.data.total ?? 0);
    } finally {
      setUsersLoading(false);
    }
  }, [keyword, memberOnly, pageNum]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const openGrant = useCallback((user: Api.Membership.AdminUserItem) => {
    setGrantUser(user);
    setPlanName(user.planName || '标准会员');
    setDays(30);
    setPermanent(false);
    setNotes('');
    setGrantVisible(true);
  }, []);

  const submitGrant = async () => {
    if (!grantUser) return;
    if (!permanent && days <= 0) {
      Toast.warning('请填写会员有效天数');
      return;
    }
    setGrantSaving(true);
    try {
      const response = await grantMembership(grantUser.id, {
        planName: planName.trim() || '标准会员',
        days,
        permanent,
        notes: notes.trim(),
      });
      if (response.error) {
        Toast.error(requestMessage(response.error));
        return;
      }
      Toast.success('会员已开通');
      setGrantVisible(false);
      void loadUsers();
    } finally {
      setGrantSaving(false);
    }
  };

  const revoke = useCallback(async (user: Api.Membership.AdminUserItem) => {
    const response = await revokeMembership(user.id);
    if (response.error) {
      Toast.error(requestMessage(response.error));
      return;
    }
    Toast.success('会员已取消');
    void loadUsers();
  }, [loadUsers]);

  const columns = useMemo<ColumnProps<Api.Membership.AdminUserItem>[]>(
    () => [
      {
        title: '用户',
        dataIndex: 'username',
        render: (_value, record) => (
          <div>
            <Text strong>{record.nickname || record.username}</Text>
            <Text
              type="tertiary"
              size="small"
              style={{ display: 'block', marginTop: 4 }}
            >
              @{record.username} · {record.email || '未填写邮箱'}
            </Text>
          </div>
        ),
      },
      {
        title: '账号',
        dataIndex: 'accountStatus',
        width: 90,
        render: (value) => (
          <Tag color={Number(value) === 1 ? 'green' : 'red'} size="small">
            {Number(value) === 1 ? '正常' : '停用'}
          </Tag>
        ),
      },
      {
        title: '会员状态',
        dataIndex: 'isMember',
        width: 150,
        render: (_value, record) => <MembershipTag record={record} />,
      },
      {
        title: '到期时间',
        dataIndex: 'expiresAt',
        width: 170,
        render: (_value, record) => {
          if (!record.isMember) return '-';
          if (record.permanent) return '永久';
          return record.expiresAt || '-';
        },
      },
      {
        title: '操作',
        width: 170,
        render: (_value, record) =>
          record.isSuperAdmin ? (
            <Text type="tertiary" size="small">
              管理员自动拥有全部权限
            </Text>
          ) : (
            <Space>
              <Button
                size="small"
                theme="borderless"
                type="primary"
                icon={<IconUser />}
                onClick={() => openGrant(record)}
              >
                {record.isMember ? '调整' : '开通'}
              </Button>
              {record.isMember ? (
                <Popconfirm
                  title="确认取消该用户的会员？"
                  onConfirm={() => void revoke(record)}
                >
                  <Button size="small" theme="borderless" type="danger">
                    取消
                  </Button>
                </Popconfirm>
              ) : null}
            </Space>
          ),
      },
    ],
    [openGrant, revoke]
  );

  return (
    <div className="ai-page membership-admin-page membership-users-page">
      <header className="ai-page-head">
        <div>
          <h1>会员用户</h1>
          <Text className="ai-page-subtitle">
            查看用户会员状态，并为用户开通、调整或取消会员。免费版与会员额度请到「会员设置」中配置。
          </Text>
        </div>
        <div className="membership-page-actions">
          <Button
            icon={<IconSetting />}
            onClick={() => navigate('/admin/membership')}
          >
            会员设置
          </Button>
          <Button icon={<IconRefresh />} loading={usersLoading} onClick={() => void loadUsers()}>
            刷新
          </Button>
        </div>
      </header>

      <Card>
        <div className="membership-toolbar">
          <div className="ai-history-filters">
            <Input
              prefix={<IconSearch />}
              value={keyword}
              onChange={setKeyword}
              onEnterPress={() => setPageNum(1)}
              placeholder="搜索账号、昵称或邮箱"
              showClear
              style={{ width: 280 }}
            />
            <Button
              theme={memberOnly ? 'solid' : 'borderless'}
              type={memberOnly ? 'primary' : 'tertiary'}
              onClick={() => {
                setMemberOnly((value) => !value);
                setPageNum(1);
              }}
            >
              只看会员
            </Button>
          </div>
          <Text type="tertiary" size="small">
            共 {total} 个账号
          </Text>
        </div>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={rows}
          loading={usersLoading}
          pagination={{
            currentPage: pageNum,
            pageSize: PAGE_SIZE,
            total,
            onPageChange: setPageNum,
            showSizeChanger: false,
          }}
          style={{ marginTop: 16 }}
        />
      </Card>

      <Modal
        title={`开通会员 · ${grantUser?.nickname || grantUser?.username || ''}`}
        visible={grantVisible}
        confirmLoading={grantSaving}
        onOk={() => void submitGrant()}
        onCancel={() => setGrantVisible(false)}
        okText="确认开通"
      >
        <div className="membership-grant-meta">
          <IconUser />
          <Text>
            {grantUser?.username} · 当前状态：
            {grantUser?.isMember ? grantUser.planName || '会员' : '非会员'}
          </Text>
        </div>
        <div className="ai-field-stack">
          <label className="ai-field-label">
            会员名称
            <Input
              value={planName}
              onChange={setPlanName}
              placeholder="标准会员"
              style={{ marginTop: 8 }}
            />
          </label>
          <label className="ai-field-label">
            有效天数
            <InputNumber
              value={days}
              min={1}
              max={3650}
              disabled={permanent}
              onChange={(value) => setDays(Number(value) || 30)}
              style={{ width: '100%', marginTop: 8 }}
            />
          </label>
          <Checkbox
            checked={permanent}
            onChange={(event) => setPermanent(Boolean(event.target.checked))}
          >
            永久会员（不设置到期时间）
          </Checkbox>
          <label className="ai-field-label">
            备注
            <Input
              value={notes}
              onChange={setNotes}
              placeholder="可选，例如：线下开通"
              style={{ marginTop: 8 }}
            />
          </label>
        </div>
      </Modal>
    </div>
  );
};

const MembershipTag: React.FC<{ record: Api.Membership.AdminUserItem }> = ({
  record,
}) => {
  if (record.isSuperAdmin) {
    return (
      <Tag color="blue" size="small">
        超级管理员
      </Tag>
    );
  }
  if (record.isMember) {
    return (
      <Tag color="green" size="small">
        {record.permanent ? '永久会员' : record.planName || '会员'}
      </Tag>
    );
  }
  if (record.membershipStatus === 'expired') {
    return (
      <Tag color="orange" size="small">
        已过期
      </Tag>
    );
  }
  if (record.membershipStatus === 'revoked') {
    return (
      <Tag color="red" size="small">
        已取消
      </Tag>
    );
  }
  return <Tag size="small">普通用户</Tag>;
};

function requestMessage(error: unknown) {
  if (!error) return '请求失败';
  const candidate = error as {
    message?: string;
    response?: { data?: { msg?: string } };
  };
  return candidate.response?.data?.msg || candidate.message || '请求失败';
}

export default MembershipUsersAdmin;
