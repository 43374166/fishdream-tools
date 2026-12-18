import { Button, Form, SideSheet, Toast, Typography } from "@douyinfe/semi-ui";
import type { FormApi } from "@douyinfe/semi-ui/lib/es/form";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchAddMenu, fetchEditMenu } from "@/api/System";
import IconPicker from "@/components/IconPicker";
import { MenuIcon } from "@/components/MenuIcon";
import { useDict } from "@/hooks/useDict";
import {
  collectMenuSubtreeIds,
  flattenMenuTree,
  MENU_TYPE_DIR,
  MENU_TYPE_MENU,
  type MenuNode,
  type MenuTreeNode,
} from "../menuUtils";

const { Text } = Typography;

type Props = {
  visible: boolean;
  operateType: "add" | "edit";
  /** 编辑：被编辑的节点；新增：挂到哪个节点下面 */
  target: MenuNode | null;
  /** 完整菜单树（父级下拉用） */
  menuTree: MenuTreeNode[];
  /** 完整菜单树（校验组件名是否重复用） */
  menuList: MenuNode[];
  onCancel?: () => void;
  /** 保存成功后由页面统一刷新列表 + 侧边栏 */
  onSuccess?: () => void;
};

/** 表单值（只包含后端 MenuForm 认识的字段） */
type MenuFormValues = {
  parentId: number;
  type: string;
  name: string;
  component: string;
  url: string;
  perms: string;
  status: number;
  isShow: number;
  orderNum: number;
  remark: string;
};

/**
 * 状态 / 是否显示的手工选项。
 *
 * 刻意**不从字典读**：字典的 dictValue 是字符串（'1'/'0'），直接塞进表单会提交
 * `"status": "1"`，而后端 MenuForm.Status 是 *int8，绑定会直接失败。
 */
const STATUS_OPTIONS = [
  { value: 1, label: "启用" },
  { value: 0, label: "禁用" },
];

const IS_SHOW_OPTIONS = [
  { value: 1, label: "显示" },
  { value: 0, label: "不显示" },
];

const MenuOperate: React.FC<Props> = (props) => {
  const { visible, operateType, target, menuTree, menuList, onCancel, onSuccess } = props;

  const [formApi, setFormApi] = useState<FormApi<MenuFormValues> | null>(null);
  const [loading, setLoading] = useState(false);
  const [iconValue, setIconValue] = useState("");
  const [iconPickerVisible, setIconPickerVisible] = useState(false);
  const [currentType, setCurrentType] = useState<string>(MENU_TYPE_MENU);

  const { options: dictTypeOptions } = useDict("sys_menu_type");

  const isEdit = operateType === "edit";
  const isMenuType = currentType === MENU_TYPE_MENU;

  /**
   * 表单实例的身份标识。SideSheet 关闭后会卸载子节点，正常情况下表单本来就会重建；
   * 这里再显式给 Form 一个 key，避免「motion 尚未结束 / 改了 keepDOM」时残留上一次的值。
   */
  const formKey = `${operateType}-${target?.id ?? "root"}`;

  /**
   * 弹窗打开时把图标、菜单类型重置成当前目标的值。
   * 这些状态在 SideSheet 生命周期里是常驻的，不重置就会出现「编辑 A 后新增，图标还是 A 的」。
   */
  const openToken = visible ? formKey : "";
  const lastOpenToken = useRef("");
  useEffect(() => {
    if (!visible || openToken === lastOpenToken.current) return;
    lastOpenToken.current = openToken;

    const editing = operateType === "edit" && target;
    setIconValue(editing ? target?.icon ?? "" : "");
    setCurrentType(editing ? target?.type || MENU_TYPE_MENU : MENU_TYPE_MENU);
    setIconPickerVisible(false);
  }, [visible, openToken, operateType, target]);

  // 表单初值：编辑用当前节点，新增用父级节点 + 一份干净的默认值
  const initValues = useMemo<MenuFormValues>(() => {
    if (isEdit && target) {
      return {
        parentId: Number(target.parentId ?? 0),
        type: target.type || MENU_TYPE_MENU,
        name: target.name ?? "",
        component: target.component ?? "",
        url: target.url ?? "",
        perms: target.perms ?? "",
        status: Number(target.status ?? 1),
        isShow: Number(target.isShow ?? 1),
        orderNum: Number(target.orderNum ?? 0),
        remark: target.remark ?? "",
      };
    }
    return {
      parentId: Number(target?.id ?? 0),
      type: MENU_TYPE_MENU,
      name: "",
      component: "",
      url: "",
      perms: "",
      status: 1,
      isShow: 1,
      orderNum: 0,
      remark: "",
    };
  }, [isEdit, target]);

  // 父级下拉：把自己和全部后代置灰，避免保存时被后端以「不能把菜单移动到自己的子菜单下」拒绝
  const parentOptions = useMemo(() => {
    const blocked = new Set(
      collectMenuSubtreeIds(isEdit ? target : null).map((id) => String(id))
    );

    const walk = (nodes: MenuTreeNode[]): any[] =>
      nodes.map((node) => ({
        value: node.id,
        label: node.name,
        disabled: blocked.has(String(node.id)),
        children: node.children?.length ? walk(node.children) : undefined,
      }));

    return walk(menuTree);
  }, [menuTree, isEdit, target]);

  // 菜单类型：以字典 sys_menu_type 为准，字典没加载出来时用内置兜底
  const typeOptions = useMemo(() => {
    const options = [...(dictTypeOptions ?? [])];
    const fallback = [
      { value: MENU_TYPE_DIR, label: "目录" },
      { value: MENU_TYPE_MENU, label: "菜单" },
    ];
    fallback.forEach((item) => {
      if (!options.some((option) => option.value === item.value)) options.push(item);
    });
    // 历史数据可能存着字典里没有的类型（例如 'B' 按钮），补个选项免得选择框显示成空白
    if (currentType && !options.some((option) => option.value === currentType)) {
      options.push({ value: currentType, label: `${currentType}（字典未定义）` });
    }
    return options;
  }, [dictTypeOptions, currentType]);

  /** 组件名是否已被别的菜单占用（侧边栏拿它当唯一 key，重复会导致导航串菜单） */
  const isComponentTaken = useCallback(
    (value: string) => {
      const next = value.trim();
      if (!next) return false;
      return flattenMenuTree(menuList).some(
        ({ node }) =>
          (node.component ?? "").trim() === next &&
          String(node.id) !== String(target?.id ?? "")
      );
    },
    [menuList, target]
  );

  const handleSubmit = async () => {
    if (!formApi) return;
    try {
      await formApi.validate();
    } catch {
      return; // 校验失败：Semi 已在字段下方给出提示
    }

    const model = formApi.getValues();
    setLoading(true);
    try {
      const payload: Api.System.MenuOperateParams = {
        // 树为空时（全新环境）后端把 parentId<=0 视为一级菜单
        parentId: menuTree.length ? Number(model.parentId ?? 0) : 0,
        type: model.type as Api.System.Menu["type"],
        name: (model.name ?? "").trim(),
        component: (model.component ?? "").trim(),
        // 只有「菜单」需要路由地址；目录靠子菜单跳转，按钮不参与导航
        url: model.type === MENU_TYPE_MENU ? (model.url ?? "").trim() : "",
        perms: (model.perms ?? "").trim(),
        icon: iconValue,
        orderNum: Number(model.orderNum ?? 0),
        status: Number(model.status ?? 1),
        isShow: Number(model.isShow ?? 1),
        remark: model.remark ?? "",
      };

      if (isEdit && target) {
        payload.id = target.id;
        const { error } = await fetchEditMenu(payload);
        if (error) return;
        Toast.success("菜单已保存");
      } else {
        const { error } = await fetchAddMenu(payload);
        if (error) return;
        Toast.success("菜单已添加");
      }

      onSuccess?.();
    } finally {
      setLoading(false);
    }
  };

  const title = isEdit
    ? `编辑菜单${target?.name ? `：${target.name}` : ""}`
    : target
      ? `在「${target.name}」下新增子菜单`
      : "添加菜单";

  return (
    <SideSheet
      size="medium"
      title={title}
      visible={visible}
      onCancel={onCancel}
      footer={
        <div className="flex justify-end gap-3">
          <Button onClick={onCancel}>取消</Button>
          <Button type="primary" theme="solid" loading={loading} onClick={handleSubmit}>
            确定
          </Button>
        </div>
      }
    >
      <Form<MenuFormValues>
        key={formKey}
        initValues={initValues}
        getFormApi={setFormApi}
        className="p-4"
      >
        {menuTree.length > 0 && (
          <Form.TreeSelect
            label="父级菜单"
            field="parentId"
            placeholder="请选择父级菜单（一级菜单请选择「根目录」）"
            treeData={parentOptions}
            className="w-full"
            rules={[{ required: true, message: "请选择父级菜单" }]}
          />
        )}

        <Form.Select
          label="菜单类型"
          field="type"
          placeholder="请选择菜单类型"
          optionList={typeOptions}
          onChange={(value) => setCurrentType(String(value))}
          className="w-full"
          rules={[{ required: true, message: "请选择菜单类型" }]}
        />

        <Form.Input
          label="菜单名称"
          field="name"
          placeholder="请输入菜单名称（显示在侧边栏）"
          className="w-full"
          rules={[{ required: true, message: "请输入菜单名称" }]}
        />

        <Form.Input
          label="菜单组件"
          field="component"
          placeholder="请输入组件名，如 Menu / SystemUser"
          className="w-full"
          extraText="侧边栏用它作为菜单唯一标识，务必唯一且不要留空"
          rules={[
            { required: true, message: "请输入菜单组件" },
            {
              validator: (_rule: unknown, value: unknown) =>
                !isComponentTaken(String(value ?? "")),
              message: "该组件名已被其他菜单占用，侧边栏会串菜单",
            },
          ]}
        />

        {isMenuType && (
          <Form.Input
            label="菜单路径"
            field="url"
            placeholder="请输入路由地址，如 /system/user"
            className="w-full"
            rules={[{ required: true, message: "请输入菜单路径" }]}
          />
        )}

        <Form.Input
          label="权限标识"
          field="perms"
          placeholder="请输入权限标识（如 system:user:list，多个用英文逗号分隔）"
          className="w-full"
        />

        {/* 菜单图标：系统图标 / 资源库图片 */}
        <div className="mb-4">
          <div className="flex items-center justify-between">
            <Text>菜单图标</Text>
            <div className="flex items-center gap-2">
              <Button size="small" onClick={() => setIconPickerVisible(true)}>
                选择图标
              </Button>
              {iconValue && (
                <Button
                  size="small"
                  theme="borderless"
                  type="danger"
                  onClick={() => setIconValue("")}
                >
                  清除
                </Button>
              )}
            </div>
          </div>
          <div className="mt-2 flex h-9 items-center gap-2 rounded-1 border border-solid border-[var(--semi-color-border)] bg-[var(--semi-color-fill-0)] px-3">
            {iconValue ? (
              <>
                <MenuIcon icon={iconValue} />
                <Text size="small" type="tertiary" className="truncate">
                  {iconValue}
                </Text>
              </>
            ) : (
              <Text size="small" type="quaternary">
                未选择图标
              </Text>
            )}
          </div>
        </div>

        <Form.Select
          label="状态"
          field="status"
          placeholder="请选择状态"
          optionList={STATUS_OPTIONS}
          className="w-full"
          extraText="停用后该菜单及其子菜单都不会出现在侧边栏"
          rules={[{ required: true, message: "请选择状态" }]}
        />

        <Form.Select
          label="是否显示"
          field="isShow"
          placeholder="请选择是否显示"
          optionList={IS_SHOW_OPTIONS}
          className="w-full"
          extraText="不显示：该菜单自身不出现在侧边栏，子菜单会上提一级继续显示"
          rules={[{ required: true, message: "请选择是否显示" }]}
        />

        <Form.InputNumber
          label="排序号"
          field="orderNum"
          placeholder="数字越小越靠前"
          className="w-full"
          min={0}
        />

        <Form.TextArea
          label="备注"
          field="remark"
          placeholder="请输入备注信息"
          className="w-full"
          rows={3}
        />
      </Form>

      <IconPicker
        visible={iconPickerVisible}
        onCancel={() => setIconPickerVisible(false)}
        onSelect={(value: string) => {
          setIconValue(value);
          setIconPickerVisible(false);
        }}
      />
    </SideSheet>
  );
};

export default MenuOperate;
