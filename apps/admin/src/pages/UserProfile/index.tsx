import React, { useState, useEffect } from 'react';
import { Card, Tabs, Form, Button, Space, Descriptions, Spin, Notification, Select, Tag } from '@douyinfe/semi-ui';
import { fetchGetUserProfile, fetchUpdateUserProfile, fetchChangePassword } from '@/api/System';
import AvatarUpload from '@/components/AvatarUpload';
import dayjs from 'dayjs';

// 响应式断点常量
const BREAKPOINT_MOBILE = 768;

const { TabPane } = Tabs;
const { Option } = Select;

const UserProfile: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Api.User.UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState('profile');
  const [newPassword, setNewPassword] = useState('');
  const [isMobile, setIsMobile] = useState(false);

  // 检测屏幕尺寸
  const checkScreenSize = () => {
    setIsMobile(window.innerWidth < BREAKPOINT_MOBILE);
  };

  // 获取用户信息
  const getUserProfile = async () => {
    try {
      setLoading(true);
      const { data, error } = await fetchGetUserProfile();
      if (!error && data) {
        setProfile(data);
      } else {
        Notification.error({ content: '获取用户信息失败' });
      }
    } catch (error) {
      Notification.error({ content: '获取用户信息失败' + error });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getUserProfile();

    // 初始化检测屏幕尺寸
    checkScreenSize();

    // 监听窗口大小变化
    window.addEventListener('resize', checkScreenSize);

    return () => {
      window.removeEventListener('resize', checkScreenSize);
    };
  }, []);

  // 更新个人信息
  const handleUpdateProfile = async (values: any) => {
    try {
      values.birthday = values.birthday ? dayjs(values.birthday).format('YYYY-MM-DD') : null;
      const { error } = await fetchUpdateUserProfile(values);
      if (!error) {
        Notification.success({ content: '个人信息更新成功' });
        getUserProfile(); // 重新获取最新信息
      } else {
        Notification.error({ content: '个人信息更新失败' });
      }
    } catch (error) {
      Notification.error({ content: '个人信息更新失败' + error });
    }
  };

  const handlePwdChange = (value: string) => {
    setNewPassword(value);
  }

  // 修改密码
  const handleChangePassword = async (values: any) => {
    try {
      const { error } = await fetchChangePassword(values);
      if (!error) {
        Notification.success({ content: '密码修改成功' });
        // 清空密码表单
        const passwordForm = document.getElementById('password-form') as HTMLFormElement;
        if (passwordForm) passwordForm.reset();
      } else {
        Notification.error({ content: '密码修改失败' });
      }
    } catch (error) {
      Notification.error({ content: '密码修改失败' + error });
    }
  };

  // 头像上传成功回调
  const handleAvatarUploadSuccess = () => {
    getUserProfile(); // 重新获取最新信息
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '400px' }}>
        <Spin size="large" />
      </div>
    );
  }

  if (!profile) {
    return <div>用户信息加载失败</div>;
  }

  return (
    <div style={{
      padding: isMobile ? '12px' : '20px',
      maxWidth: '1200px',
      margin: '0 auto'
    }}>
      <h1 style={{
        marginBottom: isMobile ? '16px' : '24px',
        fontSize: isMobile ? '20px' : '24px'
      }}>
        个人中心
      </h1>

      <div style={{
        display: isMobile ? 'flex' : 'grid',
        flexDirection: isMobile ? 'column' : 'row',
        gridTemplateColumns: isMobile ? '1fr' : '1fr 2fr',
        gap: isMobile ? '16px' : '24px'
      }}>
        {/* 基本信息卡片 */}
        <Card title="基本信息" style={{ height: 'fit-content' }}>
          <div className='flex flex-col items-center justify-center' style={{ textAlign: 'center', padding: '20px 0' }}>
            <AvatarUpload
              currentAvatar={profile.userInfo?.avatar}
              username={profile.userInfo?.nickname || profile.username}
              onUploadSuccess={handleAvatarUploadSuccess}
              size="large"
            />
          <h3 style={{ margin: isMobile ? '12px 0 6px' : '16px 0 8px', fontSize: isMobile ? '16px' : '18px' }}>
            {profile.userInfo?.nickname || profile.username}
          </h3>
          <p style={{ color: '#666', margin: 0, fontSize: isMobile ? '14px' : '16px' }}>{profile.email}</p>
        </div>

        <Descriptions
          data={[
            { key: '用户名', value: profile.username },
            { key: '手机号', value: profile.phone || '未设置' },
            { key: '状态', value: <Tag type='solid' color={profile.status === 1 ? 'green' : 'red'}>{profile.status === 1 ? '正常' : '禁用'}</Tag> },
            { key: '最后登录', value: profile.lastLoginTime || '从未登录' },
            { key: '注册时间', value: profile.createdAt },
          ]}
          size={isMobile ? 'small' : 'medium'}
        />
      </Card>

      {/* 功能卡片 */}
      <Card style={{ minHeight: isMobile ? 'auto' : '600px' }}>
          <Tabs activeKey={activeTab} onChange={setActiveTab}>
            <TabPane tab="修改个人信息" itemKey="profile">
              <Form
                onSubmit={handleUpdateProfile}
                style={{ maxWidth: '400px' }}
                initValues={{
                  email: profile.email || '',
                  phone: profile.phone || '',
                  nickname: profile.userInfo?.nickname || '',
                  gender: profile.userInfo?.gender || 0,
                  birthday: profile.userInfo?.birthday ? new Date(profile.userInfo.birthday) : null,
                  signature: profile.userInfo?.signature || ''
                }}
              >
                <Form.Input
                  field="email"
                  label="邮箱"
                  placeholder="请输入邮箱"
                  rules={[
                    { type: 'email', message: '请输入正确的邮箱格式' }
                  ]}
                />
                <Form.Input
                  field="phone"
                  label="手机号"
                  placeholder="请输入手机号"
                  rules={[
                    { pattern: /^1[3-9]\d{9}$/, message: '请输入正确的手机号格式' }
                  ]}
                />
                <Form.Input
                  field="nickname"
                  label="昵称"
                  placeholder="请输入昵称"
                  maxLength={50}
                />
                <Form.Select
                  field="gender"
                  label="性别"
                  placeholder="请选择性别"
                >
                  <Option value={0}>未知</Option>
                  <Option value={1}>男</Option>
                  <Option value={2}>女</Option>
                </Form.Select>
                <Form.DatePicker
                  field="birthday"
                  label="生日"
                  placeholder="请选择生日"
                />
                <Form.TextArea
                  field="signature"
                  label="个性签名"
                  placeholder="请输入个性签名"
                  maxLength={255}
                  autosize
                />
                <Form.Slot>
                  <Space>
                    <Button htmlType="submit" type="primary">保存修改</Button>
                    <Button htmlType="reset">重置</Button>
                  </Space>
                </Form.Slot>
              </Form>
            </TabPane>

            <TabPane tab="修改密码" itemKey="password">
              <Form
                id="password-form"
                onSubmit={handleChangePassword}
                style={{ maxWidth: '400px' }}
              >
                <Form.Input
                  field="oldPassword"
                  label="旧密码"
                  placeholder="请输入旧密码"
                  mode="password"
                  rules={[
                    { required: true, message: '请输入旧密码' },
                    { min: 6, message: '密码长度不能少于6位' }
                  ]}
                />
                <Form.Input
                  field="newPassword"
                  label="新密码"
                  placeholder="请输入新密码"
                  mode="password"
                  onChange={handlePwdChange}
                  rules={[
                    { required: true, message: '请输入新密码' },
                    { min: 6, message: '密码长度不能少于6位' }
                  ]}
                />
                <Form.Input
                  field="confirmPassword"
                  label="确认新密码"
                  placeholder="请再次输入新密码"
                  mode="password"
                  rules={[
                    { required: true, message: '请确认新密码' },
                    {
                      validator: (_rule, value) => {
                        return value === newPassword;
                      },
                      message: '两次输入的密码不一致'
                    }
                  ]}
                />
                <Form.Slot>
                  <Space>
                    <Button htmlType="submit" type="primary">修改密码</Button>
                    <Button htmlType="reset">重置</Button>
                  </Space>
                </Form.Slot>
              </Form>
            </TabPane>
          </Tabs>
        </Card>
      </div>
    </div>
  );
};

export default UserProfile;
