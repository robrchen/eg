import type { ArtFn } from './types';
import { el, rect, text, bevel } from './svg';
import { boxTerm, screw, led } from './parts';
import { TBL_BLANKS, tblX } from '../../library/ats';

/**
 * 16P 有編號引接端子台（第七題 TB1／TB2）：一排給考生接線、一排壓考場引線（已配妥），
 * 兩排之間一條白色號碼條，端子層把編號印在上面。
 * flip：引線那排在上（ATS 盤的 TB2，引線往上進導線管）。
 */
export const drawTBL: ArtFn = (g, d, c) => {
  const { w, h, def } = c;
  const flip = !!c.flip;
  const leadY = flip ? 10 : h - 10, userY = flip ? h - 10 : 10;
  g.appendChild(rect(1.4, 2, w, h, 2, 'drop'));
  g.appendChild(rect(0, 0, w, h, 2, 'shell-dark ' + c.bodyCls));
  g.appendChild(text(w + 3, h / 2 + 2, c.label, 5.5, 'device-label', 'start'));
  const cell = (x: number) => {
    g.appendChild(rect(x - 7.4, 2, 14.8, h - 4, 1.2, 'tb-cell'));
    bevel(g, x - 7.4, 2, 14.8, h - 4, 1.2, .4);
    g.appendChild(rect(x - 6.6, h / 2 - 3.5, 13.2, 7, .8, 'tbl-strip'));
    boxTerm(g, x, userY, 7.6);
    boxTerm(g, x, leadY, 7.6);
  };
  // 空格：兩排都是空螺絲
  for (const i of TBL_BLANKS) {
    const x = tblX(i);
    cell(x);
    screw(g, x, userY, 2.7); screw(g, x, leadY, 2.7);
  }
  for (const t of def.terminals) {
    const x = c.tx(t);
    cell(x);
    screw(g, x, leadY, 2.9);
    g.appendChild(el('path', { d: `M${x},${leadY} L${x},${flip ? -5 : h + 5}` }, 'prewire'));
    c.anchor(`${d.id}.${t.id}`, x, leadY);
  }
};

/**
 * 自動切換開關 ATS：金屬底板上左右兩組開關（常用側 A／備用側 B），中間是切換馬達與位置指示窗，
 * 下緣一排端子台（LSA、TM、LSB，引線已配至 TB2）。
 * 鉤子：[data-ats-pos]（指示窗裡的滑塊，setSim 平移）、[data-ats-led]（A／B 側燈）、[data-ats-text]、[data-ats-motor]。
 */
export const drawAts: ArtFn = (g, d, c) => {
  const { w, h, def } = c;
  g.appendChild(rect(1.8, 2.4, w, h, 3, 'drop'));
  g.appendChild(rect(0, 0, w, h, 3, 'shell-light ' + c.bodyCls));
  bevel(g, 0, 0, w, h, 3, .6);
  // 兩組開關本體
  const block = (x: number, name: string, side: 'A' | 'B') => {
    g.appendChild(rect(x + 1.4, 12, 106, 92, 2.4, 'drop'));
    g.appendChild(rect(x, 10, 106, 92, 2.4, 'shell-black'));
    bevel(g, x, 10, 106, 92, 2.4, .5);
    for (let i = 0; i < 3; i++) {
      const px = x + 9 + i * 30;
      g.appendChild(rect(px, 14, 28, 84, 1.8, 'nfb-pole2'));
      bevel(g, px, 14, 28, 84, 1.8, .4);
      boxTerm(g, px + 14, 24, 9); screw(g, px + 14, 24, 3.2);
      boxTerm(g, px + 14, 88, 9); screw(g, px + 14, 88, 3.2);
    }
    g.appendChild(rect(x + 8, 44, 90, 24, 2.4, 'nfb-slot'));
    g.appendChild(text(x + 53, 54, name, 6, 'nfb-brand'));
    g.appendChild(text(x + 53, 62.5, side === 'A' ? '常用電源 → 負載' : '備用電源 → 負載', 3.2, 'print on-dark'));
    led(g, x + 14, 56, 2.4, side === 'A' ? 'led-green' : 'led-red', { 'data-ats-led': side });
  };
  block(12, '常用側 A', 'A');
  block(w - 118, '備用側 B', 'B');
  // 機械連動桿（兩組開關之間）
  g.appendChild(rect(118, 52, w - 236, 8, 2, 'shell-mid'));
  // 切換馬達
  g.appendChild(rect(141.4, 12, 70, 50, 3, 'drop'));
  g.appendChild(rect(140, 10, 70, 50, 3, 'shell-mid'));
  bevel(g, 140, 10, 70, 50, 3, .5);
  g.appendChild(el('circle', { cx: 175.8, cy: 36, r: 17 }, 'screw-shade'));
  g.appendChild(el('circle', { cx: 175, cy: 35, r: 17 }, 'chrome'));
  g.appendChild(el('circle', { cx: 175, cy: 35, r: 12.5, fill: '#2a2e34', 'data-ats-motor': d.id }, 'ats-motor'));
  g.appendChild(text(175, 37.8, 'TM', 7, 'nfb-brand'));
  // 位置指示窗：滑塊在左＝常用側、在右＝備用側
  g.appendChild(rect(132, 70, 86, 20, 2.4, 'ats-window'));
  g.appendChild(el('rect', { x: 135, y: 73, width: 24, height: 14, rx: 1.6, fill: '#2ecc71', 'data-ats-pos': d.id }, 'ats-slider'));
  g.appendChild(rect(132.6, 70.6, 84.8, 5, 2, 'gloss'));
  g.appendChild(text(175, 99, '常用側', 4.6, 'device-label')).setAttribute('data-ats-text', d.id);
  g.appendChild(text(175, 107, c.label + '　自動切換開關 3P 600V 100A', 2.8, 'print faint'));
  // 下緣端子台（LSA、TM、LSB）
  const xs = def.terminals.map(t => c.tx(t));
  const x0 = Math.min(...xs) - 14, x1 = Math.max(...xs) + 14;
  g.appendChild(rect(x0 + 1.2, 117.6, x1 - x0, 24, 1.6, 'drop'));
  g.appendChild(rect(x0, 116, x1 - x0, 24, 1.6, 'shell-dark'));
  for (const t of def.terminals) {
    const x = c.tx(t);
    g.appendChild(rect(x - 8, 117.4, 16, 21.2, 1, 'tb-cell'));
    bevel(g, x - 8, 117.4, 16, 21.2, 1, .35);
    boxTerm(g, x, t.y, 7);
  }
};
