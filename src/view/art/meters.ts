import type { ArtFn, ArtCtx } from './types';
import type { TerminalDef } from '../../model/types';
import { el, rect, text, bevel } from './svg';
import { boxTerm, screw } from './parts';
import { preSource } from '../../model/preWired';
import { ROLE_COLOR } from '../../library';
import { SEL_POS } from '../../library/meters';
import { drawFuse } from './fuse';
import { TB2_LOW } from './terminalBlocks';

/**
 * 第八題的器具外觀：比壓器、比流器、瓦時計／乏時計、指針式電表（伏特計、安培計、功因計）、切換開關，
 * 以及本題才有的端子台（直立引接端子台、3P 主電路端子台、負載端子台）。
 * 本體端子都已由考場引接到端子台，所以螺絲在這裡畫（僅顯示）；可接線的端子（比流器 K／L、端子台）由 panel 的端子層畫。
 * 鉤子：[data-needle]（指針，setSim 轉）、[data-meter]（數字讀值）、[data-disc]／[data-reg]（瓦時計圓盤記號與計量器）、
 *       .pb-cap[data-cap] 裡的 [data-sel]（切換開關旋鈕）、[data-selmark]（檔位字）、[data-ptled]（比壓器激磁）。
 */

/** 已引接的本體端子：箱型端子＋螺絲＋端子名（印在螺絲上方或下方） */
function leadTerm(g: Element, c: ArtCtx, t: TerminalDef, labelDy: number, size = 3.2, cls = 'print on-dark'): void {
  const x = c.tx(t);
  boxTerm(g, x, t.y, 6.4);
  screw(g, x, t.y, 2.3);
  if (t.label) g.appendChild(text(x, t.y + labelDy, t.label, size, cls));
}

/* ================= 比壓器、比流器 ================= */

/** 比壓器（模鑄式）：上方端子排（一次側 220V／0V、二次側 110V／0V），紅褐色環氧樹脂本體，銘牌，下方外殼接地螺絲 */
export const drawPT: ArtFn = (g, d, c) => {
  const { w, h, def } = c;
  g.appendChild(rect(1.4, 2, w, h, 2, 'drop'));
  g.appendChild(rect(0, 12, w, h - 12, 2.5, 'epoxy ' + c.bodyCls));
  g.appendChild(rect(0, 12, w, 16, 2.5, 'gloss'));
  bevel(g, 0, 12, w, h - 12, 2.5, .5);
  // 端子排（黑色絕緣座）
  g.appendChild(rect(2, 0, w - 4, 15, 1.4, 'shell-black'));
  bevel(g, 2, 0, w - 4, 15, 1.4, .4);
  for (const t of def.terminals) {
    if (t.id === 'G') continue;
    leadTerm(g, c, t, 11.4, 3, 'print on-epoxy');
  }
  const sx = (a: string, b: string) => (c.tx(def.terminals.find(t => t.id === a)!) + c.tx(def.terminals.find(t => t.id === b)!)) / 2;
  g.appendChild(text(sx('U', 'V'), 24.6, '一次側', 2.8, 'print on-epoxy faint2'));
  g.appendChild(text(sx('u', 'v'), 24.6, '二次側', 2.8, 'print on-epoxy faint2'));
  // 銘牌
  g.appendChild(rect(9, 28, w - 18, 17, 1, 'plate'));
  g.appendChild(text(w / 2, 35.4, c.label, 6, 'device-label'));
  g.appendChild(text(w / 2, 41.6, 'PT 220/110V 100VA', 2.9, 'print'));
  // 激磁指示（實物沒有，方便看出哪一只有電）
  g.appendChild(el('circle', { cx: w - 7, cy: h - 7, r: 1.6, 'data-ptled': d.id }, 'led led-orange'));
  const G = def.terminals.find(t => t.id === 'G')!;
  screw(g, c.tx(G), G.y - 2, 2.2);
  g.appendChild(text(c.tx(G) + 5, G.y - .8, '⏚', 4, 'tb2-g', 'start'));
};

/** 貫穿式比流器：主線路由上方 K 穿入、下方 L 穿出；右側小端子座是二次側 k、ℓ 與外殼接地（已引接） */
export const drawCT: ArtFn = (g, _d, c) => {
  const { h, def } = c;
  const K = def.terminals.find(t => t.id === 'K')!, L = def.terminals.find(t => t.id === 'L')!;
  const kx = c.tx(K);
  const side = c.tx(def.terminals.find(t => t.id === 'k')!);
  const bw = 46, bx = kx - bw / 2;
  g.appendChild(rect(bx + 1.4, 13, bw, h - 22, 3, 'drop'));
  // 穿線套管（上下）
  g.appendChild(rect(kx - 6.5, 1, 13, h - 2, 2.5, 'shell-black'));
  boxTerm(g, kx, K.y, 9); boxTerm(g, kx, L.y, 9);
  // 環形鐵心外殼（側面看是一塊）
  g.appendChild(rect(bx, 11, bw, h - 22, 3.5, 'shell-dark ' + c.bodyCls));
  g.appendChild(rect(bx, 11, bw, 9, 3.5, 'gloss'));
  bevel(g, bx, 11, bw, h - 22, 3.5, .5);
  g.appendChild(rect(bx + 5, 15.5, bw - 10, h - 31, 1, 'plate'));
  g.appendChild(text(kx, 24.6, c.label, 5.6, 'device-label'));
  g.appendChild(text(kx, 30.2, '50/5A 15VA', 2.8, 'print'));
  // 二次側端子座
  const s0 = side > kx ? bx + bw - 1 : side - 7, s1 = side > kx ? side + 7 : bx + 1;
  g.appendChild(rect(s0, 6, s1 - s0, h - 12, 1.4, 'shell-black'));
  for (const t of def.terminals) {
    if (t.id === 'K' || t.id === 'L') continue;
    const x = c.tx(t);
    boxTerm(g, x, t.y, 6); screw(g, x, t.y, 2.1);
    g.appendChild(text(x + (side > kx ? -5.6 : 5.6), t.y + 1.2, t.id === 'G' ? '⏚' : t.label, 3.2, t.id === 'G' ? 'tb2-g' : 'print on-dark', side > kx ? 'end' : 'start'));
  }
};

/* ================= 電表 ================= */

/** 瓦時計／乏時計（方形盤面型，墊高裝在器具板上）：計量器、轉動的圓盤、銘牌，下方端子排 P1 P2 P3 1S 1L 3S 3L */
export const drawWH: ArtFn = (g, d, c) => {
  const { w, h, def } = c;
  const bh = h - 18;
  g.appendChild(rect(1.6, 2.2, w, h, 2.5, 'drop'));
  g.appendChild(rect(0, 0, w, h, 2.5, 'shell-black ' + c.bodyCls));
  bevel(g, 0, 0, w, h, 2.5, .5);
  // 盤面（玻璃罩內的白色面板）
  g.appendChild(rect(4, 4, w - 8, bh - 4, 1.6, 'plate'));
  g.appendChild(text(15, 13.5, c.label, d.kind === 'VARH' ? 5 : 6.4, 'device-label'));
  g.appendChild(text(w - 26, 10.4, d.kind === 'WH' ? '瓦時計 kWh' : '乏時計 kvarh', 3, 'print'));
  g.appendChild(text(w - 26, 14.6, '3φ3W 110V 5A', 2.6, 'print faint2'));
  // 計量器（滾輪數字）
  g.appendChild(rect(28, 18, w - 56, 10.5, .8, 'glass'));
  const reg = text(w / 2, 26, '00000.0', 6.6, 'meter-reg'); reg.setAttribute('data-reg', d.id); g.appendChild(reg);
  // 圓盤（從側面看是一條細縫，盤緣的黑色記號轉過來）
  g.appendChild(rect(14, 33.5, w - 28, 5.6, 2.8, 'disc-slot'));
  g.appendChild(rect(15, 35.2, w - 30, 2.2, 1.1, 'disc'));
  g.appendChild(rect(w / 2 - 3, 35.2, 6, 2.2, .6, 'disc-mark', { 'data-disc': d.id }));
  // 目前讀值（實物沒有；方便對照）
  const rd = text(w / 2, 48.5, '', 5, 'meter-read'); rd.setAttribute('data-meter', d.id); g.appendChild(rd);
  g.appendChild(rect(4, 4, w - 8, 8, 1.6, 'gloss'));
  // 端子排
  for (const t of def.terminals) leadTerm(g, c, t, -4.6, 3);
};

/** 指針式電表的刻度：值域 [lo, hi] 對應 ±45°，majors 為要標數字的刻度 */
interface Scale { ticks: number; labels: [number, string][]; unit: string; sub: string }
const SCALES: Record<string, Scale> = {
  VM: { ticks: 6, labels: [[0, '0'], [1 / 3, '100'], [2 / 3, '200'], [1, '300']], unit: 'V', sub: 'AC 0–300V' },
  AM: { ticks: 5, labels: [[0, '0'], [.2, '10'], [.4, '20'], [.6, '30'], [.8, '40'], [1, '50']], unit: 'A', sub: 'AC 0–50A' },
  PFM: { ticks: 10, labels: [[0, '.5'], [.25, ''], [.5, '1'], [.75, ''], [1, '.5']], unit: 'cosφ', sub: 'LEAD　　LAG' },
};
/** 指針樞軸（器具內座標）與針長 */
export const NEEDLE = { cx: 35, cy: 44, len: 29, span: 45 };

/** 方形嵌入式電表（伏特計、安培計、功因計）：黑框、白色盤面、弧形刻度、指針；下方是背面端子（已引接） */
export const drawPanelMeter: ArtFn = (g, d, c) => {
  const { w, def } = c;
  const fh = 56, sc = SCALES[d.kind];
  const { cx, cy, len, span } = NEEDLE;
  g.appendChild(rect(1.6, 2.2, w, fh, 2.5, 'drop'));
  g.appendChild(rect(0, 0, w, fh, 2.5, 'shell-black ' + c.bodyCls));
  bevel(g, 0, 0, w, fh, 2.5, .5);
  g.appendChild(rect(3.5, 3.5, w - 7, fh - 7, 1.4, 'plate'));
  const pt = (frac: number, r: number): [number, number] => {
    const a = (-span + 2 * span * frac) * Math.PI / 180;
    return [cx + Math.sin(a) * r, cy - Math.cos(a) * r];
  };
  // 刻度弧與刻度線
  const [ax, ay] = pt(0, len), [bx, by] = pt(1, len);
  g.appendChild(el('path', { d: `M${ax},${ay} A${len},${len} 0 0 1 ${bx},${by}` }, 'meter-arc'));
  for (let i = 0; i <= sc.ticks * 2; i++) {
    const f = i / (sc.ticks * 2), major = i % 2 === 0;
    const [x1, y1] = pt(f, len), [x2, y2] = pt(f, len + (major ? 2.6 : 1.4));
    g.appendChild(el('line', { x1, y1, x2, y2 }, major ? 'meter-tick major' : 'meter-tick'));
  }
  for (const [f, s] of sc.labels) { if (!s) continue; const [x, y] = pt(f, len + 5.6); g.appendChild(text(x, y + 1.2, s, 3.4, 'print')); }
  g.appendChild(text(cx, cy - 9, sc.unit, d.kind === 'PFM' ? 4.6 : 6.4, 'device-label'));
  g.appendChild(text(cx, cy - 15.4, sc.sub, 2.5, 'print faint2'));
  // 指針（setSim 以 transform 轉動）與樞軸蓋
  const nd = el('line', { x1: cx, y1: cy + 3, x2: cx, y2: cy - len - 1.4, 'data-needle': d.id, transform: `rotate(${d.kind === 'PFM' ? 0 : -span} ${cx} ${cy})` }, 'meter-needle');
  g.appendChild(nd);
  g.appendChild(rect(cx - 13, cy - 2.6, 26, 11, 1.2, 'meter-cover'));
  const rd = text(cx, cy + 5.6, '', 4.6, 'meter-read on-dark'); rd.setAttribute('data-meter', d.id); g.appendChild(rd);
  g.appendChild(rect(3.5, 3.5, w - 7, 9, 1.4, 'gloss'));
  // 背面端子（已引接到端子台）
  const xs = def.terminals.map(t => c.tx(t));
  g.appendChild(rect(Math.min(...xs) - 7, fh + 1.5, Math.max(...xs) - Math.min(...xs) + 14, 12.5, 1.2, 'shell-dark'));
  for (const t of def.terminals) leadTerm(g, c, t, -4.4, 2.9);
};

/* ================= 切換開關 ================= */

/** 旋鈕各檔位的角度（0＝正上方，順時針為正） */
export const SEL_ANGLE = [-66, -22, 22, 66];

/** 伏特計／安培計用切換開關（凸輪開關）：方形面板、四個檔位字、黑色旋鈕；點旋鈕換檔 */
export const drawSelector: ArtFn = (g, d, c) => {
  const { w, def } = c;
  const fh = 58, cx = w / 2, cy = 33, r = 12.5;
  const names = SEL_POS[d.kind as 'VS' | 'AS'];
  g.appendChild(rect(1.6, 2.2, w, fh, 2.5, 'drop'));
  g.appendChild(rect(0, 0, w, fh, 2.5, 'shell-black ' + c.bodyCls));
  bevel(g, 0, 0, w, fh, 2.5, .5);
  g.appendChild(rect(3, 3, w - 6, fh - 6, 1.6, 'plate'));
  names.forEach((n, i) => {
    const a = SEL_ANGLE[i] * Math.PI / 180;
    const mk = text(cx + Math.sin(a) * (r + 9.5), cy - Math.cos(a) * (r + 9.5) + 1.6, n, 4, 'print sel-mark');
    mk.setAttribute('data-selmark', String(i));
    g.appendChild(mk);
    g.appendChild(el('line', { x1: cx + Math.sin(a) * (r + 1.6), y1: cy - Math.cos(a) * (r + 1.6), x2: cx + Math.sin(a) * (r + 4), y2: cy - Math.cos(a) * (r + 4) }, 'meter-tick major'));
  });
  g.appendChild(text(cx, fh - 5.4, c.label, 5, 'device-label'));
  g.appendChild(el('circle', { cx, cy, r: r + 1.2 }, 'chrome'));
  // 旋鈕：外層 .pb-cap 給點擊與按下縮放（CSS），內層 [data-sel] 由 setSim 轉到目前檔位
  const cap = el('g', { 'data-cap': d.id }, 'pb-cap sel-knob');
  cap.appendChild(el('circle', { cx: cx + .7, cy: cy + 1, r }, 'screw-shade'));
  cap.appendChild(el('circle', { cx, cy, r }, 'shell-black'));
  const rot = el('g', { 'data-sel': d.id, transform: `rotate(${SEL_ANGLE[0]} ${cx} ${cy})` });
  rot.appendChild(rect(cx - 3.2, cy - r - 1.4, 6.4, r * 2 + 2.8, 3, 'sel-handle'));
  rot.appendChild(rect(cx - .7, cy - r - .4, 1.4, 6.4, .7, 'sel-pointer'));
  cap.appendChild(rot);
  cap.appendChild(el('circle', { cx, cy, r }, 'dome'));
  cap.appendChild(el('title')).textContent = `${d.kind === 'VS' ? '伏特計' : '安培計'}切換開關：通電測試點一下換下一檔（${names.join(' → ')}）`;
  g.appendChild(cap);
  // 背面端子（已引接到端子台）
  const xs = def.terminals.map(t => c.tx(t));
  g.appendChild(rect(Math.min(...xs) - 7, fh + 5.5, Math.max(...xs) - Math.min(...xs) + 14, 12.5, 1.2, 'shell-dark'));
  for (const t of def.terminals) leadTerm(g, c, t, -4.4, 2.9);
};

/** 栓型保險絲（上下端子已引接）：外觀同 D-F，螺絲在這裡畫，名稱標在上方 */
export const drawFuseLead: ArtFn = (g, d, c) => {
  drawFuse(g, d, c);
  for (const t of c.def.terminals) screw(g, c.tx(t), t.y, 2.3);
  g.appendChild(text(c.w / 2, c.h + 5, c.label, 4, 'device-sub'));
};

/* ================= 端子台 ================= */

/** 直立引接端子台（TB6）：靠器具那一欄壓考場的引接線（僅顯示），另一欄朝線槽給考生；每格引接自哪裡標在外側 */
export const drawTBMV: ArtFn = (g, d, c) => {
  const { w, h, def } = c;
  g.appendChild(rect(1.2, 1.6, w, h, 1.5, 'drop'));
  g.appendChild(rect(0, 0, w, h, 1.5, 'shell-dark ' + c.bodyCls));
  g.appendChild(text(w / 2, -3.2, c.label, 4.2, 'device-sub'));
  const pitch = def.terminals.length > 1 ? Math.abs(def.terminals[1].y - def.terminals[0].y) : 14;
  const ch = Math.min(12.4, pitch - .8);
  for (const t of def.terminals) {
    const tid = `${d.id}.${t.id}`;
    if (c.spares.has(tid)) continue;
    const ux = c.tx(t), px = w - ux;
    g.appendChild(rect(1.2, t.y - ch / 2, w - 2.4, ch, 1, 'tb-cell'));
    bevel(g, 1.2, t.y - ch / 2, w - 2.4, ch, 1, .35);
    g.appendChild(rect(Math.min(px, ux), t.y - 1.2, Math.abs(ux - px), 2.4, .3, 'clamp'));
    boxTerm(g, ux, t.y, 7.4);
    boxTerm(g, px, t.y, 6.4); screw(g, px, t.y, 2.3);
    c.anchor(tid, px, t.y);
    const src = preSource(c.q, tid);
    if (src) {
      const left = px < ux;
      const mk = text(left ? -2 : w + 2, t.y + 1.6, src.label, 4.4, 'tb-mark', left ? 'end' : 'start');
      mk.setAttribute('fill', ROLE_COLOR[src.role]);
      g.appendChild(mk);
    }
  }
};

/** 3P 主電路端子台（TB1，NFB 負載側）：上排壓 NFB 引過來的線（僅顯示），下排由考生接主線路 */
export const drawTB3P: ArtFn = (g, d, c) => {
  const { w, h, def } = c;
  g.appendChild(rect(1.4, 2, w, h, 2, 'drop'));
  g.appendChild(rect(0, 0, w, h, 2, 'shell-dark ' + c.bodyCls));
  for (const t of def.terminals) {
    const x = c.tx(t);
    g.appendChild(rect(x - 11, 3, 22, h - 6, 1.4, 'tb-cell'));
    bevel(g, x - 11, 3, 22, h - 6, 1.4, .4);
    g.appendChild(rect(x - 1.6, 12, 3.2, t.y - 12, .4, 'clamp'));
    boxTerm(g, x, 12, 8.4); screw(g, x, 12, 3);
    boxTerm(g, x, t.y, 8.4);
    c.anchor(`${d.id}.${t.id}`, x, 12);
  }
  const lb = text(5.5, h / 2, c.label, 5, 'device-label on-dark');
  lb.setAttribute('transform', `rotate(-90 5.5 ${h / 2})`);
  lb.setAttribute('dominant-baseline', 'middle');
  g.appendChild(lb);
};

/** 負載端子台（TB2）：上排由考生接主線路與外殼接地，下排已引到下方的模擬負載 */
export const drawTBLoad: ArtFn = (g, d, c) => {
  const { w, h, def } = c;
  const xs = def.terminals.map(t => c.tx(t));
  const lx = Math.min(...xs) - 12, lw = Math.max(...xs) - Math.min(...xs) + 24, ly = h + 16, lh = 26;
  // 模擬負載（箱體）與引線
  for (const t of def.terminals) {
    const x = c.tx(t);
    g.appendChild(el('path', { d: `M${x},${TB2_LOW} L${x},${ly}` }, t.role === 'ground' ? 'motorlead ground' : 'motorlead'));
  }
  g.appendChild(rect(lx, ly, lw, lh, 2.5, 'motor-box'));
  g.appendChild(text(lx + lw / 2, ly + 11, 'LOAD', 7, 'motor-text'));
  g.appendChild(text(lx + lw / 2, ly + 19.5, d.desc ?? '負載', 4.2, 'motor-text'));
  g.appendChild(rect(1.4, 2, w, h, 2, 'drop'));
  g.appendChild(rect(0, 0, w, h, 2, 'shell-dark ' + c.bodyCls));
  for (const t of def.terminals) {
    const ux = c.tx(t);
    g.appendChild(rect(ux - 11, 3, 22, h - 6, 1.2, 'tb-cell'));
    bevel(g, ux - 11, 3, 22, h - 6, 1.2, .4);
    g.appendChild(rect(ux - 1.6, t.y, 3.2, TB2_LOW - t.y, .4, 'clamp'));
    boxTerm(g, ux, t.y, 8);
    boxTerm(g, ux, TB2_LOW, 8); screw(g, ux, TB2_LOW, 3);
    g.appendChild(text(ux + 6, (t.y + TB2_LOW) / 2 + 1.6, t.label ?? t.id, 4, t.role === 'ground' ? 'tb2-g' : 'print', 'start'));
  }
  g.appendChild(text(w + 3, h / 2 + 2, c.label, 5, 'device-label', 'start'));
};
