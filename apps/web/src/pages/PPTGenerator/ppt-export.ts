import { getPPTTheme, type PPTThemePalette } from './ppt-themes';

type PptxInstance = InstanceType<typeof import('pptxgenjs').default>;
type PptxSlide = ReturnType<PptxInstance['addSlide']>;

const FONT = 'Microsoft YaHei';

export async function exportDeckToPPTX(deck: Api.PPT.Deck) {
  const blob = await buildDeckPPTXBlob(deck);
  const filename = `${safeFileName(deck.title || 'AI 生成演示')}.pptx`;
  downloadBlob(blob, filename);
  return filename;
}

export async function buildDeckPPTXBlob(deck: Api.PPT.Deck) {
  const PptxGenJS = (await import('pptxgenjs')).default;
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = '鱼梦工具';
  pptx.company = '鱼梦工具';
  pptx.subject = deck.subtitle || deck.title;
  pptx.title = deck.title;
  pptx.revision = '1';
  pptx.theme = {
    headFontFace: FONT,
    bodyFontFace: FONT,
  };

  const theme = getPPTTheme(deck.theme);
  deck.slides.forEach((item, index) => {
    const slide = pptx.addSlide();
    slide.background = { color: color(theme.palette.bg) };
    drawSlide(pptx, slide, item, index, deck, theme.palette, theme.dark);
    if (item.speakerNotes.trim()) {
      slide.addNotes(item.speakerNotes.trim());
    }
  });

  const output = await pptx.write({ outputType: pptx.OutputType.blob });
  return (
    output instanceof Blob
      ? output
      : new Blob([output as BlobPart], {
          type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        })
  );
}

function drawSlide(
  pptx: PptxInstance,
  slide: PptxSlide,
  item: Api.PPT.Slide,
  index: number,
  deck: Api.PPT.Deck,
  p: PPTThemePalette,
  dark: boolean,
) {
  switch (item.type) {
    case 'cover':
      drawCover(pptx, slide, item, deck, p);
      return;
    case 'agenda':
      drawAgenda(pptx, slide, item, deck, index, p);
      return;
    case 'section':
      drawSection(pptx, slide, item, deck, index, p);
      return;
    case 'cards':
      drawCards(pptx, slide, item, deck, index, p, false);
      return;
    case 'metrics':
      drawCards(pptx, slide, item, deck, index, p, true);
      return;
    case 'timeline':
      drawTimeline(pptx, slide, item, deck, index, p);
      return;
    case 'quote':
      drawQuote(pptx, slide, item, deck, index, p);
      return;
    case 'closing':
      drawClosing(pptx, slide, item, deck, p);
      return;
    default:
      drawContent(pptx, slide, item, deck, index, p, dark);
  }
}

function drawCover(
  pptx: PptxInstance,
  slide: PptxSlide,
  item: Api.PPT.Slide,
  deck: Api.PPT.Deck,
  p: PPTThemePalette,
) {
  addRect(pptx, slide, 0, 0, 0.34, 7.5, p.primary);
  addRect(pptx, slide, 0.34, 0, 0.08, 7.5, p.accent);
  addRect(pptx, slide, 10.75, 0, 2.58, 7.5, p.soft, p.border);
  addRect(pptx, slide, 11.25, 0.8, 1.58, 1.58, p.primary);
  addText(pptx, slide, 'PRESENTATION', 1.05, 0.72, 5, 0.35, 10, p.primary, true);
  addText(pptx, slide, item.title || deck.title, 1.02, 1.72, 9.7, 1.65, 36, p.text, true);
  addRect(pptx, slide, 1.05, 3.58, 1.25, 0.07, p.accent);
  addText(pptx, slide, item.subtitle || deck.subtitle, 1.05, 3.92, 9.2, 1.05, 17, p.muted);
  const keywords = (item.bullets.length ? item.bullets : deck.keywords).slice(0, 4);
  keywords.forEach((keyword, keywordIndex) => {
    const x = 1.05 + keywordIndex * 2.12;
    addRect(pptx, slide, x, 5.72, 1.86, 0.48, p.surface, p.border);
    addText(pptx, slide, keyword, x + 0.08, 5.83, 1.7, 0.22, 9, p.muted, false, 'center');
  });
  addText(pptx, slide, deck.title, 1.05, 6.68, 8.8, 0.28, 9, p.muted);
}

function drawAgenda(
  pptx: PptxInstance,
  slide: PptxSlide,
  item: Api.PPT.Slide,
  deck: Api.PPT.Deck,
  index: number,
  p: PPTThemePalette,
) {
  drawHeader(pptx, slide, item, deck, index, p);
  const bullets = fallbackBullets(item);
  const columns = bullets.length > 2 ? 2 : 1;
  const rows = Math.ceil(bullets.length / columns);
  const cardWidth = columns === 2 ? 5.8 : 11.3;
  bullets.forEach((bullet, bulletIndex) => {
    const column = bulletIndex % columns;
    const row = Math.floor(bulletIndex / columns);
    const x = 0.75 + column * (cardWidth + 0.23);
    const y = 1.72 + row * Math.min(1.03, 4.8 / Math.max(rows, 1));
    addRect(pptx, slide, x, y, cardWidth, 0.78, p.surface, p.border);
    addRect(pptx, slide, x, y, 0.08, 0.78, bulletIndex % 2 ? p.secondary : p.primary);
    addText(
      pptx,
      slide,
      String(bulletIndex + 1).padStart(2, '0'),
      x + 0.25,
      y + 0.2,
      0.55,
      0.28,
      12,
      p.primary,
      true,
    );
    addText(pptx, slide, bullet, x + 0.85, y + 0.17, cardWidth - 1.05, 0.34, 14, p.text, true);
  });
  drawFooter(pptx, slide, deck, index, p);
}

function drawSection(
  pptx: PptxInstance,
  slide: PptxSlide,
  item: Api.PPT.Slide,
  deck: Api.PPT.Deck,
  index: number,
  p: PPTThemePalette,
) {
  addRect(pptx, slide, 0, 0, 13.333, 7.5, p.primary);
  addRect(pptx, slide, 9.85, 0, 3.483, 7.5, withAlphaColor(p, 0.15), p.primary);
  addText(
    pptx,
    slide,
    String(index + 1).padStart(2, '0'),
    0.92,
    1.46,
    2.1,
    1.2,
    56,
    p.onPrimary,
    true,
  );
  addRect(pptx, slide, 1.0, 2.92, 1.25, 0.08, p.accent);
  addText(pptx, slide, item.title, 1.0, 3.25, 10.8, 1.2, 31, p.onPrimary, true);
  addText(pptx, slide, item.subtitle || deck.title, 1.0, 4.74, 10.2, 0.75, 15, p.onPrimary);
  addText(pptx, slide, deck.title, 0.98, 6.76, 8.5, 0.25, 9, p.onPrimary);
}

function drawContent(
  pptx: PptxInstance,
  slide: PptxSlide,
  item: Api.PPT.Slide,
  deck: Api.PPT.Deck,
  index: number,
  p: PPTThemePalette,
  dark: boolean,
) {
  drawHeader(pptx, slide, item, deck, index, p);
  const bullets = fallbackBullets(item);
  const count = Math.min(bullets.length, 6);
  const rowHeight = Math.min(0.82, 4.78 / Math.max(count, 1));
  bullets.slice(0, count).forEach((bullet, bulletIndex) => {
    const y = 1.66 + bulletIndex * rowHeight;
    addRect(pptx, slide, 0.76, y + 0.09, 0.42, 0.42, bulletIndex % 2 ? p.secondary : p.primary);
    addText(
      pptx,
      slide,
      String(bulletIndex + 1),
      0.76,
      y + 0.17,
      0.42,
      0.2,
      10,
      p.onPrimary,
      true,
      'center',
    );
    addText(pptx, slide, bullet, 1.42, y + 0.02, 10.95, rowHeight - 0.12, 15, p.text, bulletIndex === 0);
    if (bulletIndex < count - 1) {
      addRect(pptx, slide, 0.78, y + rowHeight - 0.04, 11.55, 0.008, dark ? p.border : p.border);
    }
  });
  drawFooter(pptx, slide, deck, index, p);
}

function drawCards(
  pptx: PptxInstance,
  slide: PptxSlide,
  item: Api.PPT.Slide,
  deck: Api.PPT.Deck,
  index: number,
  p: PPTThemePalette,
  metrics: boolean,
) {
  drawHeader(pptx, slide, item, deck, index, p);
  const items = fallbackItems(item);
  const columns = items.length <= 2 ? items.length || 1 : items.length === 4 ? 2 : 3;
  const rows = Math.ceil(items.length / columns);
  const gap = 0.22;
  const cardWidth = (11.75 - gap * (columns - 1)) / columns;
  const cardHeight = Math.min(2.2, (4.65 - gap * (rows - 1)) / Math.max(rows, 1));
  items.slice(0, 6).forEach((entry, itemIndex) => {
    const col = itemIndex % columns;
    const row = Math.floor(itemIndex / columns);
    const x = 0.78 + col * (cardWidth + gap);
    const y = 1.65 + row * (cardHeight + gap);
    addRect(pptx, slide, x, y, cardWidth, cardHeight, p.surface, p.border);
    addRect(pptx, slide, x, y, cardWidth, 0.07, itemIndex % 2 ? p.secondary : p.primary);
    if (metrics) {
      addText(pptx, slide, entry.value || '—', x + 0.24, y + 0.28, cardWidth - 0.48, 0.68, 29, p.primary, true);
      addText(pptx, slide, entry.title, x + 0.24, y + 1.06, cardWidth - 0.48, 0.34, 14, p.text, true);
      addText(pptx, slide, entry.description, x + 0.24, y + 1.42, cardWidth - 0.48, Math.max(0.36, cardHeight - 1.5), 10, p.muted);
    } else {
      addText(pptx, slide, String(itemIndex + 1).padStart(2, '0'), x + 0.24, y + 0.25, 0.6, 0.3, 11, p.primary, true);
      addText(pptx, slide, entry.title, x + 0.24, y + 0.68, cardWidth - 0.48, 0.48, 16, p.text, true);
      addText(pptx, slide, entry.description, x + 0.24, y + 1.24, cardWidth - 0.48, Math.max(0.5, cardHeight - 1.36), 11, p.muted);
    }
  });
  drawFooter(pptx, slide, deck, index, p);
}

function drawTimeline(
  pptx: PptxInstance,
  slide: PptxSlide,
  item: Api.PPT.Slide,
  deck: Api.PPT.Deck,
  index: number,
  p: PPTThemePalette,
) {
  drawHeader(pptx, slide, item, deck, index, p);
  const items = fallbackItems(item).slice(0, 5);
  const count = Math.max(items.length, 1);
  const gap = count > 3 ? 0.2 : 0.35;
  const cardWidth = (11.7 - gap * (count - 1)) / count;
  addRect(pptx, slide, 0.95, 3.01, 11.25, 0.05, p.border);
  items.forEach((entry, itemIndex) => {
    const x = 0.82 + itemIndex * (cardWidth + gap);
    addRect(pptx, slide, x + cardWidth / 2 - 0.23, 2.82, 0.46, 0.46, itemIndex % 2 ? p.secondary : p.primary);
    addText(
      pptx,
      slide,
      entry.value || String(itemIndex + 1),
      x,
      1.72,
      cardWidth,
      0.42,
      16,
      p.primary,
      true,
      'center',
    );
    addRect(pptx, slide, x, 3.78, cardWidth, 2.14, p.surface, p.border);
    addText(pptx, slide, entry.title, x + 0.18, 4.04, cardWidth - 0.36, 0.48, 14, p.text, true, 'center');
    addText(pptx, slide, entry.description, x + 0.18, 4.62, cardWidth - 0.36, 1.02, 10, p.muted, false, 'center');
  });
  drawFooter(pptx, slide, deck, index, p);
}

function drawQuote(
  pptx: PptxInstance,
  slide: PptxSlide,
  item: Api.PPT.Slide,
  deck: Api.PPT.Deck,
  index: number,
  p: PPTThemePalette,
) {
  addRect(pptx, slide, 0, 0, 0.28, 7.5, p.primary);
  addText(pptx, slide, '“', 6.08, 0.68, 1.2, 1.1, 64, p.primary, true, 'center');
  addText(pptx, slide, item.title, 1.35, 2.08, 10.65, 1.85, 27, p.text, true, 'center', 'middle');
  addRect(pptx, slide, 5.95, 4.32, 1.4, 0.07, p.accent);
  addText(pptx, slide, item.subtitle, 2.1, 4.72, 9.1, 0.76, 15, p.muted, false, 'center');
  addText(pptx, slide, `${deck.title} · ${index + 1}`, 0.78, 6.82, 5.5, 0.24, 9, p.muted);
}

function drawClosing(
  pptx: PptxInstance,
  slide: PptxSlide,
  item: Api.PPT.Slide,
  deck: Api.PPT.Deck,
  p: PPTThemePalette,
) {
  addRect(pptx, slide, 0, 0, 13.333, 7.5, p.primary);
  addRect(pptx, slide, 6.18, 1.0, 0.96, 0.08, p.accent);
  addText(pptx, slide, item.title || '谢谢聆听', 1.55, 2.02, 10.2, 1.35, 38, p.onPrimary, true, 'center');
  addText(pptx, slide, item.subtitle || deck.title, 2.1, 3.72, 9.1, 0.78, 17, p.onPrimary, false, 'center');
  addText(pptx, slide, 'THANK YOU', 4.45, 5.62, 4.4, 0.32, 11, p.onPrimary, true, 'center');
}

function drawHeader(
  _pptx: PptxInstance,
  slide: PptxSlide,
  item: Api.PPT.Slide,
  deck: Api.PPT.Deck,
  index: number,
  p: PPTThemePalette,
) {
  addText(_pptx, slide, deck.title.toUpperCase(), 0.78, 0.28, 6.6, 0.24, 8, p.primary, true);
  addText(_pptx, slide, item.title, 0.76, 0.63, 11.75, 0.65, 25, p.text, true);
  addRect(_pptx, slide, 0.78, 1.36, 0.78, 0.055, p.accent);
  if (item.subtitle) {
    addText(_pptx, slide, item.subtitle, 7.1, 0.78, 5.4, 0.42, 10, p.muted, false, 'right');
  }
  addText(_pptx, slide, String(index + 1).padStart(2, '0'), 12.1, 0.28, 0.42, 0.24, 9, p.muted, true, 'right');
}

function drawFooter(
  pptx: PptxInstance,
  slide: PptxSlide,
  deck: Api.PPT.Deck,
  index: number,
  p: PPTThemePalette,
) {
  addRect(pptx, slide, 0.78, 6.92, 11.75, 0.012, p.border);
  addText(pptx, slide, deck.title, 0.78, 7.03, 7.2, 0.2, 8, p.muted);
  addText(pptx, slide, String(index + 1).padStart(2, '0'), 11.65, 7.03, 0.86, 0.2, 8, p.muted, true, 'right');
}

function addRect(
  pptx: PptxInstance,
  slide: PptxSlide,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  border?: string,
) {
  slide.addShape(pptx.ShapeType.rect, {
    x,
    y,
    w,
    h,
    fill: { color: color(fill) },
    line: border ? { color: color(border), width: 0.6 } : { color: color(fill), transparency: 100 },
  });
}

function addText(
  _pptx: PptxInstance,
  slide: PptxSlide,
  text: string,
  x: number,
  y: number,
  w: number,
  h: number,
  fontSize: number,
  fill: string,
  bold = false,
  align: 'left' | 'center' | 'right' = 'left',
  valign: 'top' | 'middle' | 'bottom' = 'top',
) {
  slide.addText(text || '', {
    x,
    y,
    w,
    h,
    fontFace: FONT,
    fontSize,
    bold,
    color: color(fill),
    align,
    valign,
    margin: 0,
    breakLine: false,
    fit: 'shrink',
  });
}

function fallbackBullets(item: Api.PPT.Slide) {
  const values = item.bullets.filter((value) => value.trim());
  if (values.length) return values;
  return item.items
    .map((entry) => [entry.title, entry.description].filter(Boolean).join('：'))
    .filter(Boolean);
}

function fallbackItems(item: Api.PPT.Slide): Api.PPT.SlideItem[] {
  if (item.items.length) return item.items;
  return item.bullets.map((bullet, index) => ({
    title: bullet,
    description: '',
    value: String(index + 1).padStart(2, '0'),
  }));
}

function color(value: string) {
  return value.replace('#', '').slice(0, 6).toUpperCase();
}

function withAlphaColor(p: PPTThemePalette, ratio: number) {
  const base = color(p.primary);
  const target = color(p.bg);
  const mix = (offset: number) =>
    Math.round(
      parseInt(base.slice(offset, offset + 2), 16) * (1 - ratio) +
        parseInt(target.slice(offset, offset + 2), 16) * ratio,
    )
      .toString(16)
      .padStart(2, '0');
  return `${mix(0)}${mix(2)}${mix(4)}`.toUpperCase();
}

function safeFileName(value: string) {
  return (
    value
      .trim()
      .replace(/[\\/:*?"<>|]/g, '-')
      .replace(/\s+/g, ' ')
      .slice(0, 80) || 'AI 生成演示'
  );
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
    anchor.remove();
  }, 1500);
}
