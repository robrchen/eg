import type { QuestionDef, DoorScene as DoorMap } from '../model/types';
import { Simulator } from '../engine/simulator';
import { el, rect, text } from './art/svg';

const h = (tag: string, cls = '', html = ''): HTMLElement => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };

export interface DoorSceneEvents {
  /** 切換式器具點一下（光電開關有人／沒人、限制開關壓下／放開） */
  toggle(dev: string): void;
  /** 直接設定光電開關是否被遮住（客人走過光束時用） */
  set(dev: string, on: boolean): void;
}

/**
 * 自動門場景（第六題，俯視）：中間一道牆與兩扇對開的滑門，下方是門外（PH1）、上方是門內（PH2）。
 * 門的位置由模擬器依 MCF／MCR 推算；開到底壓 LS1、關到底壓 LS2（可關掉自動帶動，改成自己點 LS）。
 * 「客人進門／出門」會讓一個人走過去：經過光束時遮住對應的光電開關，門沒開夠就在門口等。
 */
export class DoorScene {
  readonly root: HTMLElement;
  private svg: SVGSVGElement;
  private leafL: SVGRectElement; private leafR: SVGRectElement;
  private beams: SVGLineElement[] = [];
  private person: SVGCircleElement;
  private ls: SVGRectElement[] = [];
  private signs: SVGRectElement[] = [];
  private stateText: SVGTextElement;
  private warn: SVGGElement; private warnText: SVGTextElement;
  private chips = new Map<string, HTMLElement>();
  private autoChk: HTMLInputElement;
  private map: DoorMap;
  private last = 0;
  private sim: Simulator | null = null;
  /** 正在走的客人：dir 1＝進門（由下往上）、-1＝出門；y 為畫面座標 */
  private walk: { dir: 1 | -1; y: number } | null = null;
  private blocked = [false, false];
  onFloat?: () => void;

  private static readonly WALL_Y = 104; private static readonly X0 = 110; private static readonly LEAF = 70;
  private static readonly BEAM_Y = [156, 52];   // [PH1 門外, PH2 門內]

  constructor(q: QuestionDef, private ev: DoorSceneEvents) {
    this.map = q.scene as DoorMap;
    const name = (id?: string) => (id && q.devices.find(d => d.id === id)?.label) ?? id ?? '';
    const m = this.map;
    this.root = h('div', 'scene');
    const head = h('div', 'scene-head');
    head.append(h('b', '', '場景'), h('span', 'scene-sub', '自動門（俯視）・光電開關・限制開關'));
    const fl = h('button', 'btn small', '⧉') as HTMLButtonElement; fl.title = '浮動視窗（可拖曳、改大小）';
    fl.onclick = () => this.onFloat?.();
    head.appendChild(fl);
    this.root.appendChild(head);

    /* ---------- SVG ---------- */
    const W = 360, H = 214;
    const { WALL_Y, X0, LEAF, BEAM_Y } = DoorScene;
    this.svg = el('svg', { viewBox: `0 0 ${W} ${H}` }, 'scene-svg');
    this.svg.appendChild(rect(0, 0, W, H, 10, 'sc-bg'));
    this.svg.appendChild(text(300, 28, '門內', 8, 'sp-lbl'));
    this.svg.appendChild(text(300, 196, '門外', 8, 'sp-lbl'));
    // 牆與門軌
    this.svg.appendChild(rect(14, WALL_Y - 5, X0 - LEAF - 14, 10, 1, 'dr-wall'));
    this.svg.appendChild(rect(X0 + 3 * LEAF, WALL_Y - 5, W - 14 - (X0 + 3 * LEAF), 10, 1, 'dr-wall'));
    this.svg.appendChild(el('line', { x1: X0 - LEAF, y1: WALL_Y, x2: X0 + 3 * LEAF, y2: WALL_Y }, 'dr-track'));
    this.leafL = this.svg.appendChild(rect(X0, WALL_Y - 4, LEAF, 8, 1.5, 'dr-leaf'));
    this.leafR = this.svg.appendChild(rect(X0 + LEAF, WALL_Y - 4, LEAF, 8, 1.5, 'dr-leaf'));
    // 限制開關：LS2 全關（門中央上方）、LS1 全開（右側門軌末端）
    for (const [id, x, y, lb] of [[m.lsOpen, X0 + 3 * LEAF - 6, WALL_Y - 16, '全開'], [m.lsClose, X0 + LEAF - 6, WALL_Y - 16, '全關']] as const) {
      const r = this.svg.appendChild(rect(x, y, 12, 8, 1.5, 'dr-ls'));
      r.style.cursor = 'pointer';
      r.addEventListener('click', () => this.ev.toggle(id));
      r.appendChild(el('title')).textContent = `${name(id)}：點一下壓下／放開（要先關掉「門自動帶動」）`;
      this.svg.appendChild(text(x + 6, y - 3, `${name(id)} ${lb}`, 5.5, 'sp-lbl'));
      this.ls.push(r);
    }
    // 光電開關：門外 PH1、門內 PH2（左右各一顆感測器，中間一道光束）
    m.ph.slice(0, 2).forEach((id, i) => {
      const y = BEAM_Y[i];
      this.svg.appendChild(rect(X0 - 22, y - 5, 12, 10, 2, 'dr-sensor'));
      this.svg.appendChild(rect(X0 + 2 * LEAF + 10, y - 5, 12, 10, 2, 'dr-sensor'));
      this.beams.push(this.svg.appendChild(el('line', { x1: X0 - 10, y1: y, x2: X0 + 2 * LEAF + 10, y2: y }, 'dr-beam')));
      this.svg.appendChild(text(X0 - 28, y + 2.4, name(id), 6.5, 'sp-lbl', 'end'));
    });
    // 歡迎光臨／謝謝光臨
    const signs: [string | undefined, string, number][] = [[m.lamps?.[0], '歡迎光臨', 156], [m.lamps?.[1], '謝謝光臨', 52]];
    for (const [, lb, y] of signs) {
      this.signs.push(this.svg.appendChild(rect(282, y - 10, 66, 20, 4, 'dr-sign')));
      this.svg.appendChild(text(315, y + 3.2, lb, 8, 'dr-sign-text'));
    }
    // 客人
    this.person = this.svg.appendChild(el('circle', { cx: X0 + LEAF, cy: 200, r: 7 }, 'dr-person'));
    this.person.style.display = 'none';
    this.stateText = this.svg.appendChild(text(52, 88, '', 8.5, 'sc-dir'));
    // 警示
    this.warn = el('g', {}, 'sc-warn');
    this.warn.appendChild(rect(14, 176, 190, 20, 5, 'sc-warn-bg'));
    this.warnText = this.warn.appendChild(text(109, 189.5, '', 7.5, 'sc-warn-text'));
    this.warn.style.display = 'none';
    this.svg.appendChild(this.warn);
    this.root.appendChild(this.svg);

    /* ---------- 控制列 ---------- */
    const ctrl = h('div', 'scene-ctrl');
    const b = (label: string, on: () => void) => { const x = h('button', 'btn small', label) as HTMLButtonElement; x.onclick = on; return x; };
    ctrl.append(b('客人進門', () => this.startWalk(1)), b('客人出門', () => this.startWalk(-1)));
    ctrl.append(b(`${name(m.ph[0])} 有人／沒人`, () => this.ev.toggle(m.ph[0])), b(`${name(m.ph[1])} 有人／沒人`, () => this.ev.toggle(m.ph[1])));
    const lab = h('label');
    this.autoChk = document.createElement('input'); this.autoChk.type = 'checkbox'; this.autoChk.checked = true;
    lab.append(this.autoChk, document.createTextNode(`門自動帶動 ${name(m.lsOpen)}／${name(m.lsClose)}（關掉就自己點）`));
    ctrl.appendChild(lab);
    this.root.appendChild(ctrl);

    /* ---------- 狀態清單 ---------- */
    const st = h('div', 'scene-status');
    const items: [string, string][] = [['nfb', 'NFB 投入'], ['open', `開門 (${name(m.open)})`], ['close', `關門 (${name(m.close)})`], ['pos', '門的位置'],
      ['ph0', `${name(m.ph[0])} 門外有人`], ['ph1', `${name(m.ph[1])} 門內有人`], ['ls1', `${name(m.lsOpen)} 全開`], ['ls2', `${name(m.lsClose)} 全關`]];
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

  private startWalk(dir: 1 | -1): void {
    if (!this.sim) { this.ev.toggle(this.map.ph[dir === 1 ? 0 : 1]); return; }   // 沒在通電測試：交給外面提示
    this.walk = { dir, y: dir === 1 ? 204 : 10 };
  }

  update(sim: Simulator | null): void {
    const m = this.map;
    this.sim = sim;
    if (!sim) { this.walk = null; this.blocked = [false, false]; }
    const st = (id?: string) => (id && sim ? sim.state.get(id) : undefined);
    const op = !!st(m.open)?.actuated, cl = !!st(m.close)?.actuated;
    const door = sim ? sim.door : 0;
    const ph = m.ph.slice(0, 2).map(id => !!st(id)?.pressed);
    const ls1 = !!st(m.lsOpen)?.pressed, ls2 = !!st(m.lsClose)?.pressed;
    const trip = !!st(m.thry)?.tripped, ems = !!st(m.ems)?.pressed;
    if (sim) sim.doorAuto = this.autoChk.checked;

    const { X0, LEAF } = DoorScene;
    this.leafL.setAttribute('x', String(X0 - LEAF * door));
    this.leafR.setAttribute('x', String(X0 + LEAF + LEAF * door));
    this.beams.forEach((bm, i) => bm.classList.toggle('cut', ph[i]));
    this.ls[0].classList.toggle('on', ls1); this.ls[1].classList.toggle('on', ls2);
    m.lamps?.slice(0, 2).forEach((id, i) => this.signs[i].classList.toggle('on', !!sim?.energized.has(`${id}.lamp`)));
    this.stateText.textContent = !sim ? '' : op && cl ? '⚠' : op ? '開門中' : cl ? '關門中' : door >= 1 ? '全開' : door <= 0 ? '全關' : '停在半途';
    let warn = '';
    if (trip) warn = '⚠ 過載跳脫：控制電源切斷';
    else if (ems) warn = '⚠ EMS 按下：全部停止';
    else if (op && cl) warn = '⚠ 開門與關門同時投入：互鎖失效';
    this.warn.style.display = warn ? '' : 'none';
    this.warnText.textContent = warn;
    this.svg.classList.toggle('fault', op && cl);
    const set = (k: string, v: boolean, extra = '') => { const c = this.chips.get(k); if (!c) return; c.classList.toggle('on', v); c.querySelector('em')!.textContent = extra; };
    set('nfb', !!sim?.nfbOn); set('open', op); set('close', cl); set('pos', door > 0, sim ? `${Math.round(door * 100)}%` : '');
    set('ph0', ph[0]); set('ph1', ph[1]); set('ls1', ls1); set('ls2', ls2);
  }

  private frame(t: number): void {
    const dt = Math.min(.1, (t - this.last) / 1000); this.last = t;
    const w = this.walk;
    if (w && this.sim) {
      const { WALL_Y, BEAM_Y } = DoorScene;
      // 門沒開到八成就在門口等（離門 14px）
      const gate = WALL_Y + 14 * w.dir;
      const atGate = w.dir === 1 ? w.y <= gate && w.y > WALL_Y : w.y >= gate && w.y < WALL_Y;
      if (!(atGate && this.sim.door < .8)) w.y -= w.dir * 46 * dt;
      // 走進光束範圍（±9px）就遮住那一顆
      this.map.ph.slice(0, 2).forEach((id, i) => {
        const on = Math.abs(w.y - BEAM_Y[i]) < 9;
        if (on !== this.blocked[i]) { this.blocked[i] = on; this.ev.set(id, on); }
      });
      this.person.style.display = '';
      this.person.setAttribute('cy', w.y.toFixed(1));
      if (w.y < 4 || w.y > 210) { this.walk = null; this.person.style.display = 'none'; }
    } else if (!w) this.person.style.display = 'none';
    requestAnimationFrame(tt => this.frame(tt));
  }
}
