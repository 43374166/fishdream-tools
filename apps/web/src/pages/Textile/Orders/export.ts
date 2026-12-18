import dayjs from "dayjs";
import { parseEmployeeIds } from "@/utils/textile";

type ExportOrder = Api.FactoryOrders.FactoryOrders;

const TEMPLATE_FILE = "textile-order-template.xlsx";
// 模板更新后递增该版本号，避免浏览器 / CDN 继续使用旧模板
const TEMPLATE_VERSION = "20261026-2";

/** 模板文件在 public/templates 下，兼容部署到子目录的场景 */
function templateUrl(): string {
  const base = import.meta.env.BASE_URL || "/";
  const absoluteBase = base.startsWith("http")
    ? base
    : new URL(base, `${window.location.origin}/`).pathname;
  const normalized = absoluteBase.endsWith("/") ? absoluteBase : `${absoluteBase}/`;
  return new URL(
    `${normalized}templates/${TEMPLATE_FILE}?v=${TEMPLATE_VERSION}`,
    window.location.origin
  ).href;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // iOS Safari 需要延迟释放，否则会取消下载
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function downloadOrderTemplate() {
  const response = await fetch(templateUrl(), { cache: "no-cache" });
  if (!response.ok) {
    throw new Error("模板文件不存在，请检查 public/templates 目录");
  }
  const blob = await response.blob();
  triggerDownload(blob, "纺织订单导出模板.xlsx");
}

function colLetter(index: number): string {
  let n = index;
  let result = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function staffNames(order: ExportOrder, staffMap: Map<number, string>): string {
  const ids = parseEmployeeIds(order.employeeIds);
  if (!ids.length) return "";
  return ids
    .map((id) => staffMap.get(id))
    .filter(Boolean)
    .join("、");
}

function modelLabel(model?: string | number): string {
  const value = Number(model);
  if (!value) return "";
  return `${value}机型`;
}

function valueOrEmpty(value: unknown): string | number {
  if (value === null || value === undefined) return "";
  return value as string | number;
}

/** 从模板第 4 行复制样式，保证彩色分区与边框不会被新数据覆盖 */
function copyStyle(
  worksheet: any,
  sourceRow: number,
  targetRow: number,
  columnCount: number
) {
  const src = worksheet.getRow(sourceRow);
  const dst = worksheet.getRow(targetRow);
  dst.height = src.height || 24;
  for (let col = 1; col <= columnCount; col += 1) {
    const srcCell = src.getCell(col);
    const dstCell = dst.getCell(col);
    if (srcCell.style) {
      dstCell.style = JSON.parse(JSON.stringify(srcCell.style));
    }
  }
}

function fillSheet(
  worksheet: any,
  orders: ExportOrder[],
  columns: Array<(order: ExportOrder, index: number) => string | number>,
  title: string,
  exportTime: string
) {
  const columnCount = columns.length;
  const lastColumn = colLetter(columnCount);

  // ExcelJS 写 sheetPr 时把 pageSetUpPr 放在 outlinePr 前面，违背 OOXML
  // 规定顺序，Excel 会提示“内容有问题”。模板没有分级显示需求，直接去掉
  // outlinePr 即可，保留 tabColor 和 fitToPage。
  (worksheet.properties as any).outlineProperties = undefined;

  worksheet.getCell("A1").value = `${title}（导出时间：${exportTime}）`;

  // 模板中第 4 行是「空白数据行」，其样式就是导出数据行的基准样式
  orders.forEach((order, index) => {
    const rowNo = 4 + index;
    copyStyle(worksheet, 4, rowNo, columnCount);
    columns.forEach((getter, colIndex) => {
      const cell = worksheet.getRow(rowNo).getCell(colIndex + 1);
      const value = getter(order, index);
      cell.value = value === undefined || value === null ? "" : value;
      // 订单编号、备注左对齐并允许换行，其余保持模板的居中
      if (colIndex === 1 || colIndex === columnCount - 1) {
        cell.alignment = {
          ...(cell.alignment || {}),
          horizontal: "left",
          vertical: "middle",
          wrapText: true,
        };
      }
    });
  });

  const lastRow = Math.max(4, 3 + orders.length);
  worksheet.pageSetup.printArea = `A1:${lastColumn}${lastRow}`;
  // ExcelJS 在模板没有 DPI 时会写成 4294967295（2^32-1），Excel 打开会判定
  // 文件损坏并提示修复。显式给一个合法值，保持 A3 横向打印不变。
  worksheet.pageSetup.horizontalDpi = 600;
  worksheet.pageSetup.verticalDpi = 600;
  // 不写 worksheet.autoFilter：ExcelJS 会生成全局 _xlnm._FilterDatabase
  // 定义名（多个 sheet 时缺少 localSheetId），Excel 打开会提示“内容有问题”。
  // 导出文件不需要自动筛选，去掉后兼容性更好。
}

const SUMMARY_COLUMNS: Array<
  (order: ExportOrder, index: number) => string | number
> = [
  (_order, index) => index + 1,
  (order) => order.orderNo || "",
  (order) => modelLabel(order.model),
  (order) => order.startTime || "",
  (order) => order.expectedEndTime || "",
  (order) => order.endTime || "",
  (order) => valueOrEmpty(order.dailyOutput),
  (order) => valueOrEmpty(order.monthlyOutput),
  (order) => order.specification || "",
  (order) => order.batchNo || "",
  (order) => (order.twistDirection || "").toUpperCase(),
  (order) => valueOrEmpty(order.spindleSpeed),
  (order) => valueOrEmpty(order.twist),
  (order) => valueOrEmpty(order.drawRatio),
  (order) => order.feedRoller || "",
  (order) => order.twistI || "",
  (order) => order.windingI || "",
  (order) => valueOrEmpty(order.spandexDenier),
  (order) => valueOrEmpty(order.nylonDenier),
  (order) => order.downTubeCounter || "",
  (order) => valueOrEmpty(order.finishedRollWeight),
  (order) => order.setTimer || "",
  (order) => order.comprehensiveDenier || "",
  (order) => order.outputSpeed || "",
  (order) => valueOrEmpty(order.timeDays),
  (order) => valueOrEmpty(order.timeMonths),
  (order) => staffNames(order, staffNameMapRef),
  (order) => order.remark || "",
];

const DETAIL_COLUMNS: Array<
  (order: ExportOrder, index: number) => string | number
> = [
  (_order, index) => index + 1,
  (order) => order.orderNo || "",
  (order) => modelLabel(order.model),
  (order) => order.totalCount || "",
  (order) => valueOrEmpty(order.warpCount),
  (order) => valueOrEmpty(order.warpWeight),
  (order) => valueOrEmpty(order.warpSets),
  (order) => order.weftWeight || "",
  (order) => valueOrEmpty(order.startupDays),
  (order) => valueOrEmpty(order.a1),
  (order) => valueOrEmpty(order.a2),
  (order) => valueOrEmpty(order.a3),
  (order) => valueOrEmpty(order.a4),
  (order) => valueOrEmpty(order.b1),
  (order) => valueOrEmpty(order.b2),
  (order) => valueOrEmpty(order.b3),
  (order) => valueOrEmpty(order.b4),
  (order) => valueOrEmpty(order.c1),
  (order) => valueOrEmpty(order.c2),
  (order) => valueOrEmpty(order.c3),
  (order) => valueOrEmpty(order.c4),
  (order) => valueOrEmpty(order.standardLength),
  (order) => valueOrEmpty(order.weightConversion),
  (order) => valueOrEmpty(order.timeDays),
  (order) => valueOrEmpty(order.timeMonths),
  (order) => order.singleSetTime || "",
  (order) => order.multiSetTime || "",
  (order) => order.remark || "",
];

// 列映射函数是模块级常量，员工姓名映射在每次导出时更新
let staffNameMapRef: Map<number, string> = new Map();

export type ExportResult = {
  count: number;
  filename: string;
};

/**
 * 按模板导出订单。
 * 关键点：ExcelJS 读取 .xlsx 模板后逐格写入，并复制模板第 4 行的样式，
 * 因此模板里的分组背景色、边框、字体、列宽、冻结窗格都会保留。
 */
export async function exportOrdersToExcel(
  orders: ExportOrder[],
  staffMap: Map<number, string>,
  scopeLabel = "全部订单"
): Promise<ExportResult> {
  if (!orders.length) {
    throw new Error("没有可导出的订单");
  }
  staffNameMapRef = staffMap;

  const module: any = await import("exceljs");
  const ExcelJS = module?.default || module;
  const response = await fetch(templateUrl(), { cache: "no-cache" });
  if (!response.ok) {
    throw new Error("导出模板不存在，请检查 public/templates 目录");
  }

  const buffer = await response.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const exportTime = dayjs().format("YYYY-MM-DD HH:mm");
  const summary = workbook.getWorksheet("订单汇总");
  const detail = workbook.getWorksheet("工艺参数");
  if (!summary || !detail) {
    throw new Error("模板结构不完整：缺少「订单汇总」或「工艺参数」工作表");
  }

  // 「使用说明」只服务于模板下载，正式导出只保留两张数据表
  const guide = workbook.getWorksheet("使用说明");
  if (guide) workbook.removeWorksheet(guide.id);

  // 旧版模板带自动筛选，ExcelJS 写出时会留下全局 _FilterDatabase
  // 定义名（缺少 localSheetId），导致 Excel 打开提示“内容有问题”。
  // 这里再兜底清一次，兼容浏览器缓存的旧模板。
  for (const sheet of [summary, detail] as any[]) {
    sheet.autoFilter = undefined;
  }
  const definedNames = (workbook as any).definedNames;
  if (definedNames && Array.isArray(definedNames.model)) {
    definedNames.model = definedNames.model.filter(
      (item: any) => item.name !== "_xlnm._FilterDatabase"
    );
  }

  fillSheet(summary, orders, SUMMARY_COLUMNS, "纺织订单生产记录表", exportTime);
  fillSheet(detail, orders, DETAIL_COLUMNS, "纺织订单工艺参数表", exportTime);

  workbook.creator = "纺织管理";
  workbook.created = new Date();
  workbook.modified = new Date();

  const out = await workbook.xlsx.writeBuffer();
  const blob = new Blob([out], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const filename = `纺织订单_${scopeLabel}_${dayjs().format("YYYYMMDD_HHmm")}.xlsx`;
  triggerDownload(blob, filename);
  return { count: orders.length, filename };
}
