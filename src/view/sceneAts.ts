import type { QuestionDef, AtsScene as AtsMap } from '../model/types';
import { Simulator } from '../engine/simulator';
import { el, rect, text } from './art/svg';

const h = (tag: string, cls = '', html = ''): HTMLElement => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };

export interface AtsSceneEvents {
  /** 點場景裡的 NFB：投入／切離那一路電源 */
  nfb(id: string): void;
}

/**
 * 常用／備用電源自動切換場景（第七題）：上方兩路電源（市電、發電機）各經一只 NFB 往下到 ATS，
 * ATS 的刀臂停在哪一側，下方的負載就由哪一路供電。電路圖上的主線路不接負載，這裡畫出來是為了看懂控制電路在做什麼。
 * 發電機沒有真的機組：Y2 亮＝叫發電機起動，考場用 NFB2 模擬「發電機送電了」。
 */
export class AtsScene {
  readonly root: HTMLElement;
  private svg: SVGSVGElement;
  private map: AtsMap;
  private arm: SVGLineElement;
  private lines = new Map<string, SVGElement>();
  private nfbBox: SVGGElement[] = [];
  private lamps = new Map<string, SVGCircleElement>();
  private gen: SVGRectElement; private genText: SVGTextElement;
  private load: SVGRectElement; private loadText: SVGTextElement;
  private posText: SVGTextElement;
  private tip: SVGTextElement;
  private chips = new Map<string, HTMLElement>();
  private btns: HTMLButtonElement[] = [];
  onFloat?: () => void;

  private static readonly XA = 92; private static readonly XB = 268; private static readonly XC = 180;

  constructor(private q: QuestionDef, private ev: AtsSceneEvents) {
    const m = this.map = q.scene as AtsMap;
    const inst = (id: string) => q.devices.find(d => d.id === id);
    const name = (id: string) => inst(id)?.label ?? id;
    this.root = h('div', 'scene');
    const head = h('div', 'scene-head');
    head.append(h('b', '', '場景'), h('span', 'scene-sub', '市電・發電機・ATS・負載'));
    const fl = h('button', 'btn small', '⧉') as HTMLButtonElement; fl.title = '浮動視窗（可拖曳、改大小）';
    fl.onclick = () => this.onFloat?.();
    head.appendChild(fl);
    this.root.appendChild(head);

    const W = 360, H = 232;
    const { XA, XB, XC } = AtsScene;
    this.svg = el('svg', { viewBox: `0 0 ${W} ${H}` }, 'scene-svg');
    this.svg.appendChild(rect(0, 0, W, H, 10, 'sc-bg'));
    const line = (k: string, d: string) => { const p = this.svg.appendChild(el('path', { d }, 'at-line')); this.lines.set(k, p); return p; };
    // 電源 → NFB → ATS 兩側固定接點
    line('srcA', `M${XA},40 L${XA},56`); line('srcB', `M${XB},40 L${XB},56`);
    line('feedA', `M${XA},80 L${XA},118`); line('feedB', `M${XB},80 L${XB},118`);
    line('out', `M${XC},160 L${XC},182`);
    // 兩路電源
    this.svg.appendChild(rect(XA - 46, 12, 92, 28, 5, 'at-src'));
    this.svg.appendChild(text(XA, 24, '常用電源', 8, 'sc-title'));
    this.svg.appendChild(text(XA, 34, '市電 3φ 220V', 6, 'sp-lbl'));
    this.gen = this.svg.appendChild(rect(XB - 46, 12, 92, 28, 5, 'at-src at-gen'));
    this.svg.appendChild(text(XB, 24, '備用電源（發電機）', 7.4, 'sc-title'));
    this.genText = this.svg.appendChild(text(XB, 34, '停機', 6, 'sp-lbl'));
    // NFB1／NFB2（可點）
    m.nfb.forEach((id, i) => {
      const x = i === 0 ? XA : XB;
      const g = el('g', {}, 'at-nfb');
      g.appendChild(rect(x - 30, 56, 60, 24, 4, 'at-nfb-box'));
      g.appendChild(text(x, 66, name(id), 7.5, 'sc-title'));
      g.appendChild(text(x, 75.5, 'OFF', 6.5, 'at-nfb-state'));
      g.appendChild(el('title')).textContent = `${name(id)}：點一下投入／切離（${i === 0 ? '模擬市電停電、復電' : '模擬發電機送電、停止送電'}）`;
      g.addEventListener('click', () => this.ev.nfb(id));
      this.svg.appendChild(g);
      this.nfbBox.push(g);
    });
    // ATS：外框、兩側固定接點、中間可動刀臂
    this.svg.appendChild(rect(40, 104, 280, 60, 6, 'at-ats'));
    this.svg.appendChild(text(52, 116, name(m.ats), 8, 'sc-title')).style.textAnchor = 'start';
    this.svg.appendChild(el('circle', { cx: XA, cy: 122, r: 4 }, 'at-contact'));
    this.svg.appendChild(el('circle', { cx: XB, cy: 122, r: 4 }, 'at-contact'));
    this.svg.appendChild(text(XA, 138, 'A 常用側', 6, 'sp-lbl'));
    this.svg.appendChild(text(XB, 138, 'B 備用側', 6, 'sp-lbl'));
    this.arm = this.svg.appendChild(el('line', { x1: XC, y1: 156, x2: XA, y2: 122 }, 'at-arm'));
    this.svg.appendChild(el('circle', { cx: XC, cy: 156, r: 4.5 }, 'at-pivot'));
    this.posText = this.svg.appendChild(text(XC, 116, '', 7, 'sc-dir'));
    // 負載
    this.load = this.svg.appendChild(rect(XC - 44, 182, 88, 26, 5, 'at-load'));
    this.loadText = this.svg.appendChild(text(XC, 198.5, '負載：停電', 8, 'sc-title'));
    // 指示燈：W 常用電源供電、R 備用電源供電、Y1 切換中、Y2 發電機模擬
    const lamp = (id: string, x: number, y: number, lb: string, anchor: 'start' | 'end') => {
      const c = this.svg.appendChild(el('circle', { cx: x, cy: y, r: 6 }, 'at-lamp'));
      c.style.setProperty('--c', inst(id)?.color ?? '#f1c40f');
      this.lamps.set(id, c);
      this.svg.appendChild(text(x + (anchor === 'start' ? 10 : -10), y + 2.4, `${name(id)} ${lb}`, 6.2, 'sp-lbl', anchor));
    };
    lamp(m.lamps.normal, 20, 190, '常用供電', 'start');
    lamp(m.lamps.standby, 340, 190, '備用供電', 'end');
    lamp(m.lamps.moving, 20, 208, '切換中', 'start');
    lamp(m.lamps.gen, 340, 208, '發電機運轉', 'end');
    this.tip = this.svg.appendChild(text(XC, 224, '', 6.6, 'at-tip'));
    this.root.appendChild(this.svg);

    /* ---------- 控制列 ---------- */
    const ctrl = h('div', 'scene-ctrl');
    m.nfb.forEach(id => {
      const b = h('button', 'btn small', '') as HTMLButtonElement;
      b.onclick = () => this.ev.nfb(id);
      this.btns.push(b); ctrl.appendChild(b);
    });
    this.root.appendChild(ctrl);

    /* ---------- 狀態清單 ---------- */
    const st = h('div', 'scene-status');
    const items: [string, string][] = [['nfb0', `${name(m.nfb[0])} 常用電源`], ['nfb1', `${name(m.nfb[1])} 備用電源`], ['pos', `${name(m.ats)} 位置`], ['tm', '切換馬達 TM'],
      ...(m.timers ?? []).map(t => [`t:${t.id}`, `${name(t.id)} ${t.name}`] as [string, string])];
    for (const [k, lb] of items) {
      const c = h('div', 'chip', `<i></i><span>${lb}</span><em></em>`);
      c.dataset.k = k;
      this.chips.set(k, c); st.appendChild(c);
    }
    this.root.appendChild(st);
    this.update(null);
  }

  update(sim: Simulator | null): void {
    const m = this.map;
    const { XA, XB } = AtsScene;
    const on = m.nfb.map(id => !!sim?.nfbIs(id));
    const f = sim ? sim.atsFrac : 0;
    const atA = f === 0, atB = f === 1;
    const run = !!sim?.state.get(m.ats)?.actuated;
    const lit = (id: string) => !!sim?.energized.has(`${id}.lamp`);
    const genOn = lit(m.lamps.gen);
    const fed = !sim ? '' : atA && on[0] ? 'A' : atB && on[1] ? 'B' : '';

    this.arm.setAttribute('x2', (XA + (XB - XA) * f).toFixed(1));
    this.arm.classList.toggle('live', !!fed);
    this.arm.classList.toggle('moving', !atA && !atB);
    const live = (k: string, v: boolean) => this.lines.get(k)?.classList.toggle('live', v);
    live('srcA', !!sim); live('srcB', !!sim && (genOn || on[1]));
    live('feedA', on[0]); live('feedB', on[1]); live('out', !!fed);
    this.nfbBox.forEach((g, i) => { g.classList.toggle('on', on[i]); g.querySelector('.at-nfb-state')!.textContent = on[i] ? 'ON' : 'OFF'; });
    this.btns.forEach((b, i) => {
      const nm = this.q.devices.find(d => d.id === m.nfb[i])?.label ?? m.nfb[i];
      b.textContent = i === 0 ? (on[0] ? `${nm} 切離（市電停電）` : `${nm} 投入（市電送電）`) : (on[1] ? `${nm} 切離（發電機停止送電）` : `${nm} 投入（發電機送電）`);
      b.classList.toggle('active', on[i]);
    });
    this.gen.classList.toggle('on', genOn);
    this.genText.textContent = !sim ? '停機' : genOn ? '運轉中（Y2 亮）' : '停機（Y2 滅）';
    this.load.classList.toggle('on', !!fed);
    this.loadText.textContent = fed === 'A' ? '負載：常用電源供電' : fed === 'B' ? '負載：備用電源供電' : '負載：停電';
    this.posText.textContent = !sim ? '' : atA ? '停在常用側' : atB ? '停在備用側' : run ? '切換中…' : '停在半途';
    for (const [id, c] of this.lamps) c.classList.toggle('on', lit(id));
    // 提示下一步該怎麼模擬：發電機沒有真的機組，要自己用 NFB2 代替它送電／停電
    this.tip.textContent = !sim ? '' : genOn && !on[1] ? '發電機已起動 → 投入 NFB2，模擬發電機開始送電'
      : !genOn && on[1] && on[0] ? '發電機冷卻完停機 → 切離 NFB2' : !on[0] && !on[1] && !genOn ? '兩路都沒電：等 TR1 延時到，發電機才起動' : '';

    const set = (k: string, v: boolean, extra = '') => { const c = this.chips.get(k); if (!c) return; c.classList.toggle('on', v); c.querySelector('em')!.textContent = extra; };
    set('nfb0', on[0], sim ? (on[0] ? '有電' : '停電') : ''); set('nfb1', on[1], sim ? (on[1] ? '有電' : '沒電') : '');
    set('pos', !!sim && (atA || atB), !sim ? '' : atA ? '常用側' : atB ? '備用側' : '切換中');
    set('tm', run, run ? '轉動中' : '');
    for (const t of m.timers ?? []) {
      const d = this.q.devices.find(x => x.id === t.id), s = sim?.state.get(t.id);
      if (!d || !sim || !s) { set(`t:${t.id}`, false); continue; }
      const coil = sim.energized.has(`${t.id}.coil`);
      const left = (ms: number) => `${Math.max(0, ms / 1000).toFixed(1)} 秒`;
      if (d.kind === 'TRF') set(`t:${t.id}`, s.actuated, coil ? '得電' : s.actuated ? left(sim.timerOf(d) - s.timerMs) : '');
      else set(`t:${t.id}`, coil, !coil ? '' : s.timedOut ? '時間到' : left(sim.timerOf(d) - s.timerMs));
    }
  }
}
