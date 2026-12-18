import {
  IconAlertCircle,
  IconDelete,
  IconEdit,
  IconPlus,
  IconPlusCircle,
  IconRefresh,
  IconSearch,
  IconTreeTriangleDown,
} from "@douyinfe/semi-icons";
import {
  Button,
  Card,
  Descriptions,
  Empty,
  Input,
  Popconfirm,
  Spin,
  Tag,
  Toast,
  Tooltip,
  Tree,
  Typography,
} from "@douyinfe/semi-ui";
import type { TreeNodeData } from "@douyinfe/semi-ui/lib/es/tree";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useTable } from "@/hooks/tables/useTable";
import { fetchDeleteMenu, fetchGetMenuList } from "@/api/System";
import { useDict } from "@/hooks/useDict";
import DictTag from "@/components/Common/DictTag";
import MenuIcon from "@/components/MenuIcon";
import { refreshUserMenu } from "@/Layout/useUserMenu";
import MenuOperate from "./modules/MenuOperate";
import {
  buildMenuTreeNodes,
  collectMenuTreeKeys,
  countMenuDescendants,
  filterMenuTreeNodes,
  findMenuById,
  findMenuIssues,
  MENU_TYPE_DIR,
  type MenuIssue,
  type MenuNode,
  type MenuTreeNode,
} from "./menuUtils";

const { Text } = Typography;

/** 弹窗状态：新增时要带上「父级是谁」，编辑时要带上「改的是谁」 */
type SheetState = {
  visible: boolean;
  operateType: "add" | "edit";
  target: MenuNode | null;
};

const INITIAL_SHEET: SheetState = {
  visible: false,
  operateType: "add",
  target: null,
};

const MenuPage: React.FC = () => {
  // DictTag 走 immediate=false 从 redux 读字典，这里先按需把三本字典拉起来
  useDict("sys_menu_type");
  useDict("sys_menu_status");
  useDict("common_Y_N");

  // immediate=false：useHookTable 在 searchParams 首次就绪时已经会请求一次，
  // 再开 immediate 会在挂载时对同一份菜单树重复发一次请求。
  const { data, loading, getData } = useTable({
    apiFn: fetchGetMenuList,
    apiParams: {},
    columns: () => [],
    immediate: false,
  });

  /** 用 id 记录选中项而不是存节点对象：编辑/刷新后详情能自动跟着新数据走，不会显示旧值 */
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [keyword, setKeyword] = useState("");
  const [expandedKeys, setExpandedKeys] = useState<string[]>([]);
  const [sheet, setSheet] = useState<SheetState>(INITIAL_SHEET);

  const menus = useMemo(() => (data ?? []) as MenuNode[], [data]);
  const treeData = useMemo(() => buildMenuTreeNodes(menus), [menus]);
  const filteredTree = useMemo(
    () => filterMenuTreeNodes(treeData, keyword),
    [treeData, keyword]
  );
  const selectedNode = useMemo(
    () => findMenuById(menus, selectedId),
    [menus, selectedId]
  );
  const issues = useMemo(() => findMenuIssues(menus), [menus]);
  const descendantCount = useMemo(
    () => countMenuDescendants(selectedNode),
    [selectedNode]
  );
  /** 新增菜单的默认父级：接口返回的第一个根节点（历史数据里就是 id=1 的「根目录」） */
  const defaultParent = menus[0] ?? null;

  // 搜索时展开命中路径，清空搜索后恢复全量展开
  useEffect(() => {
    setExpandedKeys(collectMenuTreeKeys(keyword.trim() ? filteredTree : treeData));
  }, [keyword, filteredTree, treeData]);

  /** 重新拉菜单树，并让侧边栏的菜单缓存失效（否则改了菜单导航还是旧的） */
  const reload = useCallback(async () => {
    await getData();
    try {
      await refreshUserMenu();
    } catch {
      // 侧边栏刷新失败不影响本页结果：useUserMenu 内部会每 3 秒自动重试
    }
  }, [getData]);

  const closeSheet = useCallback(() => {
    setSheet((prev) => ({ ...prev, visible: false }));
  }, []);

  const handleSheetSuccess = useCallback(async () => {
    closeSheet();
    await reload();
  }, [closeSheet, reload]);

  const handleAddRoot = useCallback(() => {
    setSheet({ visible: true, operateType: "add", target: defaultParent });
  }, [defaultParent]);

  const handleAddChild = useCallback(() => {
    if (!selectedNode) return;
    setSheet({ visible: true, operateType: "add", target: selectedNode });
  }, [selectedNode]);

  const handleEdit = useCallback(() => {
    if (!selectedNode) return;
    setSheet({ visible: true, operateType: "edit", target: selectedNode });
  }, [selectedNode]);

  const handleDelete = useCallback(async () => {
    if (!selectedNode) return;
    const { name } = selectedNode;
    const { data: result, error } = await fetchDeleteMenu(selectedNode.id);
    if (error) return;

    const deletedCount = result?.deleted_ids?.length ?? 1;
    Toast.success(
      deletedCount > 1
        ? `已删除「${name}」及其 ${deletedCount - 1} 个子菜单`
        : `已删除「${name}」`
    );
    setSelectedId(null);
    await reload();
  }, [selectedNode, reload]);

  const handleSelect = useCallback(
    (_selectedKey: string, selected: boolean, node: TreeNodeData) => {
      // 再点一次同一节点 = 取消选中，详情区跟着清空，避免树与详情状态不一致
      setSelectedId(selected && node?.key ? String(node.key) : null);
    },
    []
  );

  /** 点数据体检结果 → 选中并定位到出问题的菜单 */
  const handleLocateIssue = useCallback((issue: MenuIssue) => {
    setKeyword("");
    setSelectedId(String(issue.id));
  }, []);

  const detailRows = useMemo(() => {
    if (!selectedNode) return [];
    return [
      { key: "菜单名称", value: selectedNode.name },
      {
        key: "菜单ID",
        value: (
          <Text copyable={{ content: String(selectedNode.id) }} size="small">
            {String(selectedNode.id)}
          </Text>
        ),
      },
      {
        key: "菜单类型",
        value: <DictTag value={selectedNode.type} dictCode="sys_menu_type" />,
      },
      {
        key: "菜单状态",
        value: <DictTag value={selectedNode.status} dictCode="sys_menu_status" />,
      },
      {
        key: "是否显示",
        value: <DictTag value={selectedNode.isShow} dictCode="common_Y_N" />,
      },
      {
        key: "菜单组件",
        value: selectedNode.component ? (
          <Text code>{selectedNode.component}</Text>
        ) : (
          <Text type="danger">未设置</Text>
        ),
      },
      {
        key: "路由地址",
        value: selectedNode.url ? <Text code>{selectedNode.url}</Text> : "-",
      },
      {
        key: "权限标识",
        value: selectedNode.perms ? <Text code>{selectedNode.perms}</Text> : "-",
      },
      {
        key: "排序号",
        value: selectedNode.orderNum ?? 0,
      },
      {
        key: "菜单图标",
        value: selectedNode.icon ? (
          <span className="flex items-center gap-2">
            <MenuIcon icon={selectedNode.icon} />
            <Text type="tertiary" size="small">
              {selectedNode.icon}
            </Text>
          </span>
        ) : (
          "-"
        ),
      },
      { key: "创建时间", value: selectedNode.createTime || "-" },
      { key: "更新时间", value: selectedNode.updateTime || "-" },
      { key: "备注", value: selectedNode.remark || "-" },
    ];
  }, [selectedNode]);

  /**
   * 节点标签：把「停用 / 不显示 / 目录」这类关键状态直接画在树上。
   * 这几个状态决定了菜单在侧边栏是否可见，只看名字看不出来。
   */
  const renderTreeLabel = useCallback(
    (label?: React.ReactNode, node?: TreeNodeData) => {
      const menu = node as MenuTreeNode | undefined;
      if (!menu) return label;
      const disabled = Number(menu.status ?? 1) === 0;
      const hidden = Number(menu.isShow ?? 1) === 0;

      return (
        <span className="flex items-center gap-2 overflow-hidden">
          <span
            className={
              disabled
                ? "truncate text-[var(--semi-color-text-3)] line-through"
                : "truncate"
            }
          >
            {label}
          </span>
          {disabled && (
            <Tag size="small" type="light" color="red">
              停用
            </Tag>
          )}
          {!disabled && hidden && (
            <Tag size="small" type="light" color="grey">
              不显示
            </Tag>
          )}
          {menu.type === MENU_TYPE_DIR && (
            <Tag size="small" type="light" color="blue">
              目录
            </Tag>
          )}
        </span>
      );
    },
    []
  );

  return (
    <div className="flex gap-4">
      <Card
        className="flex-[2]"
        title="菜单目录"
        bodyStyle={{ padding: 10 }}
        headerExtraContent={
          <div className="flex items-center gap-2">
            <Input
              size="small"
              prefix={<IconSearch />}
              placeholder="搜索名称 / 路径 / 组件"
              showClear
              value={keyword}
              onChange={setKeyword}
              style={{ width: 200 }}
            />
            <Tooltip content="新增一级菜单">
              <Button
                theme="borderless"
                icon={<IconPlus />}
                onClick={handleAddRoot}
              />
            </Tooltip>
            <Tooltip content="全部展开 / 收起">
              <Button
                theme="borderless"
                icon={<IconTreeTriangleDown />}
                onClick={() =>
                  setExpandedKeys((prev) =>
                    prev.length > 0 ? [] : collectMenuTreeKeys(treeData)
                  )
                }
              />
            </Tooltip>
            <Tooltip content="刷新">
              <Button
                theme="borderless"
                icon={<IconRefresh />}
                onClick={reload}
              />
            </Tooltip>
          </div>
        }
      >
        {issues.length > 0 && (
          <div className="mb-2 rounded-2 border border-solid border-[var(--semi-color-warning)] bg-[var(--semi-color-warning-light-default)] px-3 py-2">
            <div className="flex items-center gap-2 text-[13px] text-[var(--semi-color-warning)]">
              <IconAlertCircle />
              <span>
                检测到 {issues.length} 处可能影响侧边栏导航的数据问题（点击可定位）
              </span>
            </div>
            <div className="mt-1 flex flex-col gap-1">
              {issues.slice(0, 5).map((issue) => (
                <span
                  key={`${issue.type}-${issue.id}`}
                  className="cursor-pointer text-[12px] text-[var(--semi-color-text-1)] hover:text-[var(--semi-color-primary)]"
                  onClick={() => handleLocateIssue(issue)}
                >
                  · {issue.name}：{issue.message}
                </span>
              ))}
              {issues.length > 5 && (
                <span className="text-[12px] text-[var(--semi-color-text-3)]">
                  还有 {issues.length - 5} 处，修复后会同步减少
                </span>
              )}
            </div>
          </div>
        )}

        <Spin spinning={loading}>
          <Tree
            showLine
            blockNode
            treeData={filteredTree}
            value={selectedId ?? undefined}
            expandedKeys={expandedKeys}
            emptyContent={<Empty description="暂无菜单" />}
            onExpand={(keys) => setExpandedKeys(keys)}
            onSelect={handleSelect}
            renderLabel={renderTreeLabel}
          />
        </Spin>
      </Card>

      <Card
        className="flex-[3]"
        title="菜单详情"
        bodyStyle={{ padding: 10, height: "100%" }}
        headerExtraContent={
          <div className="flex items-center gap-2">
            <Button
              size="small"
              icon={<IconPlusCircle />}
              disabled={!selectedNode}
              onClick={handleAddChild}
            >
              新增子菜单
            </Button>
            <Button
              size="small"
              type="primary"
              icon={<IconEdit />}
              disabled={!selectedNode}
              onClick={handleEdit}
            >
              修改
            </Button>
            <Popconfirm
              title={
                selectedNode
                  ? `确定删除「${selectedNode.name}」？`
                  : "请先选择菜单"
              }
              content={
                descendantCount > 0
                  ? `该菜单下还有 ${descendantCount} 个子菜单，会被一并删除且不可恢复`
                  : "删除后不可恢复"
              }
              position="bottomRight"
              onConfirm={handleDelete}
            >
              <Button
                size="small"
                type="danger"
                icon={<IconDelete />}
                disabled={!selectedNode}
              >
                删除
              </Button>
            </Popconfirm>
          </div>
        }
      >
        {selectedNode ? (
          <Descriptions
            layout="horizontal"
            size="small"
            column={2}
            data={detailRows}
          />
        ) : (
          <Empty description="从左侧选择一个菜单查看详情" />
        )}
      </Card>

      <MenuOperate
        operateType={sheet.operateType}
        visible={sheet.visible}
        target={sheet.target}
        menuTree={treeData}
        menuList={menus}
        onCancel={closeSheet}
        onSuccess={handleSheetSuccess}
      />
    </div>
  );
};

export default MenuPage;
