import type { CellValue, Dataset } from './types';

export interface ParseResult {
  dataset: Dataset;
  warnings: string[];
}

const MAX_FILE_BYTES = 30 * 1024 * 1024;
const MAX_ROWS = 50_000;
const MAX_COLUMNS = 80;

export async function parseDataFile(file: File): Promise<ParseResult> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('文件不能超过 30MB，请拆分或抽样后再上传');
  }
  if (!['xlsx', 'csv', 'tsv', 'txt', 'json'].includes(ext)) {
    if (ext === 'xls') {
      throw new Error('暂不支持旧版二进制 .xls，请在 Excel/WPS 中另存为 .xlsx 或 CSV');
    }
    throw new Error('仅支持 .xlsx、.csv、.tsv、.txt 和 .json 文件');
  }
  if (ext === 'xlsx') return parseXlsx(file);
  if (ext === 'json') return parseJson(file);
  return parseTextTable(file, ext === 'tsv');
}

function normalizeDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const hasTime = date.getHours() || date.getMinutes() || date.getSeconds();
  return hasTime
    ? `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    : `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function normalizeValue(value: unknown): CellValue {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return normalizeDate(value);
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'object') {
    const obj = value as Record<string, any>;
    if (Array.isArray(obj.richText)) return normalizeValue(obj.richText.map((x: any) => x.text || '').join(''));
    if ('result' in obj) return normalizeValue(obj.result);
    if ('text' in obj) return normalizeValue(obj.text);
    if (Array.isArray(obj.hyperlink) && obj.hyperlink.length) return normalizeValue(obj.hyperlink[0]);
    return JSON.stringify(value);
  }
  const text = String(value).trim();
  return text === '' ? null : text;
}

function makeHeaders(raw: unknown[], width: number): string[] {
  const used = new Map<string, number>();
  return Array.from({ length: width }, (_, index) => {
    let name = String(raw[index] ?? '').trim() || `列${index + 1}`;
    name = name.slice(0, 80);
    const count = used.get(name) || 0;
    used.set(name, count + 1);
    return count === 0 ? name : `${name}_${count + 1}`;
  });
}

function matrixToDataset(
  matrix: unknown[][],
  fileName: string,
  sheetName?: string
): ParseResult {
  const nonEmpty = matrix.filter((row) => row.some((cell) => normalizeValue(cell) !== null));
  if (nonEmpty.length < 2) throw new Error('文件中没有足够的数据行');
  const width = Math.min(
    MAX_COLUMNS,
    Math.max(...nonEmpty.slice(0, 30).map((row) => row.length))
  );
  const columns = makeHeaders(nonEmpty[0], width);
  const warnings: string[] = [];
  let dataRows = nonEmpty.slice(1);
  if (dataRows.length > MAX_ROWS) {
    dataRows = dataRows.slice(0, MAX_ROWS);
    warnings.push(`数据超过 ${MAX_ROWS.toLocaleString()} 行，已读取前 ${MAX_ROWS.toLocaleString()} 行`);
  }
  const rows = dataRows
    .map((row) => {
      const item: Record<string, CellValue> = {};
      columns.forEach((column, index) => {
        item[column] = normalizeValue(row[index]);
      });
      return item;
    })
    .filter((row) => Object.values(row).some((value) => value !== null));
  if (rows.length === 0) throw new Error('未解析到有效数据行，请检查表头与文件内容');
  const nonEmptyCols = columns.filter((column) =>
    rows.some((row) => row[column] !== null && row[column] !== '')
  );
  return {
    dataset: {
      fileName,
      sheetName,
      columns: nonEmptyCols,
      rows: rows.map((row) =>
        Object.fromEntries(nonEmptyCols.map((col) => [col, row[col]]))
      ),
      truncated: warnings.length > 0,
    },
    warnings,
  };
}

function detectDelimiter(text: string): string {
  const sample = text.slice(0, 6000);
  const lines = sample.split(/\r?\n/).filter((line) => line.trim()).slice(0, 8);
  const candidates = [',', '\t', ';', '|'];
  let best = ',';
  let bestScore = -1;
  for (const delimiter of candidates) {
    const counts = lines.map((line) => {
      let count = 0;
      let quoted = false;
      for (let i = 0; i < line.length; i++) {
        if (line[i] === '"') quoted = !quoted;
        else if (!quoted && line[i] === delimiter) count++;
      }
      return count;
    });
    const positive = counts.filter((count) => count > 0);
    const consistent = new Set(positive).size <= 1 ? 1.25 : 1;
    const score = positive.length ? (positive.length * Math.min(...positive) + Math.max(...positive) * 0.1) * consistent : 0;
    if (score > bestScore) {
      best = delimiter;
      bestScore = score;
    }
  }
  return best;
}

export function parseDelimitedText(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"' && cell === '') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell.replace(/\r$/, ''));
    rows.push(row);
  }
  return rows;
}

async function parseTextTable(file: File, forceTab: boolean): Promise<ParseResult> {
  const buffer = await file.arrayBuffer();
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    try {
      text = new TextDecoder('gb18030').decode(buffer);
    } catch {
      text = new TextDecoder('utf-8').decode(buffer);
    }
  }
  const delimiter = forceTab ? '\t' : detectDelimiter(text);
  const matrix = parseDelimitedText(text, delimiter);
  const result = matrixToDataset(matrix, file.name);
  if (!forceTab && delimiter === '\t') result.warnings.push('检测到制表符分隔，已按 TSV 解析');
  return result;
}

async function parseXlsx(file: File): Promise<ParseResult> {
  const module: any = await import('exceljs');
  const ExcelJS = module?.default || module;
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(await file.arrayBuffer());
  } catch {
    throw new Error('无法读取该 Excel 文件，请确认文件未损坏并另存为 .xlsx 后重试');
  }
  const sheet = workbook.worksheets.find((ws: any) => ws.actualRowCount > 0) || workbook.worksheets[0];
  if (!sheet) throw new Error('Excel 文件中没有工作表');
  const matrix: unknown[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row: any) => {
    const raw = Array.isArray(row.values) ? row.values.slice(1) : [];
    matrix.push(raw);
  });
  const result = matrixToDataset(matrix, file.name, sheet.name);
  if (workbook.worksheets.length > 1) {
    result.warnings.push(`已读取工作表「${sheet.name}」；其他工作表未载入`);
  }
  return result;
}

async function parseJson(file: File): Promise<ParseResult> {
  let parsed: unknown;
  try {
    parsed = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('JSON 文件格式不正确');
  }
  const source = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as any).data)
      ? (parsed as any).data
      : parsed && typeof parsed === 'object'
        ? [parsed]
        : null;
  if (!source || !source.length) throw new Error('JSON 需要是对象数组，或包含 data 对象数组');
  if (Array.isArray(source[0])) {
    return matrixToDataset(source as unknown[][], file.name);
  }
  if (typeof source[0] !== 'object' || source[0] === null) {
    throw new Error('JSON 数组元素需要是对象');
  }
  const columns: string[] = Array.from(
    new Set<string>(source.slice(0, 200).flatMap((item: any) => Object.keys(item) as string[]))
  ).slice(0, MAX_COLUMNS);
  const rows = source.slice(0, MAX_ROWS).map((item: any) =>
    Object.fromEntries(columns.map((col) => [col, normalizeValue(item[col])]))
  );
  return {
    dataset: { fileName: file.name, columns, rows, truncated: source.length > MAX_ROWS },
    warnings: source.length > MAX_ROWS ? [`数据超过 ${MAX_ROWS.toLocaleString()} 行，已截断`] : [],
  };
}
