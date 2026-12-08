import type { QuestionDef, MeterScene as MeterMap } from '../model/types';
import type { Simulator } from '../engine/simulator';
import type { LoadSpec } from '../engine/metering';
import { meterText } from '../engine/grader';
import { SEL_POS } from '../library/meters';
import { el, rect, text } from './art/svg';

const h = (tag: string, cls = '', html = ''): HTMLElement => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };

export interface MeterSceneEvents {
  /** 點場景裡的 NFB：投入／切離 */
  nfb(): void;
}

/**
 * 儀表監視盤場景（第八題）：電源 → NFB → 比流器 → 負載的單線示意，各電表目前的讀值，以及由瓦時計、乏時計讀值畫出來的功率三角形。
 * 負載是模擬的（考場用 10kVA 的負載），這裡可以改容量、功因、滯後／超前，看每只電表怎麼跟著變；
 * 接線有錯（極性、相序）時，功率三角形會和負載實際的樣子對不起來。
 */
export class MeterScene {
  readonly root: HTMLElement;
  private svg: SVGSVGElement;
  private map: MeterMap;
  private spec: LoadSpec = { kva: 10, pf: .8, lead: false };
  private lines: SVGElement[] = [];
  private nfbBox: SVGGElement;
  private loadText: SVGTextElement;
  private rows = new Map<string, { v: SVGTextElement; n: SVGTextElement }>();
  private tri: SVGPathElement; private triRef: SVGPathElement;
  private triP: SVGTextElement; private triQ: SVGTextElement; private triS: SVGTextElement;
  private warn: SVGGElement; private warnText: SVGTextElement;
  private chips = new Map<string, HTMLElement>();
  private loadLbl: HTMLElement;
  private leadBtn: HTMLButtonElement;
  onFloat?: () => void;

  constructor(private q: QuestionDef, private ev: MeterSceneEvents) {
    const m = this.map = q.scene as MeterMap;
    const name = (id: string) => q.devices.find(d => d.id === id)?.label ?? id;
    this.root = h('div', 'scene');
    const head = h('div', 'scene-head');
    head.append(h('b', '', '場景'), h('span', 'scene-sub', '電源・比流器・負載與各電表讀值'));
    const fl = h('button', 'btn small', '⧉') as HTMLButtonElement; fl.title = '浮動視窗（可拖曳、改大小）';
    fl.onclick = () => this.onFloat?.();
    head.appendChild(fl);
    this.root.appendChild(head);

    const W = 360, H = 236;
    this.svg = el('svg', { viewBox: `0 0 ${W} ${H}` }, 'scene-svg');
    this.svg.appendChild(rect(0, 0, W, H, 10, 'sc-bg'));
    // 上方：電源 → NFB → 比流器 → 負載
    const line = (d: string) => { const p = this.svg.appendChild(el('path', { d }, 'at-line')); this.lines.push(p); };
    this.svg.appendChild(rect(10, 14, 70, 28, 5, 'at-src'));
    this.svg.appendChild(text(45, 26, '電源', 8, 'sc-title'));
    this.svg.appendChild(text(45, 36, '3φ3W 220V', 6, 'sp-lbl'));
    line('M124,28 H250');
    this.svg.appendChild(el('path', { d: 'M80,28 H96' }, 'at-line live'));
    this.nfbBox = el('g', {}, 'at-nfb');
    this.nfbBox.appendChild(rect(96, 16, 28, 24, 4, 'at-nfb-box'));
    this.nfbBox.appendChild(text(110, 26, name(m.nfb), 6.4, 'sc-title'));
    this.nfbBox.appendChild(text(110, 35.5, 'OFF', 6.5, 'at-nfb-state'));
    this.nfbBox.appendChild(el('title')).textContent = '點一下投入／切離 NFB';
    this.nfbBox.addEventListener('click', () => this.ev.nfb());
    this.svg.appendChild(this.nfbBox);
    // 比壓器分歧（往下）、比流器（套在線上的圓環）
    this.svg.appendChild(el('circle', { cx: 150, cy: 28, r: 2.2 }, 'mt-node'));
    this.svg.appendChild(text(150, 48, 'PT×2（V-V）', 5.6, 'sp-lbl'));
    this.svg.appendChild(el('path', { d: 'M150,28 V40' }, 'mt-tap'));
    for (const [i, id] of m.ct.entries()) {
      const x = 196 + i * 26;
      this.svg.appendChild(el('ellipse', { cx: x, cy: 28, rx: 5, ry: 9 }, 'mt-ct'));
      this.svg.appendChild(text(x, 48, name(id), 5.6, 'sp-lbl'));
    }
    this.svg.appendChild(rect(250, 12, 100, 32, 5, 'at-load'));
    this.svg.appendChild(text(300, 25, '負載 LOAD', 8, 'sc-title'));
    this.loadText = this.svg.appendChild(text(300, 36.5, '', 6.2, 'sp-lbl'));
    this.svg.appendChild(el('line', { x1: 10, y1: 58, x2: W - 10, y2: 58 }, 'sc-sep'));

    // 左下：各電表讀值
    const items: [string, string][] = [[m.vm, '伏特計'], [m.am, '安培計'], [m.wh, '瓦時計'], [m.varh, '乏時計'], [m.pf, '功因計']];
    items.forEach(([id, lb], i) => {
      const y = 78 + i * 28;
      this.svg.appendChild(rect(12, y - 12, 164, 24, 5, 'mt-row'));
      this.svg.appendChild(text(20, y - 1.5, lb, 7.4, 'sc-title', 'start'));
      const n = this.svg.appendChild(text(20, y + 8, '', 5.6, 'sp-lbl', 'start'));
      const v = this.svg.appendChild(text(168, y + 3.6, '—', 10.5, 'mt-val', 'end'));
      this.rows.set(id, { v, n });
    });

    // 右下：功率三角形（實線＝由瓦時計、乏時計的讀值畫；虛線＝負載實際的 P、Q）
    const ox = 208, oy = 150;
    this.svg.appendChild(text(272, 72, '功率三角形（依電表讀值）', 6.6, 'sc-title'));
    this.svg.appendChild(el('path', { d: `M${ox - 12},${oy} H${W - 14} M${ox},${oy - 66} V${oy + 66}` }, 'mt-axis'));
    this.svg.appendChild(text(W - 14, oy - 3, 'P（kW）', 5.4, 'sp-lbl', 'end'));
    this.svg.appendChild(text(ox + 3, oy + 64, 'Q 滯後（kvar）', 5.4, 'sp-lbl', 'start'));
    this.svg.appendChild(text(ox + 3, oy - 60, 'Q 超前', 5.4, 'sp-lbl', 'start'));
    this.triRef = this.svg.appendChild(el('path', { d: '' }, 'mt-tri ref'));
    this.tri = this.svg.appendChild(el('path', { d: '' }, 'mt-tri'));
    this.triP = this.svg.appendChild(text(0, 0, '', 6, 'mt-tri-lbl'));
    this.triQ = this.svg.appendChild(text(0, 0, '', 6, 'mt-tri-lbl', 'start'));
    this.triS = this.svg.appendChild(text(0, 0, '', 6, 'mt-tri-lbl'));
    // 異常警告（比流器二次側開路、比壓器二次側短路）
    this.warn = el('g'); this.warn.style.display = 'none';
    this.warn.appendChild(rect(186, 208, 164, 20, 5, 'sc-warn-bg'));
    this.warnText = this.warn.appendChild(text(268, 221, '', 6.2, 'sc-warn-text'));
    this.svg.appendChild(this.warn);
    this.root.appendChild(this.svg);

    /* ---------- 控制列：改負載 ---------- */
    const ctrl = h('div', 'scene-ctrl');
    this.loadLbl = h('span', 'mt-load');
    const slider = (label: string, min: number, max: number, step: number, get: () => number, set: (v: number) => void) => {
      const lb = h('label', '', label);
      const r = document.createElement('input');
      r.type = 'range'; r.min = String(min); r.max = String(max); r.step = String(step); r.value = String(get());
      r.oninput = () => { set(Number(r.value)); this.showLoad(); };
      lb.appendChild(r); ctrl.appendChild(lb);
    };
    slider('容量', 0, 15, .5, () => this.spec.kva, v => { this.spec = { ...this.spec, kva: v }; });
    slider('功因', .5, 1, .05, () => this.spec.pf, v => { this.spec = { ...this.spec, pf: v }; });
    this.leadBtn = h('button', 'btn small', '') as HTMLButtonElement;
    this.leadBtn.title = '切換負載是電感性（電流滯後）還是電容性（電流超前）';
    this.leadBtn.onclick = () => { this.spec = { ...this.spec, lead: !this.spec.lead }; this.showLoad(); };
    ctrl.append(this.leadBtn, this.loadLbl);
    this.root.appendChild(ctrl);

    /* ---------- 狀態清單 ---------- */
    const st = h('div', 'scene-status');
    const chipDefs: [string, string][] = [...m.pt.map(id => [`pt:${id}`, `${name(id)} 比壓器`] as [string, string]), ['vs', `${name(m.vs)} 檔位`], ['as', `${name(m.as)} 檔位`]];
    for (const [k, lb] of chipDefs) {
      const c = h('div', 'chip', `<i></i><span>${lb}</span><em></em>`);
      this.chips.set(k, c); st.appendChild(c);
    }
    this.root.appendChild(st);
    this.showLoad();
    this.update(null);
  }

  private showLoad(): void {
    const { kva, pf, lead } = this.spec;
    const amp = kva * 1000 / (Math.sqrt(3) * 220);
    const kind = pf >= .999 ? '' : lead ? ' 超前' : ' 滯後';
    this.loadText.textContent = kva > 0 ? `${kva} kVA　cosφ ${pf.toFixed(2)}${kind}` : '無載';
    this.loadLbl.textContent = kva > 0 ? `→ 線電流 ${amp.toFixed(1)} A、${(kva * pf).toFixed(1)} kW、${(kva * Math.sqrt(1 - pf * pf)).toFixed(1)} kvar` : '→ 沒有負載電流';
    this.leadBtn.textContent = lead ? '電容性（超前）' : '電感性（滯後）';
    this.leadBtn.classList.toggle('active', lead);
  }

  update(sim: Simulator | null): void {
    const m = this.map;
    if (sim && (sim.load.kva !== this.spec.kva || sim.load.pf !== this.spec.pf || sim.load.lead !== this.spec.lead)) sim.load = { ...this.spec };
    const on = !!sim?.nfbIs(m.nfb);
    for (const l of this.lines) l.classList.toggle('live', on);
    this.nfbBox.classList.toggle('on', on);
    this.nfbBox.querySelector('.at-nfb-state')!.textContent = on ? 'ON' : 'OFF';
    const mt = sim?.meters();
    const val = (id: string) => mt?.values[id] ?? 0;
    const pos = (id: string) => sim?.state.get(id)?.pos ?? 0;
    for (const [id, r] of this.rows) {
      r.v.textContent = sim ? meterText(this.q, id, val(id)) : '—';
      r.v.classList.toggle('bad', !!sim && (id === m.wh || id === m.varh) && val(id) < -.05 && !(id === m.varh && this.spec.lead));
    }
    this.rows.get(m.vm)!.n.textContent = `切換開關 ${SEL_POS.VS[pos(m.vs)]}`;
    this.rows.get(m.am)!.n.textContent = `切換開關 ${SEL_POS.AS[pos(m.as)]}`;
    this.rows.get(m.wh)!.n.textContent = '有效電力（圓盤轉速）';
    this.rows.get(m.varh)!.n.textContent = '無效電力（圓盤轉速）';
    this.rows.get(m.pf)!.n.textContent = mt?.angle[m.pf] !== undefined ? `φ ≈ ${Math.abs(mt.angle[m.pf]).toFixed(0)}°` : '';

    // 功率三角形：15 kVA 對到 100px
    const ox = 208, oy = 150, k = 100 / 15;
    const tri = (p: number, qv: number) => `M${ox},${oy} L${ox + p * k},${oy} L${ox + p * k},${oy + qv * k} Z`;
    const p = val(m.wh), qv = val(m.varh);
    const { kva, pf, lead } = this.spec;
    const rp = on ? kva * pf : 0, rq = on ? kva * Math.sqrt(1 - pf * pf) * (lead ? -1 : 1) : 0;
    this.triRef.setAttribute('d', on && kva > 0 ? tri(rp, rq) : '');
    const show = !!sim && (Math.abs(p) > .05 || Math.abs(qv) > .05);
    this.tri.setAttribute('d', show ? tri(p, qv) : '');
    const off = Math.abs(p - rp) > .4 || Math.abs(qv - rq) > .4;
    this.tri.classList.toggle('bad', show && off);
    const put = (t: SVGTextElement, x: number, y: number, s: string) => { t.setAttribute('x', String(x)); t.setAttribute('y', String(y)); t.textContent = show ? s : ''; };
    put(this.triP, ox + p * k / 2, oy + (qv >= 0 ? -3 : 8), `${p.toFixed(1)} kW`);
    put(this.triQ, ox + p * k + 3, oy + qv * k / 2 + 2, `${Math.abs(qv).toFixed(1)} kvar`);
    put(this.triS, ox + p * k / 2 - 6, oy + qv * k / 2 + (qv >= 0 ? 10 : -6), `${Math.hypot(p, qv).toFixed(1)} kVA`);

    const faults = [...(mt?.ctOpen ?? []).map(id => `${id} 二次側開路（危險高壓）`), ...(mt?.ptShort ?? []).map(id => `${id} 二次側短路`)];
    if (sim?.shortCircuit) faults.push('短路：D-F 燒斷');
    else if (show && off && !faults.length) faults.push('讀值和負載對不起來：檢查極性與相序');
    this.warn.style.display = faults.length ? '' : 'none';
    this.warnText.textContent = faults[0] ?? '';

    const set = (key: string, v: boolean, extra = '') => { const c = this.chips.get(key); if (!c) return; c.classList.toggle('on', v); c.querySelector('em')!.textContent = extra; };
    for (const id of m.pt) { const a = !!sim?.state.get(id)?.actuated; set(`pt:${id}`, a, sim ? (a ? '激磁' : '沒電') : ''); }
    set('vs', pos(m.vs) > 0, sim ? SEL_POS.VS[pos(m.vs)] : '');
    set('as', pos(m.as) > 0, sim ? SEL_POS.AS[pos(m.as)] : '');
  }
}
