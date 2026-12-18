import React from "react";
import {
  SideSheet,
  Form,
  Button,
  Space,
  Toast,
  Tree,
  Empty,
  Spin,
  Tag,
  Typography,
} from "@douyinfe/semi-ui";
import type { FormApi } from "@douyinfe/semi-ui/lib/es/form";
import type { TreeNodeData, Value } from "@douyinfe/semi-ui/lib/es/tree";
import { fetchAddRole, fetchUpdateRole, fetchGetRoleMenus } from "@/api/System/system";
import { fetchGetMenuList } from "@/api/System/menu";
import {
  ROLE_MENU_TYPE_BUTTON,
  ROLE_MENU_TYPE_DIR,
  buildRoleMenuTreeData,
  collectRoleMenuTreeKeys,
  toMenuList,
  toRoleMenuTreeValue,
  type RoleMenuTreeOption,
} from "./roleMenuUtils";

interface RoleOperateProps {
  visible: boolean;
  rowData?: Partial<Api.System.Role> | null;
  operateType: "add" | "edit";
  onCancel?: () => void;
  onConfirm?: () => void;
}

const createDefaultInitValues = (): Api.System.RoleOperateParams => {
  return {
    id: undefined,
    roleId: undefined,
    roleName: "",
    roleKey: "",
    roleSort: 0,
    dataScope: "1",
    status: "0",
    remark: "",
    menuIds: [],
  };
};

const RoleOperate: React.FC<RoleOperateProps> = (props) => {
  const [formApi, setFormApi] = React.useState<FormApi<Api.System.RoleOperateParams> | null>(null);
  const [loading, setLoading] = React.useState<boolean>(false);
  const [menuLoading, setMenuLoading] = React.useState<boolean>(false);
  const [menuTreeData, setMenuTreeData] = React.useState<RoleMenuTreeOption[]>([]);
  const [selectedKeys, setSelectedKeys] = React.useState<string[]>([]);
  const [expandedKeys, setExpandedKeys] = React.useState<string[]>([]);
  /** 菜单权限加载失败：此时提交会把该角色的菜单权限清空，必须挡住 */
  const [menuError, setMenuError] = React.useState<boolean>(false);

  const initValues = React.useMemo(() => createDefaultInitValues(), []);

  /**
   * Tree 勾选变化：value 就是「已选菜单 id」（leafOnly 下是叶子 id，后端 menuClosure
   * 会自动补齐祖先，所以提交叶子是安全的）。回写到表单的 menuIds，随表单一起提交。
   */
  const handleTreeChange = (value?: Value) => {
    const keys = (Array.isArray(value) ? value : [value])
      .filter(
        (key): key is string | number =>
          typeof key === "string" || typeof key === "number"
      )
      .map((key) => String(key));
    setSelectedKeys(keys);
    formApi?.setValue("menuIds", keys.map((key) => Number(key)));
  };

  // 树数据变化后默认全部展开，方便一眼看完所有可分配的菜单
  React.useEffect(() => {
    setExpandedKeys(collectRoleMenuTreeKeys(menuTreeData));
  }, [menuTreeData]);

  /**
   * 打开面板时初始化表单 + 菜单权限树。
   *
   * 必须同时覆盖「新增」：新增角色时还没有 roleId，旧实现只在编辑分支里请求角色
   * 菜单接口，新增时树里一条数据都没有，所以看不到、也选不了菜单权限。
   * 现在新增直接用全量菜单树（/system/get-menu-list），编辑再用角色权限接口回显勾选。
   *
   * cancelled 标记用于兜住「快速开关面板 / 连续编辑两个角色」造成的乱序响应。
   */
  React.useEffect(() => {
    if (!props.visible) return;
    let cancelled = false;

    const resetForm = () => {
      const defaults = createDefaultInitValues();
      Object.assign(initValues, defaults);
      setSelectedKeys([]);
      setMenuTreeData([]);
      setMenuError(false);
      formApi?.setValues(defaults);
    };

    const load = async () => {
      resetForm();
      setMenuLoading(true);
      try {
        if (props.operateType === "edit" && props.rowData) {
          const roleId = props.rowData.roleId ?? props.rowData.id;
          const roleValues = { ...createDefaultInitValues(), ...props.rowData };
          Object.assign(initValues, roleValues);
          formApi?.setValues(roleValues);

          if (roleId === undefined || roleId === null || roleId === "") {
            // 兜底：没有角色 ID 也退化成「全量菜单树 + 空勾选」，至少不显示空树
            const { data, error } = await fetchGetMenuList();
            if (cancelled) return;
            if (error) {
              setMenuError(true);
              Toast.error("获取菜单列表失败");
              return;
            }
            setMenuTreeData(buildRoleMenuTreeData(toMenuList(data)));
            return;
          }

          const { data, error } = await fetchGetRoleMenus(roleId);
          if (cancelled) return;
          if (error) {
            setMenuError(true);
            Toast.error("获取角色菜单权限失败");
            return;
          }
          const treeData = buildRoleMenuTreeData(toMenuList(data?.menus));
          setMenuTreeData(treeData);
          // 关键：角色权限接口返回的是「选中项 + 全部下级」的闭包，直接塞给 Tree
          // 会把半选的父节点画成全选，必须换算成 Tree 的 value。
          const value = toRoleMenuTreeValue(treeData, data?.checkedKeys);
          setSelectedKeys(value);
          formApi?.setValue("menuIds", value.map((key) => Number(key)));
          return;
        }

        // 新增角色：菜单权限与具体角色无关，直接取全量菜单树
        const { data, error } = await fetchGetMenuList();
        if (cancelled) return;
        if (error) {
          setMenuError(true);
          Toast.error("获取菜单列表失败");
          return;
        }
        setMenuTreeData(buildRoleMenuTreeData(toMenuList(data)));
      } catch (error) {
        if (!cancelled) {
          setMenuError(true);
          console.error("加载菜单权限失败:", error);
          Toast.error("加载菜单权限失败");
        }
      } finally {
        if (!cancelled) setMenuLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [props.visible, props.operateType, props.rowData, formApi, initValues]);

  const handleSubmit = async () => {
    if (menuError) {
      Toast.error("菜单权限加载失败，无法保存，请关闭后重试");
      return;
    }

    try {
      await formApi?.validate();
    } catch (error) {
      console.error("表单验证失败:", error);
      return;
    }

    setLoading(true);
    const values = formApi?.getValues() ?? {};
    // 只提交表单字段：rowData 里带着表格附加字段（index / createTime 等），不往外发
    const payload: Api.System.RoleOperateParams = {
      id: values.id,
      roleId: values.roleId ?? props.rowData?.roleId,
      roleName: values.roleName,
      roleKey: values.roleKey,
      roleSort: values.roleSort,
      dataScope: values.dataScope,
      status: values.status,
      remark: values.remark,
      // 菜单权限：Tree 勾选的菜单 id；未加载出来时提交空数组（等于不分配权限）
      menuIds: values.menuIds ?? [],
    };

    const { error } =
      props.operateType === "add"
        ? await fetchAddRole(payload)
        : await fetchUpdateRole(payload);

    setLoading(false);
    if (error) return;

    Toast.success(props.operateType === "add" ? "角色添加成功" : "角色编辑成功");
    props.onCancel?.();
    props.onConfirm?.();
  };

  const getFormApi = (api: FormApi<Api.System.RoleOperateParams>) => {
    setFormApi(api);
  };

  const handleCancel = () => {
    setLoading(false);
    props.onCancel?.();
  };

  /** 菜单标签：把「目录 / 按钮 / 停用」画在树上，避免同名节点分不清 */
  const renderMenuLabel = (label?: React.ReactNode, node?: TreeNodeData) => {
    const menu = (node as RoleMenuTreeOption | undefined)?.menu;
    if (!menu) return label;
    const disabled = Number(menu.status ?? 1) === 0;

    return (
      <span className="flex items-center gap-2 overflow-hidden">
        <span className={disabled ? "truncate line-through opacity-60" : "truncate"}>
          {label}
        </span>
        {menu.type === ROLE_MENU_TYPE_DIR && (
          <Tag size="small" type="light" color="blue">
            目录
          </Tag>
        )}
        {menu.type === ROLE_MENU_TYPE_BUTTON && (
          <Tag size="small" type="light" color="violet">
            按钮
          </Tag>
        )}
        {disabled && (
          <Tag size="small" type="light" color="red">
            停用
          </Tag>
        )}
      </span>
    );
  };

  return (
    <div>
      <SideSheet
        size="large"
        title={props.operateType === "add" ? "新增角色" : "编辑角色"}
        onCancel={handleCancel}
        visible={props.visible}
        closable
        keepDOM
        footer={
          <Space>
            <Button onClick={handleCancel}>取消</Button>
            <Button
              type="primary"
              loading={loading}
              disabled={menuError}
              onClick={handleSubmit}
            >
              确定
            </Button>
          </Space>
        }
      >
        <Form<Api.System.RoleOperateParams>
          initValues={initValues}
          getFormApi={getFormApi}
          labelPosition="left"
          labelAlign="right"
          labelWidth={100}
        >
          <Form.Input
            label="角色名称"
            field="roleName"
            placeholder="请输入角色名称"
            rules={[{ required: true, message: "请输入角色名称" }]}
          />

          <Form.Input
            label="角色标识"
            field="roleKey"
            placeholder="请输入角色标识"
            rules={[{ required: true, message: "请输入角色标识" }]}
          />

          <Form.InputNumber
            label="排序"
            field="roleSort"
            placeholder="请输入排序"
            min={0}
            rules={[{ required: true, message: "请输入排序" }]}
          />

          <Form.Select
            label="数据范围"
            field="dataScope"
            placeholder="请选择数据范围"
            optionList={[
              { value: "1", label: "全部数据" },
              { value: "2", label: "自定义数据" },
              { value: "3", label: "本部门数据" },
              { value: "4", label: "本部门及以下数据" },
              { value: "5", label: "仅本人数据" }
            ]}
            rules={[{ required: true, message: "请选择数据范围" }]}
          />

          <Form.Select
            label="状态"
            field="status"
            placeholder="请选择状态"
            optionList={[
              { value: "0", label: "正常" },
              { value: "1", label: "停用" }
            ]}
            rules={[{ required: true, message: "请选择状态" }]}
          />

          <Form.TextArea
            label="备注"
            field="remark"
            placeholder="请输入备注"
            rows={3}
          />

          <Form.Slot label="菜单权限">
            <div
              style={{
                border: "1px solid var(--semi-color-border)",
                borderRadius: "6px",
                padding: "12px",
                minHeight: "120px",
                maxHeight: "400px",
                overflow: "auto",
              }}
            >
              <Spin spinning={menuLoading} style={{ width: "100%" }}>
                <Tree
                  treeData={menuTreeData}
                  multiple
                  showClear
                  filterTreeNode
                  searchPlaceholder="搜索菜单名称"
                  blockNode
                  leafOnly
                  value={selectedKeys}
                  expandedKeys={expandedKeys}
                  onExpand={(keys) => setExpandedKeys(keys)}
                  emptyContent={
                    <Empty
                      description={
                        menuError ? "菜单权限加载失败，请关闭后重试" : "暂无可分配的菜单"
                      }
                    />
                  }
                  renderLabel={renderMenuLabel}
                  onChange={handleTreeChange}
                  style={{ width: "100%" }}
                />
              </Spin>
            </div>
            <Typography.Text type={menuError ? "danger" : "tertiary"} size="small">
              {menuError
                ? "菜单权限未加载成功，此时保存会清空该角色的权限，已暂时禁用「确定」。"
                : "勾选父级会同时选中其下全部菜单；留空表示该角色不分配任何菜单。"}
            </Typography.Text>
          </Form.Slot>
        </Form>
      </SideSheet>
    </div>
  );
};

export default RoleOperate;
