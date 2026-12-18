export interface LunarDateInfo {
  lunarYear: number;
  yearName: string;
  ganzhiYear: string;
  zodiac: string;
  zodiacEmoji: string;
  zodiacLabel: string;
  monthName: string;
  day: number;
  dayName: string;
  fullText: string;
  shortLabel: string;
}

export interface CalendarCell {
  date: Date;
  key: string;
  inMonth: boolean;
}

const LUNAR_DAY_NAMES = [
  '初一',
  '初二',
  '初三',
  '初四',
  '初五',
  '初六',
  '初七',
  '初八',
  '初九',
  '初十',
  '十一',
  '十二',
  '十三',
  '十四',
  '十五',
  '十六',
  '十七',
  '十八',
  '十九',
  '二十',
  '廿一',
  '廿二',
  '廿三',
  '廿四',
  '廿五',
  '廿六',
  '廿七',
  '廿八',
  '廿九',
  '三十',
];

const YEAR_STEMS = '甲乙丙丁戊己庚辛壬癸';
const YEAR_BRANCHES = '子丑寅卯辰巳午未申酉戌亥';

const BRANCH_ZODIAC: Record<string, string> = {
  子: '鼠',
  丑: '牛',
  寅: '虎',
  卯: '兔',
  辰: '龙',
  巳: '蛇',
  午: '马',
  未: '羊',
  申: '猴',
  酉: '鸡',
  戌: '狗',
  亥: '猪',
};

const ZODIAC_EMOJI: Record<string, string> = {
  鼠: '🐭',
  牛: '🐮',
  虎: '🐯',
  兔: '🐰',
  龙: '🐲',
  蛇: '🐍',
  马: '🐴',
  羊: '🐑',
  猴: '🐵',
  鸡: '🐔',
  狗: '🐶',
  猪: '🐷',
};

const WEEKDAYS = [
  '星期日',
  '星期一',
  '星期二',
  '星期三',
  '星期四',
  '星期五',
  '星期六',
];

let lunarFormatter: Intl.DateTimeFormat | null | undefined;

function getLunarFormatter() {
  if (lunarFormatter !== undefined) return lunarFormatter;
  try {
    lunarFormatter = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    lunarFormatter = null;
  }
  return lunarFormatter;
}

export function getLunarInfo(date: Date): LunarDateInfo {
  const formatter = getLunarFormatter();
  let lunarYear = date.getFullYear();
  let yearName = '';
  let monthName = '';
  let day = 0;

  if (formatter) {
    try {
      const parts = formatter.formatToParts(date);
      parts.forEach((part) => {
        const type = String(part.type);
        if (type === 'relatedYear') {
          const parsed = Number(part.value);
          if (Number.isFinite(parsed)) lunarYear = parsed;
        } else if (type === 'yearName') {
          yearName = part.value;
        } else if (type === 'month') {
          monthName = part.value;
        } else if (type === 'day') {
          const parsed = Number(part.value);
          if (Number.isFinite(parsed)) {
            day = parsed;
          } else {
            const index = LUNAR_DAY_NAMES.indexOf(part.value);
            if (index >= 0) day = index + 1;
          }
        }
      });
    } catch {
      // 浏览器不支持中国农历时使用公历兜底。
    }
  }

  if (!/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(yearName)) {
    yearName = ganzhiYearName(lunarYear);
  }
  if (!monthName) monthName = `${date.getMonth() + 1}月`;
  if (!day) day = date.getDate();

  const branch = yearName.slice(-1);
  const zodiac = BRANCH_ZODIAC[branch] || '未知';
  const dayName = LUNAR_DAY_NAMES[day - 1] || `${day}日`;

  return {
    lunarYear,
    yearName,
    ganzhiYear: `${yearName}年`,
    zodiac,
    zodiacEmoji: ZODIAC_EMOJI[zodiac] || '',
    zodiacLabel: `属${zodiac}`,
    monthName,
    day,
    dayName,
    fullText: `农历${yearName}年${monthName}${dayName}`,
    shortLabel: day === 1 ? monthName : dayName,
  };
}

export function ganzhiYearName(year: number) {
  const offset = (((year - 4) % 60) + 60) % 60;
  return `${YEAR_STEMS[offset % 10]}${YEAR_BRANCHES[offset % 12]}`;
}

export function weekdayName(date: Date) {
  return WEEKDAYS[date.getDay()] || '';
}

export function formatChineseDate(date: Date) {
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

export function formatFullChineseDate(date: Date) {
  return `${formatChineseDate(date)} ${weekdayName(date)}`;
}

export function dateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export function dateFromKey(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return new Date();
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day, 12);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

export function addDays(date: Date, days: number) {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + Math.trunc(days),
    12
  );
}

export function daysBetween(from: Date, to: Date) {
  const start = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const end = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((end - start) / 86400000);
}

export function getCalendarCells(year: number, month: number): CalendarCell[] {
  const first = new Date(year, month, 1, 12);
  const mondayFirstOffset = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - mondayFirstOffset, 12);
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(
      start.getFullYear(),
      start.getMonth(),
      start.getDate() + index,
      12
    );
    return {
      date,
      key: dateKey(date),
      inMonth: date.getMonth() === month,
    };
  });
}
