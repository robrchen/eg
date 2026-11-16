import type { ArtFn } from './types';
import { el, rect, text, bevel, hole } from './svg';
import { screw, led, boxTerm } from './parts';

/**
 * 變壓器＋橋式整流器（一組，固定在底板）：上緣一次側兩顆端子（引接至 TB6）、下緣直流輸出兩顆（引接至 TB5），
 * 中間是矽鋼片鐵心與線圈的示意。鉤子：[data-led]（有直流輸出時亮）。
 */
export const drawTrRec: ArtFn = (g, d, c) => {
  const { w, h, def } = c;
  g.appendChild(rect(1.6, 2.2, w, h, 2, 'drop'));
  g.appendChild(rect(0, 0, w, h, 2, 'shell-mid ' + c.bodyCls));
  bevel(g, 0, 0, w, h, 2, .6);
  g.appendChild(rect(3, 1.5, w - 6, 9, 1, 'shell-dark'));
  g.appendChild(rect(3, h - 10.5, w - 6, 9, 1, 'shell-dark'));
  for (const t of def.terminals) { boxTerm(g, c.tx(t), t.y, 6.4); screw(g, c.tx(t), t.y, 2.3); }
  // 鐵心（疊片）與線圈
  g.appendChild(rect(8, 14, w - 16, 22, 1.2, 'relay-face'));
  for (let i = 0; i < 5; i++) g.appendChild(rect(11 + i * 2.2, 16, 1.2, 18, .3, 'clamp'));
  g.appendChild(rect(24, 17, 14, 16, 2, 'copper'));
  g.appendChild(text(w - 16, 23, 'Tr', 5, 'relay-label'));
  g.appendChild(text(w - 16, 30, 'REC', 3.6, 'relay-label'));
  led(g, w - 6, 15.5, 1.3, 'led-green', { 'data-led': d.id });
  g.appendChild(text(w / 2, 13.6, 'AC 220V', 2.2, 'print'));
  g.appendChild(text(w / 2, h - 11.6, '−  DC 24V  +', 2.2, 'print'));
  hole(g, 3.4, h / 2, 1.2); hole(g, w - 3.4, h / 2, 1.2);
};

/**
 * 計數器（操作面板，方形埋入式）：黑色面框、數字窗（[data-cnttext] 目前計數）、設定值（[data-cntset]）、輸出燈（[data-cntled]）。
 * 本體端子由考場引接到 8P 小 TB，本體上不畫。
 */
export const drawCounter: ArtFn = (g, d, c) => {
  const { w, h } = c;
  g.appendChild(rect(1.4, 1.8, w, h, 3, 'drop'));
  g.appendChild(rect(0, 0, w, h, 3, 'shell-black ' + c.bodyCls));
  bevel(g, 0, 0, w, h, 3, .6);
  g.appendChild(rect(6, 6, w - 12, 22, 1.6, 'cnt-window'));
  const t = g.appendChild(text(w / 2, 23, '0', 15, 'cnt-digits'));
  t.setAttribute('data-cnttext', d.id);
  g.appendChild(text(8, 37, 'SET', 3, 'print on-dark', 'start'));
  const st = g.appendChild(text(18, 37.4, '', 5, 'cnt-set', 'start'));
  st.setAttribute('data-cntset', d.id);
  led(g, w - 10, 35.5, 1.6, 'led-red', { 'data-cntled': d.id });
  g.appendChild(text(w - 10, 43, 'OUT', 2.4, 'print on-dark'));
  g.appendChild(text(w / 2, h - 3, c.label, 4.2, 'device-label op-label'));
};

/**
 * 限制開關（柱塞型）：金屬本體上方一支柱塞（.pb-cap.ls-plunger[data-cap]，通電測試按住＝壓下），下緣 c a b 三顆端子（引接至 3P 小 TB）。
 */
export const drawLS: ArtFn = (g, d, c) => {
  const { w, h, def } = c;
  g.appendChild(rect(1.4, 9.8, w, h - 8, 2, 'drop'));
  g.appendChild(rect(0, 8, w, h - 8, 2, 'shell-mid ' + c.bodyCls));
  bevel(g, 0, 8, w, h - 8, 2, .6);
  // 柱塞
  g.appendChild(rect(w / 2 - 6, 5, 12, 5, 1, 'shell-dark'));
  const cap = el('g', { 'data-cap': d.id }, 'pb-cap ls-plunger');
  cap.appendChild(rect(w / 2 - 3.2, 0, 6.4, 8, 1.6, 'clamp-frame'));
  cap.appendChild(rect(w / 2 - 1.6, .8, 1.2, 6, .5, 'edge-hi'));
  cap.appendChild(el('title')).textContent = '限制開關：通電測試按住＝沖頭壓下柱塞';
  g.appendChild(cap);
  g.appendChild(text(w / 2, 20, c.label, 6.5, 'relay-label'));
  g.appendChild(rect(4, h - 15, w - 8, 11, 1, 'shell-dark'));
  for (const t of def.terminals) {
    boxTerm(g, c.tx(t), t.y, 6.4); screw(g, c.tx(t), t.y, 2.3);
    g.appendChild(text(c.tx(t), t.y - 5.4, t.id, 3, 'print'));
  }
};

/**
 * 光電開關（透過型，箱外配線板上）：左投光器、右受光器，中間一道紅外線；有人遮住時畫一個人擋在中間、光束斷掉。
 * 鉤子：.pb-cap.ph-zone[data-cap]（通電測試點一下切換有人／沒人）、g.blocked（由 setSim 切）、[data-led]（動作燈）。
 */
export const drawPhoto: ArtFn = (g, d, c) => {
  const { w, h } = c;
  g.appendChild(rect(1.2, 1.6, w, 12, 2, 'drop'));
  g.appendChild(rect(0, 0, w, 12, 2, 'shell-black ' + c.bodyCls));
  bevel(g, 0, 0, w, 12, 2, .5);
  // 投光器、受光器
  for (const x of [2, w - 14]) { g.appendChild(rect(x, 22, 12, 18, 2, 'shell-mid')); bevel(g, x, 22, 12, 18, 2, .4); }
  g.appendChild(el('circle', { cx: 12, cy: 31, r: 1.6 }, 'ph-lens'));
  g.appendChild(el('circle', { cx: w - 12, cy: 31, r: 1.6 }, 'ph-lens'));
  g.appendChild(el('path', { d: `M14,31 L${w - 14},31` }, 'ph-beam'));
  led(g, w - 8, 25.5, 1.3, 'led-red', { 'data-led': d.id });
  // 中間的偵測區：點一下切換有人／沒人
  const zone = el('g', { 'data-cap': d.id }, 'pb-cap ph-zone');
  zone.appendChild(rect(16, 16, w - 32, 30, 3, 'ph-hit'));
  const person = el('g', {}, 'ph-person');
  person.appendChild(el('circle', { cx: w / 2, cy: 22, r: 4 }));
  person.appendChild(el('path', { d: `M${w / 2 - 6},44 L${w / 2 - 5},30 Q${w / 2},26 ${w / 2 + 5},30 L${w / 2 + 6},44 Z` }));
  zone.appendChild(person);
  zone.appendChild(el('title')).textContent = '光電開關：通電測試點一下切換「有人遮住／沒人」';
  g.appendChild(zone);
  g.appendChild(text(w / 2, h + 5, `${c.label}（${d.desc?.includes('內') ? '門內側' : '門外側'}）`, 3.6, 'device-sub'));
};
