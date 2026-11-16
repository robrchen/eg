import type { QuestionDef, PressScene as PressMap } from '../model/types';
import { Simulator } from '../engine/simulator';
import { el, rect, text } from './art/svg';

const h = (tag: string, cls = '', html = ''): HTMLElement => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };

export interface PressSceneEvents {
  /** 壓下／放開限制開關 */
  press(dev: string, down: boolean): void;
}

/**
 * 沖床機場景（第五題）：左邊電動機帶飛輪，右邊沖頭與限制開關、計數器。
 * 運轉用接觸器吸合 → 飛輪加速；停機時若沒有煞車會慣性滑行很久，直流煞車（電動機 U-W 通直流）時很快停下——看得出煞車的作用。
 * 沖頭每沖一次壓一下 LS，計數器加一；計到設定值輸出動作 → 停機、煞車，限時電驛再把計數器歸零。
 * 控制列：自動沖壓（運轉中每秒壓一次 LS）、手動壓一下 LS、設定值 −／＋。
 */
export class PressScene {
  readonly root: HTMLElement;
  private svg: SVGSVGElement;
  private wheel: SVGGElement;
  private ram: SVGGElement;
  private lsCap: SVGRectElement;
  private dcFlow: SVGPathElement;
  private stateText: SVGTextElement;
  private cntText: SVGTextElement;
  private cntOut: SVGCircleElement;
  private speedBar: SVGRectElement;
  private warn: SVGGElement; private warnText: SVGTextElement;
  private chips = new Map<string, HTMLElement>();
  private autoChk: HTMLInputElement;
  private setLbl: HTMLElement;
  private map: PressMap;
  private preset: number;
  private last = 0;
  private angle = 0; private speed = 0; private target = 0; private braking = false;
  private sim: Simulator | null = null;
  onFloat?: () => void;

  constructor(q: QuestionDef, private ev: PressSceneEvents) {
    this.map = q.scene as PressMap;
    const inst = (id: string) => q.devices.find(d => d.id === id);
    const name = (id: string) => inst(id)?.label ?? id;
    this.preset = inst(this.map.counter)?.preset ?? 5;
    this.root = h('div', 'scene');
    const head = h('div', 'scene-head');
    head.append(h('b', '', '場景'), h('span', 'scene-sub', '沖床機・計數器・直流煞車'));
    const fl = h('button', 'btn small', '⧉') as HTMLButtonElement; fl.title = '浮動視窗（可拖曳、改大小）';
    fl.onclick = () => this.onFloat?.();
    head.appendChild(fl);
    this.root.appendChild(head);

    /* ---------- SVG ---------- */
    const W = 360, H = 214;
    this.svg = el('svg', { viewBox: `0 0 ${W} ${H}` }, 'scene-svg');
    this.svg.appendChild(rect(0, 0, W, H, 10, 'sc-bg'));
    this.svg.appendChild(el('line', { x1: 12, y1: 176, x2: 348, y2: 176 }, 'sc-floor'));
    // 電動機＋飛輪（左）
    this.svg.appendChild(rect(22, 120, 74, 46, 8, 'sc-body'));
    for (let i = 0; i < 5; i++) this.svg.appendChild(rect(26, 126 + i * 7.6, 66, 3.2, 1.2, 'sc-fin'));
    this.svg.appendChild(rect(30, 164, 58, 10, 2, 'sc-foot'));
    this.svg.appendChild(text(46, 189, `電動機 ${name(this.map.mc)}`, 6.5, 'sp-lbl'));
    const cx = 122, cy = 120;
    this.svg.appendChild(el('path', { d: `M96,143 L${cx},${cy + 30} M${cx + 26},${cy - 16} L198,52` }, 'pr-belt'));
    this.wheel = el('g', { transform: `rotate(0 ${cx} ${cy})` }, 'sc-rotor');
    this.wheel.appendChild(el('circle', { cx, cy, r: 30 }, 'sc-disc'));
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      this.wheel.appendChild(el('path', { d: `M${cx},${cy} L${cx + Math.cos(a) * 26},${cy + Math.sin(a) * 26} A26,26 0 0 1 ${cx + Math.cos(a + .7) * 26},${cy + Math.sin(a + .7) * 26} Z` }, 'sc-spoke'));
    }
    this.wheel.appendChild(el('circle', { cx, cy, r: 5 }, 'sc-hub'));
    this.svg.appendChild(this.wheel);
    this.stateText = this.svg.appendChild(text(112, 197, '停止', 10, 'sc-dir'));
    this.svg.appendChild(rect(22, 202, 124, 5, 2.5, 'sc-speed-bg'));
    this.speedBar = this.svg.appendChild(rect(22, 202, 0, 5, 2.5, 'sc-speed'));
    // 直流煞車：整流器 → 電動機
    this.svg.appendChild(rect(20, 22, 60, 22, 4, 'sp-box'));
    this.svg.appendChild(text(50, 36.5, 'Tr＆REC', 7, 'sp-box-lbl'));
    const dcPath = 'M50,44 L50,118';
    this.svg.appendChild(el('path', { d: dcPath }, 'pr-dc'));
    this.dcFlow = this.svg.appendChild(el('path', { d: dcPath }, 'pr-dc-flow'));
    this.svg.appendChild(text(54, 80, '直流', 6, 'sp-lbl', 'start'));
    // 沖床（右）：機架、沖頭、模座、限制開關
    this.svg.appendChild(rect(196, 46, 90, 10, 2, 'sc-foot'));
    this.svg.appendChild(rect(196, 56, 10, 118, 1, 'sc-foot')); this.svg.appendChild(rect(276, 56, 10, 118, 1, 'sc-foot'));
    this.svg.appendChild(rect(206, 160, 70, 14, 2, 'sc-endbell'));
    this.svg.appendChild(text(241, 40, '沖床', 7.5, 'sp-lbl'));
    this.ram = el('g', {}, 'pr-ram');
    this.ram.appendChild(rect(224, 56, 34, 40, 3, 'sc-body'));
    this.ram.appendChild(rect(234, 96, 14, 18, 1.5, 'sc-shaft'));
    this.ram.appendChild(rect(258, 70, 16, 5, 1, 'sc-shaft'));     // 撞塊：下行時壓到 LS 的柱塞
    this.svg.appendChild(this.ram);
    // 限制開關（機架右側）
    this.svg.appendChild(rect(290, 118, 26, 18, 2, 'sp-pump'));
    this.lsCap = this.svg.appendChild(rect(264, 112, 8, 8, 1.5, 'pr-ls-cap'));
    this.svg.appendChild(el('path', { d: 'M268,120 L268,127 L290,127' }, 'pr-ls-rod'));
    this.svg.appendChild(text(303, 130.5, name(this.map.ls), 6.5, 'sp-box-lbl'));
    // 計數器
    this.svg.appendChild(rect(296, 20, 54, 46, 4, 'sp-box'));
    this.svg.appendChild(text(323, 30, 'COUNTER', 5.5, 'sp-lbl'));
    this.cntText = this.svg.appendChild(text(323, 52, '0 / 0', 12, 'pr-count'));
    this.cntOut = this.svg.appendChild(el('circle', { cx: 344, cy: 26, r: 2.4 }, 'led led-red'));
    // 警示
    this.warn = el('g', {}, 'sc-warn');
    this.warn.appendChild(rect(150, 184, 200, 20, 5, 'sc-warn-bg'));
    this.warnText = this.warn.appendChild(text(250, 197.5, '', 7.5, 'sc-warn-text'));
    this.warn.style.display = 'none';
    this.svg.appendChild(this.warn);
    this.root.appendChild(this.svg);

    /* ---------- 控制列 ---------- */
    const ctrl = h('div', 'scene-ctrl');
    const b = (label: string, on: () => void) => { const x = h('button', 'btn small', label) as HTMLButtonElement; x.onclick = on; return x; };
    const lab = h('label');
    this.autoChk = document.createElement('input'); this.autoChk.type = 'checkbox'; this.autoChk.checked = true;
    lab.append(this.autoChk, document.createTextNode('自動沖壓（運轉中每秒壓一次 LS）'));
    ctrl.appendChild(lab);
    ctrl.appendChild(b(`壓一下 ${name(this.map.ls)}`, () => { this.ev.press(this.map.ls, true); setTimeout(() => this.ev.press(this.map.ls, false), 220); }));
    this.setLbl = h('span', 'scene-sub', '');
    ctrl.append(h('span', 'scene-sub', '計數設定值'), b('−', () => this.setPreset(this.preset - 1)), this.setLbl, b('＋', () => this.setPreset(this.preset + 1)));
    this.root.appendChild(ctrl);

    /* ---------- 狀態清單 ---------- */
    const st = h('div', 'scene-status');
    const items: [string, string][] = [['nfb', 'NFB 投入'], ['mc', `運轉 (${name(this.map.mc)})`], ['mcb', `煞車接觸器 (${name(this.map.brake)})`], ['dc', '電動機通直流（煞車中）'],
      ['cnt', '計數'], ['out', '計數器輸出'], ['ls', `${name(this.map.ls)} 壓下`], ['trip', '過載跳脫']];
    for (const [k, lb] of items) {
      const c = h('div', 'chip', `<i></i><span>${lb}</span><em></em>`);
      c.dataset.k = k;
      this.chips.set(k, c); st.appendChild(c);
    }
    this.root.appendChild(st);

    this.update(null);
    this.last = performance.now();
    requestAnimationFrame(t => this.frame(t));
  }

  private setPreset(n: number): void {
    this.preset = Math.max(1, Math.min(99, n));
    this.sim?.setPreset(this.map.counter, this.preset);
    this.update(this.sim);
  }

  update(sim: Simulator | null): void {
    const m = this.map;
    if (sim && sim !== this.sim) sim.setPreset(m.counter, this.preset);   // 新的一次通電測試沿用場景上的設定值
    this.sim = sim;
    const st = (id: string) => (sim ? sim.state.get(id) : undefined);
    const run = !!st(m.mc)?.actuated, mcb = !!st(m.brake)?.actuated;
    const dc = !!sim?.energized.has(`${m.motor}.brake`);
    const count = st(m.counter)?.count ?? 0, out = !!st(m.counter)?.latched;
    const ls = !!st(m.ls)?.pressed, trip = !!st(m.thry)?.tripped;
    if (sim) sim.autoStroke = this.autoChk.checked;

    this.target = run ? 1 : 0; this.braking = dc;
    this.dcFlow.classList.toggle('on', dc);
    // 沖頭：LS 被壓下的那一下畫成下行到底，其餘時間在上面
    this.ram.classList.toggle('down', ls);
    this.lsCap.classList.toggle('down', ls);
    this.cntText.textContent = `${count} / ${this.preset}`;
    this.cntOut.classList.toggle('on', out);
    this.setLbl.textContent = String(this.preset);
    let warn = '';
    if (trip) warn = '⚠ 過載跳脫：停機並煞車';
    else if (run && mcb) warn = '⚠ 運轉與煞車同時投入：互鎖失效';
    else if (mcb && !dc && sim) warn = '⚠ 煞車接觸器吸合但電動機沒有直流';
    else if (dc) warn = '直流煞車中';
    this.warn.style.display = warn ? '' : 'none';
    this.warnText.textContent = warn;
    this.svg.classList.toggle('fault', run && mcb);
    const set = (k: string, v: boolean, extra = '') => { const c = this.chips.get(k); if (!c) return; c.classList.toggle('on', v); c.querySelector('em')!.textContent = extra; };
    set('nfb', !!sim?.nfbOn); set('mc', run); set('mcb', mcb); set('dc', dc);
    set('cnt', count > 0, `${count} / ${this.preset}`); set('out', out); set('ls', ls); set('trip', trip);
    this.chips.get('trip')?.classList.toggle('bad', trip);
  }

  private frame(t: number): void {
    const dt = Math.min(.1, (t - this.last) / 1000); this.last = t;
    // 加速 0.5 秒；停機時慣性滑行（時間常數 4 秒），直流煞車時 0.35 秒就停
    const tau = this.target > this.speed ? .5 : this.braking ? .35 : 4;
    this.speed += (this.target - this.speed) * (1 - Math.exp(-dt / tau));
    if (Math.abs(this.speed - this.target) < .004) this.speed = this.target;
    if (this.speed > .002) {
      this.angle = (this.angle + this.speed * 540 * dt) % 360;
      this.wheel.setAttribute('transform', `rotate(${this.angle.toFixed(1)} 122 120)`);
    }
    this.speedBar.setAttribute('width', String(124 * this.speed));
    this.svg.classList.toggle('spinning', this.speed > .05);
    const label = this.target > 0 ? '運轉' : this.speed > .02 ? (this.braking ? '直流煞車' : '慣性滑行') : '停止';
    if (this.stateText.textContent !== label) this.stateText.textContent = label;
    requestAnimationFrame(tt => this.frame(tt));
  }
}
