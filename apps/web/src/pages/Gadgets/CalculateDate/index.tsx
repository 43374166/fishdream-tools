import React, { useEffect, useMemo, useState } from 'react';
import { Button, Input, TextArea, Toast } from '@douyinfe/semi-ui';
import {
  IconArrowLeft,
  IconArrowRight,
  IconCalendar,
  IconCalendarClockStroked,
  IconDelete,
  IconPlus,
} from '@douyinfe/semi-icons';
import { JwtHelper } from '@/utils/jwt';
import { getToken } from '@/utils/storage';
import {
  addDays,
  dateFromKey,
  dateKey,
  daysBetween,
  formatChineseDate,
  formatFullChineseDate,
  getCalendarCells,
  getLunarInfo,
  weekdayName,
} from './lunar';
import '../gadgets-common.scss';
import './date-reminder.scss';

interface ReminderEvent {
  id: string;
  date: string;
  title: string;
  note: string;
  color: string;
}

interface ReminderStore {
  version: 1;
  events: ReminderEvent[];
  targetDate: string;
  baseDate: string;
  offsetDays: number;
}

const STORAGE_PREFIX = 'fishdream:gadget:date-reminder:v1:';

const EVENT_COLORS = [
  { value: '#f97316', name: '橙色' },
  { value: '#ef4444', name: '红色' },
  { value: '#eab308', name: '金色' },
  { value: '#22c55e', name: '绿色' },
  { value: '#14b8a6', name: '青色' },
  { value: '#8b5cf6', name: '紫色' },
  { value: '#ec4899', name: '粉色' },
  { value: '#3b82f6', name: '蓝色' },
];

const WEEK_HEADERS = ['一', '二', '三', '四', '五', '六', '日'];
const OFFSET_SHORTCUTS = [7, 30, 100, 365, 520, 1314];

const DateReminderPage: React.FC = () => {
  const today = useMemo(() => dateFromKey(dateKey(new Date())), []);
  const todayKey = dateKey(today);
  const [store, setStore] = useState<ReminderStore>(() =>
    loadStore(today)
  );
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [eventTitle, setEventTitle] = useState('');
  const [eventNote, setEventNote] = useState('');
  const [eventColor, setEventColor] = useState(EVENT_COLORS[0].value);

  useEffect(() => {
    saveStore(store);
  }, [store]);

  const todayLunar = useMemo(() => getLunarInfo(today), [today]);
  const selectedDateObj = useMemo(
    () => dateFromKey(selectedDate),
    [selectedDate]
  );
  const selectedLunar = useMemo(
    () => getLunarInfo(selectedDateObj),
    [selectedDateObj]
  );
  const viewLunar = useMemo(
    () => getLunarInfo(new Date(viewYear, viewMonth, 15, 12)),
    [viewMonth, viewYear]
  );
  const calendarCells = useMemo(
    () =>
      getCalendarCells(viewYear, viewMonth).map((cell) => ({
        ...cell,
        lunar: getLunarInfo(cell.date),
      })),
    [viewMonth, viewYear]
  );

  const eventsByDate = useMemo(() => {
    const map = new Map<string, ReminderEvent[]>();
    store.events.forEach((event) => {
      const list = map.get(event.date) ?? [];
      list.push(event);
      map.set(event.date, list);
    });
    return map;
  }, [store.events]);

  const selectedEvents = eventsByDate.get(selectedDate) ?? [];

  const upcomingEvents = useMemo(() => {
    return store.events
      .map((event) => ({
        ...event,
        diff: daysBetween(today, dateFromKey(event.date)),
      }))
      .filter((event) => event.diff >= 0)
      .sort(
        (first, second) =>
          first.diff - second.diff || first.title.localeCompare(second.title)
      )
      .slice(0, 8);
  }, [store.events, today]);

  const nearestEvent = upcomingEvents[0] ?? null;

  const targetDateObj = useMemo(
    () => dateFromKey(store.targetDate),
    [store.targetDate]
  );
  const targetDiff = daysBetween(today, targetDateObj);
  const targetLunar = useMemo(
    () => getLunarInfo(targetDateObj),
    [targetDateObj]
  );

  const baseDateObj = useMemo(
    () => dateFromKey(store.baseDate),
    [store.baseDate]
  );
  const offsetDays = Number.isFinite(store.offsetDays)
    ? Math.trunc(store.offsetDays)
    : 0;
  const offsetResult = useMemo(
    () => addDays(baseDateObj, offsetDays),
    [baseDateObj, offsetDays]
  );
  const offsetLunar = useMemo(
    () => getLunarInfo(offsetResult),
    [offsetResult]
  );

  const changeMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1, 12);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
    if (
      selectedDateObj.getFullYear() !== next.getFullYear() ||
      selectedDateObj.getMonth() !== next.getMonth()
    ) {
      setSelectedDate(dateKey(next));
    }
  };

  const goToday = () => {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedDate(todayKey);
  };

  const selectDateKey = (key: string) => {
    const date = dateFromKey(key);
    setSelectedDate(key);
    setViewYear(date.getFullYear());
    setViewMonth(date.getMonth());
  };

  const addEvent = () => {
    const title = eventTitle.trim();
    if (!title) {
      Toast.warning('请输入提醒或标记内容');
      return;
    }
    const event: ReminderEvent = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      date: selectedDate,
      title,
      note: eventNote.trim(),
      color: eventColor,
    };
    setStore((current) => ({
      ...current,
      events: [...current.events, event],
    }));
    setEventTitle('');
    setEventNote('');
    Toast.success(
      `已添加到 ${selectedDateObj.getMonth() + 1}月${selectedDateObj.getDate()}日`
    );
  };

  const removeEvent = (id: string) => {
    setStore((current) => ({
      ...current,
      events: current.events.filter((event) => event.id !== id),
    }));
  };

  return (
    <div className="gadgets-page dr-page">
      <div className="gadgets-shell">
        <header className="gadgets-header">
          <div className="gadgets-header__title">
            <div className="gadgets-header__icon">
              <IconCalendarClockStroked />
            </div>
            <div>
              <h1>日期提醒</h1>
              <p>公历、农历、干支生肖与日期计算一站式查看，还能在日历上添加标记。</p>
            </div>
          </div>
          <span className="gadgets-badge">自动保存到本机</span>
        </header>

        <section className="dr-hero-grid">
          <article className="gadgets-card dr-hero-card dr-today-card">
            <div className="dr-card-eyebrow">TODAY · 今日日期</div>
            <div className="dr-today-main">
              <div className="dr-today-day">{today.getDate()}</div>
              <div className="dr-today-copy">
                <strong>
                  {today.getFullYear()}年{today.getMonth() + 1}月
                </strong>
                <span>{weekdayName(today)}</span>
                <small>{todayLunar.fullText}</small>
              </div>
            </div>
            <div className="dr-pill-row">
              <span className="dr-pill dr-pill--accent">
                干支 · {todayLunar.ganzhiYear}
              </span>
              <span className="dr-pill">
                {todayLunar.zodiacEmoji} {todayLunar.zodiacLabel}
              </span>
              <span className="dr-pill">
                农历{todayLunar.monthName}
                {todayLunar.dayName}
              </span>
            </div>
            <div className="dr-nearest-strip">
              {nearestEvent ? (
                <>
                  <span>最近提醒</span>
                  <button
                    type="button"
                    onClick={() => selectDateKey(nearestEvent.date)}
                  >
                    {nearestEvent.title}
                  </button>
                  <em>
                    {nearestEvent.diff === 0
                      ? '就是今天'
                      : `${nearestEvent.diff} 天后`}
                  </em>
                </>
              ) : (
                <span>还没有提醒，点击日历日期即可添加第一条标记。</span>
              )}
            </div>
          </article>

          <article className="gadgets-card dr-hero-card dr-countdown-card">
            <div className="dr-card-head">
              <div>
                <div className="dr-card-eyebrow">COUNTDOWN · 日期倒数</div>
                <strong>距离目标日</strong>
              </div>
              <IconCalendar />
            </div>
            <input
              className="dr-date-input"
              type="date"
              value={store.targetDate}
              onChange={(event) =>
                setStore((current) => ({
                  ...current,
                  targetDate: event.target.value || todayKey,
                }))
              }
              aria-label="目标日期"
            />
            <div className="dr-countdown-result">
              {targetDiff === 0 ? (
                <strong className="dr-countdown-today">就是今天</strong>
              ) : targetDiff > 0 ? (
                <>
                  <strong>{targetDiff}</strong>
                  <span>天后</span>
                </>
              ) : (
                <>
                  <strong>{Math.abs(targetDiff)}</strong>
                  <span>天前</span>
                </>
              )}
            </div>
            <div className="dr-date-detail">
              <span>{formatFullChineseDate(targetDateObj)}</span>
              <small>
                {targetLunar.fullText} · {targetLunar.ganzhiYear} ·{' '}
                {targetLunar.zodiacLabel}
              </small>
            </div>
            <button
              type="button"
              className="dr-inline-action"
              onClick={() => selectDateKey(store.targetDate)}
            >
              在日历中查看并添加标记
            </button>
          </article>

          <article className="gadgets-card dr-hero-card dr-offset-card">
            <div className="dr-card-eyebrow">DATE CALCULATOR · 日期推算</div>
            <div className="dr-offset-controls">
              <label>
                <span>起始日期</span>
                <input
                  className="dr-date-input"
                  type="date"
                  value={store.baseDate}
                  onChange={(event) =>
                    setStore((current) => ({
                      ...current,
                      baseDate: event.target.value || todayKey,
                    }))
                  }
                />
              </label>
              <label>
                <span>偏移天数</span>
                <input
                  className="dr-number-input"
                  type="number"
                  value={store.offsetDays}
                  onChange={(event) =>
                    setStore((current) => ({
                      ...current,
                      offsetDays: Number(event.target.value || 0),
                    }))
                  }
                  placeholder="正数之后，负数之前"
                />
              </label>
            </div>
            <div className="gadgets-chip-row dr-offset-shortcuts">
              {OFFSET_SHORTCUTS.map((days) => (
                <button
                  key={days}
                  type="button"
                  className={`gadgets-chip ${
                    store.offsetDays === days ? 'is-active' : ''
                  }`}
                  onClick={() =>
                    setStore((current) => ({
                      ...current,
                      offsetDays: days,
                    }))
                  }
                >
                  {days} 天后
                </button>
              ))}
            </div>
            <div className="dr-offset-result">
              <span>
                {offsetDays >= 0
                  ? `${offsetDays} 天后`
                  : `${Math.abs(offsetDays)} 天前`}
              </span>
              <strong>{formatFullChineseDate(offsetResult)}</strong>
              <small>
                {offsetLunar.fullText} · {offsetLunar.ganzhiYear} ·{' '}
                {offsetLunar.zodiacLabel}
              </small>
            </div>
          </article>
        </section>

        <section className="dr-workspace">
          <article className="gadgets-card dr-calendar-card">
            <header className="dr-calendar-head">
              <div>
                <div className="dr-calendar-month">
                  {viewYear}年{viewMonth + 1}月
                </div>
                <div className="dr-calendar-lunar">
                  {viewLunar.ganzhiYear} · {viewLunar.zodiacEmoji}{' '}
                  {viewLunar.zodiacLabel}
                </div>
              </div>
              <div className="dr-calendar-nav">
                <Button
                  icon={<IconArrowLeft />}
                  theme="borderless"
                  aria-label="上个月"
                  onClick={() => changeMonth(-1)}
                />
                <Button size="small" onClick={goToday}>
                  今天
                </Button>
                <Button
                  icon={<IconArrowRight />}
                  theme="borderless"
                  aria-label="下个月"
                  onClick={() => changeMonth(1)}
                />
              </div>
            </header>

            <div className="dr-week-row">
              {WEEK_HEADERS.map((weekday) => (
                <span key={weekday}>{weekday}</span>
              ))}
            </div>

            <div className="dr-calendar-grid">
              {calendarCells.map((cell) => {
                const events = eventsByDate.get(cell.key) ?? [];
                const classes = [
                  'dr-day-cell',
                  cell.inMonth ? '' : 'is-outside',
                  cell.key === todayKey ? 'is-today' : '',
                  cell.key === selectedDate ? 'is-selected' : '',
                ]
                  .filter(Boolean)
                  .join(' ');
                return (
                  <button
                    key={cell.key}
                    type="button"
                    className={classes}
                    title={`${formatFullChineseDate(
                      cell.date
                    )} · ${cell.lunar.fullText} · ${cell.lunar.ganzhiYear} ${
                      cell.lunar.zodiacLabel
                    }`}
                    onClick={() => {
                      setSelectedDate(cell.key);
                      if (!cell.inMonth) {
                        setViewYear(cell.date.getFullYear());
                        setViewMonth(cell.date.getMonth());
                      }
                    }}
                  >
                    <span className="dr-day-top">
                      <strong>{cell.date.getDate()}</strong>
                      {cell.key === todayKey ? <em>今</em> : null}
                    </span>
                    <span className="dr-day-lunar">{cell.lunar.shortLabel}</span>
                    <span className="dr-day-dots">
                      {events.slice(0, 3).map((event) => (
                        <i
                          key={event.id}
                          style={{ background: event.color }}
                        />
                      ))}
                      {events.length > 3 ? (
                        <small>+{events.length - 3}</small>
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>

            <footer className="dr-calendar-legend">
              <span>
                <i className="is-today" /> 今天
              </span>
              <span>
                <i className="is-selected" /> 已选中
              </span>
              <span>点击日期查看农历/干支/生肖并添加标记</span>
            </footer>
          </article>

          <aside className="gadgets-card dr-side-panel">
            <section className="dr-selected-head">
              <div>
                <span>{formatChineseDate(selectedDateObj)}</span>
                <strong>{weekdayName(selectedDateObj)}</strong>
              </div>
              <div className="dr-selected-zodiac">
                <b>{selectedLunar.ganzhiYear}</b>
                <span>
                  {selectedLunar.zodiacEmoji} {selectedLunar.zodiacLabel}
                </span>
              </div>
            </section>
            <p className="dr-selected-lunar">{selectedLunar.fullText}</p>

            <div className="dr-divider" />

            <section className="dr-mark-form">
              <div className="gadgets-section-head">
                <strong>添加日期标记</strong>
                <span>{selectedEvents.length} 条</span>
              </div>
              <Input
                value={eventTitle}
                onChange={setEventTitle}
                maxLength={40}
                placeholder="例如：朋友生日、复查、纪念日..."
                onEnterPress={addEvent}
              />
              <TextArea
                value={eventNote}
                onChange={setEventNote}
                maxCount={160}
                autosize={{ minRows: 2, maxRows: 4 }}
                placeholder="备注（可选）"
              />
              <div className="dr-color-row">
                {EVENT_COLORS.map((color) => (
                  <button
                    key={color.value}
                    type="button"
                    className={`dr-color-dot ${
                      eventColor === color.value ? 'is-active' : ''
                    }`}
                    style={{ background: color.value }}
                    title={color.name}
                    aria-label={color.name}
                    onClick={() => setEventColor(color.value)}
                  />
                ))}
              </div>
              <Button
                type="primary"
                block
                icon={<IconPlus />}
                onClick={addEvent}
              >
                添加标记
              </Button>
            </section>

            <section className="dr-events-section">
              <div className="gadgets-section-head">
                <strong>当天标记</strong>
                <span>{selectedEvents.length} 条</span>
              </div>
              {selectedEvents.length ? (
                <div className="dr-event-list">
                  {selectedEvents.map((event) => (
                    <div
                      key={event.id}
                      className="dr-event-item"
                      style={{ borderLeftColor: event.color }}
                    >
                      <div>
                        <strong>{event.title}</strong>
                        {event.note ? <p>{event.note}</p> : null}
                      </div>
                      <button
                        type="button"
                        aria-label="删除标记"
                        onClick={() => removeEvent(event.id)}
                      >
                        <IconDelete />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="gadgets-empty">这一天还没有标记</div>
              )}
            </section>

            <section className="dr-events-section dr-upcoming">
              <div className="gadgets-section-head">
                <strong>即将到来的提醒</strong>
                <span>{upcomingEvents.length} 条</span>
              </div>
              {upcomingEvents.length ? (
                <div className="dr-upcoming-list">
                  {upcomingEvents.map((event) => {
                    const date = dateFromKey(event.date);
                    const lunar = getLunarInfo(date);
                    return (
                      <div key={event.id} className="dr-upcoming-item">
                        <button
                          type="button"
                          onClick={() => selectDateKey(event.date)}
                        >
                          <i style={{ background: event.color }} />
                          <span>
                            <strong>{event.title}</strong>
                            <small>
                              {date.getMonth() + 1}月{date.getDate()}日 ·{' '}
                              {lunar.ganzhiYear} {lunar.zodiacLabel}
                            </small>
                          </span>
                          <em>
                            {event.diff === 0
                              ? '今天'
                              : `${event.diff} 天后`}
                          </em>
                        </button>
                        <button
                          type="button"
                          className="dr-upcoming-delete"
                          aria-label="删除提醒"
                          onClick={() => removeEvent(event.id)}
                        >
                          <IconDelete />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="gadgets-empty">
                  添加日期标记后，会在这里按时间顺序显示倒计时。
                </div>
              )}
            </section>
          </aside>
        </section>
      </div>
    </div>
  );
};

function loadStore(today: Date): ReminderStore {
  const todayKey = dateKey(today);
  const fallback: ReminderStore = {
    version: 1,
    events: [],
    targetDate: dateKey(addDays(today, 30)),
    baseDate: todayKey,
    offsetDays: 30,
  };
  try {
    const raw = localStorage.getItem(storageKey());
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ReminderStore>;
    const events = Array.isArray(parsed.events)
      ? parsed.events
          .filter(
            (event): event is ReminderEvent =>
              Boolean(
                event &&
                  typeof event.id === 'string' &&
                  typeof event.date === 'string' &&
                  typeof event.title === 'string'
              )
          )
          .map((event) => ({
            ...event,
            note: typeof event.note === 'string' ? event.note : '',
            color:
              typeof event.color === 'string' && event.color
                ? event.color
                : EVENT_COLORS[0].value,
          }))
      : [];
    return {
      version: 1,
      events,
      targetDate:
        typeof parsed.targetDate === 'string' && parsed.targetDate
          ? parsed.targetDate
          : fallback.targetDate,
      baseDate:
        typeof parsed.baseDate === 'string' && parsed.baseDate
          ? parsed.baseDate
          : fallback.baseDate,
      offsetDays: Number.isFinite(Number(parsed.offsetDays))
        ? Number(parsed.offsetDays)
        : fallback.offsetDays,
    };
  } catch {
    return fallback;
  }
}

function saveStore(store: ReminderStore) {
  try {
    localStorage.setItem(storageKey(), JSON.stringify(store));
  } catch {
    // 存储不可用时仍可查看日期和使用计算器。
  }
}

function storageKey() {
  const token = getToken();
  if (!token) return `${STORAGE_PREFIX}anonymous`;
  try {
    const payload = JwtHelper.decode(token.replace(/^Bearer\s+/i, ''));
    return `${STORAGE_PREFIX}${String(payload.userId ?? payload.sub ?? 'anonymous')}`;
  } catch {
    return `${STORAGE_PREFIX}anonymous`;
  }
}

export default DateReminderPage;
