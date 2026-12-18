// IconPicker 图标选择弹框：系统图标（Semi）+ 资源库图片图标
// 资源库检测：文件名含 icon 或 .svg/.ico/.png 视为图标，存在时「图片图标」Tab 优先排在前面
import React, { useCallback, useEffect, useState } from "react";
import { Modal, Tabs, Input, Spin, Empty, Pagination, Tag, Typography } from "@douyinfe/semi-ui";
import { IconSearch } from "@douyinfe/semi-icons";
import { getFileList } from "@/api/System/upload";
import { SYSTEM_ICONS, encodeSystemIcon } from "../MenuIcon";

const { Text } = Typography;

interface Props {
  visible: boolean;
  onCancel: () => void;
  /** 选中回调：系统图标返回 semi:IconXxx，图片返回 /uploads/... url */
  onSelect: (value: string) => void;
}

/** 判定资源库文件是否为图标（名称含 icon 或常见图标扩展名） */
const isIconLike = (file: Api.System.FileInfo) =>
  /icon/i.test(file.fileName) || [".svg", ".ico", ".png"].includes(file.ext?.toLowerCase() ?? "");

const IconPicker: React.FC<Props> = ({ visible, onCancel, onSelect }) => {
  const [tab, setTab] = useState<"system" | "image">("system");
  const [hasIconImages, setHasIconImages] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [pageNum, setPageNum] = useState(1);
  const [rows, setRows] = useState<Api.System.FileInfo[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [detecting, setDetecting] = useState(true);

  const loadImages = useCallback(
    async (page = pageNum, kw = keyword) => {
      setLoading(true);
      try {
        const { data } = await getFileList({
          pageNum: page,
          pageSize: 48,
          keyword: kw.trim() || undefined,
          type: "image",
        });
        setRows(data?.rows ?? []);
        setTotal(data?.total ?? 0);
      } catch {
        // 全局错误提示已处理
      } finally {
        setLoading(false);
      }
    },
    [pageNum, keyword]
  );

  // 打开时：检测资源库是否有图标（前 100 张图片中命中即算）
  useEffect(() => {
    if (!visible) return;
    setDetecting(true);
    setPageNum(1);
    setKeyword("");
    (async () => {
      try {
        const { data } = await getFileList({ pageNum: 1, pageSize: 100, type: "image" });
        const has = (data?.rows ?? []).some(isIconLike);
        setHasIconImages(has);
        // 资源库有图标 → 图片图标 Tab 优先排在前面；否则优先系统图标
        setTab(has ? "image" : "system");
      } catch {
        setHasIconImages(false);
        setTab("system");
      } finally {
        setDetecting(false);
        loadImages(1, "");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  useEffect(() => {
    if (visible && tab === "image" && !detecting) {
      loadImages();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageNum, visible, tab, detecting]);

  // 图标类文件优先排在前面
  const sortedRows = [...rows].sort((a, b) => Number(isIconLike(b)) - Number(isIconLike(a)));

  const tabList = hasIconImages
    ? [
        { tab: "图片图标", itemKey: "image" },
        { tab: "系统图标", itemKey: "system" },
      ]
    : [
        { tab: "系统图标", itemKey: "system" },
        { tab: "图片图标", itemKey: "image" },
      ];

  return (
    <Modal
      visible={visible}
      onCancel={onCancel}
      title="选择图标"
      width={640}
      footer={null}
    >
      <Tabs
        activeKey={tab}
        onChange={(key) => setTab(key as "system" | "image")}
        tabList={tabList}
        className="!mb-4"
      />

      {tab === "system" ? (
        <div className="grid grid-cols-8 gap-2 max-h-[420px] overflow-auto p-1">
          {SYSTEM_ICONS.map((item) => (
            <button
              key={item.key}
              type="button"
              title={item.label}
              onClick={() => onSelect(encodeSystemIcon(item.key))}
              className="flex flex-col items-center gap-1 p-2 rounded-2 border border-solid border-transparent cursor-pointer transition-all duration-150 hover:border-[var(--semi-color-border)] hover:bg-[var(--semi-color-fill-0)]"
            >
              <item.component size="large" />
              <Text size="small" type="tertiary" className="text-12px">
                {item.label}
              </Text>
            </button>
          ))}
        </div>
      ) : (
        <div>
          <div className="flex items-center gap-3 !mb-4">
            <Input
              prefix={<IconSearch />}
              placeholder="搜索图片文件名"
              value={keyword}
              onChange={(value) => setKeyword(value)}
              onEnterPress={() => {
                setPageNum(1);
                loadImages(1);
              }}
              showClear
              className="w-60"
            />
            <Text type="tertiary" size="small">
              名称含 icon 或 .svg/.ico 的图片会被识别为图标并优先展示
            </Text>
          </div>

          <Spin spinning={loading}>
            {sortedRows.length === 0 && !loading ? (
              <Empty description="暂无图片，可先在上传页上传图标" className="py-12" />
            ) : (
              <div className="grid grid-cols-8 gap-2 max-h-[420px] overflow-auto p-1">
                {sortedRows.map((file) => (
                  <button
                    key={file.id}
                    type="button"
                    title={file.fileName}
                    onClick={() => onSelect(file.url)}
                    className="flex flex-col items-center gap-1 p-2 rounded-2 border border-solid border-transparent cursor-pointer transition-all duration-150 hover:border-[var(--semi-color-border)] hover:bg-[var(--semi-color-fill-0)]"
                  >
                    <div className="relative">
                      <img
                        src={file.url}
                        alt={file.fileName}
                        loading="lazy"
                        className="w-10 h-10 object-contain"
                      />
                      {isIconLike(file) && (
                        <Tag
                          size="small"
                          color="blue"
                          className="absolute !-top-2 !-right-2 !scale-75"
                        >
                          图标
                        </Tag>
                      )}
                    </div>
                    <Text size="small" type="tertiary" className="text-12px max-w-full truncate w-14 text-center">
                      {file.fileName}
                    </Text>
                  </button>
                ))}
              </div>
            )}
          </Spin>

          <div className="flex justify-end mt-4">
            <Pagination
              size="small"
              total={total}
              pageSize={48}
              currentPage={pageNum}
              onChange={(page) => setPageNum(page)}
              showSizeChanger={false}
            />
          </div>
        </div>
      )}
    </Modal>
  );
};

export default IconPicker;
