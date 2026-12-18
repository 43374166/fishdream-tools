import React, { useRef } from "react";
import { Button, Card, Form } from "@douyinfe/semi-ui";
import type { FormApi } from "@douyinfe/semi-ui/lib/es/form";

interface AdSearchProps {
  /** 当前搜索条件（来自 useTable，重置时也需要它回填） */
  model: Api.Ad.AdSearchParams;
  /** 广告位选项（后端白名单） */
  positions: Api.Ad.AdPositionOption[];
  onReset: () => void;
  onSearch: (value: Api.Ad.AdSearchParams) => void;
}

/** 状态筛选：全部（不带 status 条件）/ 启用 / 停用 */
const STATUS_OPTIONS = [
  { value: "all", label: "全部" },
  { value: "1", label: "启用" },
  { value: "0", label: "停用" },
];

const AdSearch: React.FC<AdSearchProps> = ({ model, positions, onReset, onSearch }) => {
  const formRef = useRef<FormApi>();

  /** 重置表单：清空输入并交由 useTable 恢复默认查询条件 */
  const handleReset = () => {
    formRef.current?.reset();
    onReset();
  };

  /** 执行搜索：校验通过后把表单值交给上层 */
  const handleSearch = async () => {
    try {
      await formRef.current?.validate();
      onSearch(formRef.current?.getValues());
    } catch (error) {
      console.error("表单验证失败:", error);
    }
  };

  return (
    <Card style={{ marginBottom: 16 }}>
      <Form<Api.Ad.AdSearchParams>
        getFormApi={(api) => (formRef.current = api)}
        initValues={model}
        layout="horizontal"
        labelPosition="left"
      >
        <div className="flex flex-wrap gap2">
          <Form.Input
            field="keyword"
            label="关键字"
            placeholder="标题 / 图片地址 / 跳转链接"
            style={{ width: 240 }}
            showClear
          />

          <Form.Select
            field="position"
            label="广告位"
            placeholder="全部广告位"
            style={{ width: 240 }}
            showClear
            optionList={positions.map((item) => ({
              value: item.value,
              label: item.label,
            }))}
          />

          <Form.Select
            field="status"
            label="状态"
            placeholder="全部"
            style={{ width: 160 }}
            optionList={STATUS_OPTIONS}
          />

          <div style={{ display: "flex", gap: 8 }}>
            <Button type="primary" onClick={handleSearch}>
              查询
            </Button>
            <Button onClick={handleReset}>重置</Button>
          </div>
        </div>
      </Form>
    </Card>
  );
};

export default AdSearch;
