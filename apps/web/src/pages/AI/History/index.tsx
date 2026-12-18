import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Button,
  Empty,
  Input,
  Popconfirm,
  SideSheet,
  Space,
  Table,
  Tag,
  Toast,
  Typography,
} from '@douyinfe/semi-ui';
import {
  IconDelete,
  IconDownload,
  IconRefresh,
  IconSearch,
} from '@douyinfe/semi-icons';
import type { ColumnProps } from '@douyinfe/semi-ui/lib/es/table';
import dayjs from 'dayjs';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { deleteAITask, fetchAITaskDetail, fetchAITasks } from '@/api/AI';
import MarkdownView from '@/components/AI/MarkdownView';
import RiskBadge from '@/components/AI/RiskBadge';
import { RootState } from '@/store/store';

const { Text } = Typography;
const PAGE_SIZE = 12;

const ContractAuditHistory: React.FC<{ embedded?: boolean }> = ({
  embedded = false,
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { status: membership } = useSelector(
    (state: RootState) => state.membership
  );
  const [rows, setRows] = useState<Api.AI.TaskItem[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [status, setStatus] = useState('');
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<Api.AI.TaskDetail | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);
  const detailRef = useRef<Api.AI.TaskDetail | null>(null);

  useEffect(() => {
    detailRef.current = detail;
  }, [detail]);

  const updateTaskQuery = useCallback(
    (taskId?: number) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (taskId) next.set('task', String(taskId));
          else next.delete('task');
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetchAITasks({
        pageNum,
        pageSize: PAGE_SIZE,
        taskType: 'contract_review',
        status: status || undefined,
        keyword: keyword.trim() || undefined,
      });
      if (response.error) {
        Toast.error(requestMessage(response.error));
        return;
      }
      setRows((response.data?.rows ?? []) as Api.AI.TaskItem[]);
      setTotal(response.data?.total ?? 0);
    } finally {
      setLoading(false);
    }
  }, [keyword, pageNum, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const openDetail = useCallback(
    async (rawId: number | string) => {
      const id = Number(rawId);
      if (!Number.isInteger(id) || id <= 0) {
        Toast.error('这条审计记录缺少有效 ID，当前页面内容不会被清除');
        const currentId = detailRef.current?.task.id;
        updateTaskQuery(currentId);
        return;
      }

      const response = await fetchAITaskDetail(id);
      if (response.error || !response.data) {
        Toast.error(requestMessage(response.error));
        const currentId = detailRef.current?.task.id;
        updateTaskQuery(currentId);
        return;
      }

      setDetail(response.data);
      setDetailVisible(true);
      updateTaskQuery(id);
    },
    [updateTaskQuery]
  );

  useEffect(() => {
    const taskId = searchParams.get('task');
    if (taskId) void openDetail(taskId);
    // Only restore the query-selected record when entering the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const remove = async (id: number) => {
    const response = await deleteAITask(id);
    if (response.error) {
      Toast.error(requestMessage(response.error));
      return;
    }
    Toast.success('审计记录已删除');
    if (detailRef.current?.task.id === id) {
      setDetailVisible(false);
      setDetail(null);
      updateTaskQuery();
    }
    if (rows.length === 1 && pageNum > 1) {
      setPageNum((value) => value - 1);
    } else {
      void load();
    }
  };

  const downloadDetail = () => {
    if (!detail) return;
    const blob = new Blob([
      normalizeAuditText(detail.task.reportMarkdown || detail.sourceText),
    ], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `contract-audit-${detail.task.id}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const columns = useMemo<ColumnProps<Api.AI.TaskItem>[]>(
    () => [
      {
        title: '合同',
        dataIndex: 'title',
        render: (_value, record) => (
          <div>
            <Text strong link onClick={() => void openDetail(record.id)}>
              {auditTitle(record.title)}
            </Text>
            <Text
              type="tertiary"
              size="small"
              style={{ display: 'block', marginTop: 4 }}
            >
              {record.fileName || '手动输入内容'}
            </Text>
          </div>
        ),
      },
      {
        title: '风险',
        dataIndex: 'overallRisk',
        width: 100,
        render: (value: string) =>
          value ? <RiskBadge level={value} compact /> : '-',
      },
      {
        title: '状态',
        dataIndex: 'status',
        width: 100,
        render: (value) => (
          <Tag
            color={
              value === 'success'
                ? 'green'
                : value === 'failed'
                  ? 'red'
                  : 'blue'
            }
            size="small"
          >
            {value === 'success'
              ? '已完成'
              : value === 'failed'
                ? '失败'
                : '处理中'}
          </Tag>
        ),
      },
      {
        title: 'Token',
        dataIndex: 'completionTokens',
        width: 110,
        render: (_value, record) =>
          (record.promptTokens + record.completionTokens).toLocaleString(),
      },
      {
        title: '审计时间',
        dataIndex: 'createdAt',
        width: 150,
        render: (value) => dayjs(value).format('YYYY-MM-DD HH:mm'),
      },
      {
        title: '操作',
        width: 120,
        render: (_value, record) => (
          <Space>
            <Button
              size="small"
              theme="borderless"
              onClick={() => void openDetail(record.id)}
            >
              查看
            </Button>
            <Popconfirm
              title="确认删除这条审计记录？"
              onConfirm={() => remove(record.id)}
            >
              <Button
                size="small"
                theme="borderless"
                type="danger"
                icon={<IconDelete />}
              />
            </Popconfirm>
          </Space>
        ),
      },
    ],
    [openDetail]
  );

  return (
    <div className={embedded ? 'ai-records-view' : 'ai-page'}>
      {!embedded ? (
        <header className="ai-page-head">
          <div>
            <h1>合同审计记录</h1>
            <Text className="ai-page-subtitle">
              查看每次合同审计的报告、风险等级、模型与 Token 用量。
            </Text>
          </div>
          <Button icon={<IconRefresh />} onClick={load}>
            刷新
          </Button>
        </header>
      ) : null}

      <section className="ai-section">
        <div className="ai-section__head">
          <div className="ai-history-filters">
            {membership ? (
              <div
                className={`ai-history-entitlement ${
                  membership.active ? 'is-member' : 'is-free'
                }`}
              >
                <Tag
                  color={
                    membership.superadmin
                      ? 'blue'
                      : membership.active
                        ? 'green'
                        : 'grey'
                  }
                  size="small"
                >
                  {membership.superadmin
                    ? '管理员'
                    : membership.active
                      ? membership.planName || '会员'
                      : '免费版'}
                </Tag>
                <Text type="tertiary" size="small">
                  {membership.active
                    ? '审计记录长期保留，完整报告已解锁'
                    : membership.historyRetentionDays > 0
                      ? `仅显示最近 ${membership.historyRetentionDays} 天记录，开通会员可长期保留`
                      : '免费版不保留审计记录，开通会员后可查看'}
                </Text>
                {!membership.active ? (
                  <Button
                    size="small"
                    theme="borderless"
                    type="primary"
                    onClick={() => navigate('/profile?tab=membership')}
                  >
                    查看会员权益
                  </Button>
                ) : null}
              </div>
            ) : null}
            <Input
              prefix={<IconSearch />}
              value={keyword}
              onChange={setKeyword}
              onEnterPress={() => setPageNum(1)}
              placeholder="搜索合同名称或文件名"
              showClear
              style={{ width: 260 }}
            />
          </div>
          <Space>
            {embedded ? (
              <Button
                size="small"
                theme="borderless"
                icon={<IconRefresh />}
                onClick={load}
              >
                刷新
              </Button>
            ) : null}
            <Button
              size="small"
              theme={status === '' ? 'light' : 'borderless'}
              onClick={() => {
                setStatus('');
                setPageNum(1);
              }}
            >
              全部状态
            </Button>
            <Button
              size="small"
              theme={status === 'success' ? 'light' : 'borderless'}
              onClick={() => {
                setStatus('success');
                setPageNum(1);
              }}
            >
              已完成
            </Button>
            <Button
              size="small"
              theme={status === 'failed' ? 'light' : 'borderless'}
              onClick={() => {
                setStatus('failed');
                setPageNum(1);
              }}
            >
              失败
            </Button>
          </Space>
        </div>
        <div className="ai-section__body">
          <Table
            rowKey="id"
            columns={columns}
            dataSource={rows}
            loading={loading}
            pagination={{
              currentPage: pageNum,
              pageSize: PAGE_SIZE,
              total,
              onPageChange: setPageNum,
              showSizeChanger: false,
            }}
          />
        </div>
      </section>

      <SideSheet
        visible={detailVisible}
        title={auditTitle(detail?.task.title) || '审计详情'}
        width={840}
        onCancel={() => {
          setDetailVisible(false);
          updateTaskQuery();
        }}
        footer={
          detail && !detail.reportLocked ? (
            <Button type="primary" icon={<IconDownload />} onClick={downloadDetail}>
              下载报告
            </Button>
          ) : null
        }
      >
        {detail?.reportLocked ? (
          <Empty
            title="完整报告为会员专享"
            description="当前记录的风险摘要仍可查看，开通会员后可查看完整报告。"
          >
            <Button
              type="primary"
              onClick={() => navigate('/profile?tab=membership')}
            >
              查看会员权益
            </Button>
          </Empty>
        ) : detail ? (
          <div className="ai-field-stack">
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <Tag>AI 辅助分析</Tag>
              <Tag>输入：{detail.task.promptTokens.toLocaleString()} token</Tag>
              <Tag>输出：{detail.task.completionTokens.toLocaleString()} token</Tag>
              <Tag>{dayjs(detail.task.createdAt).format('YYYY-MM-DD HH:mm')}</Tag>
            </div>
            {detail.task.errorMessage ? (
              <div className="ai-issue-block ai-issue-block--original">
                <span className="ai-issue-block__label">错误信息</span>
                <p>{detail.task.errorMessage}</p>
              </div>
            ) : null}
            <MarkdownView
              content={normalizeAuditText(
                detail.task.reportMarkdown || detail.sourceText
              )}
            />
          </div>
        ) : null}
      </SideSheet>
    </div>
  );
};

function requestMessage(error: unknown) {
  if (!error) return '请求失败';
  const candidate = error as {
    message?: string;
    response?: { data?: { msg?: string } };
  };
  return candidate.response?.data?.msg || candidate.message || '请求失败';
}

function auditTitle(title?: string) {
  return normalizeAuditText(title || '');
}

function normalizeAuditText(text: string) {
  return text.replace(/合同审查/g, '合同审计');
}

export default ContractAuditHistory;
