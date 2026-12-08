import type { DeviceInstance, DuctRect, PanelId, QuestionDef, TerminalDef, Wire } from '../model/types';
import { defOf, ROLE_COLOR, PHASE_COLOR, isGroundWire, groundMm2, powerWireClass, meterWireClass, LEAD_TB, DOOR_TB } from '../library';
import { meterText } from '../engine/grader';
import type { Simulator } from '../engine/simulator';
import { routeWire, type Pt } from './routing';
import { spareTerminals } from '../model/preWired';
import { artOf, buildDefs, dimLamp, TB2_LOW, NEEDLE, SEL_ANGLE } from './art';

const NS = 'http://www.w3.org/2000/svg';
const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, cls?: string): SVGElementTagNameMap[K] => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (cls) e.setAttribute('class', cls);
  return e;
};

const text = (x: number, y: number, s: string, size: number, cls: string, anchor?: string): SVGTextElement => {
  const t = el('text', { x, y, 'font-size': size }, cls);
  if (anchor) t.setAttribute('text-anchor', anchor);
  t.textContent = s;
  return t;
};
/** 本體端子（不可接線）由外觀層自己畫的器具 */
const ART_TERMS = new Set(['PT', 'CT', 'WH', 'VARH', 'PFM', 'VM', 'AM', 'VS', 'AS', 'DFL']);

export interface PanelEvents {
  terminalClick(tid: string): void;
  terminalHover(tid: string | null, x: number, y: number): void;
  deviceHover(devId: string | null): void;
  deviceClick(devId: string): void;
  /** 雙擊器具：開設定視窗 */
  deviceOpen(devId: string): void;
  wireClick(wid: string): void;
  wireHover(wid: string | null): void;
  backgroundClick(): void;
  /** 右鍵：按到端子／導線／器具，或空白處（id 為 null） */
  contextMenu(kind: 'terminal' | 'wire' | 'device' | 'blank', id: string | null, x: number, y: number): void;
  /** 滑鼠中鍵：呼叫／收起單線圖（帶游標下的端子與器具） */
  middleClick(tid: string | null, dev: string | null, x: number, y: number): void;
  press(devId: string, down: boolean): void;
  /** 點了哪一只 NFB 的把手（第七題兩只分開投入；其他題目所有 NFB 同進退） */
  nfbToggle(dev: string): void;
  /** TH-RY 本體上的 TEST（跳脫）／RESET（復歸）鈕 */
  thryTrip(devId: string, on: boolean): void;
  canWire(): boolean;
  countAt(tid: string): number;
  viewChanged(): void;
}

interface View { x: number; y: number; k: number }

/** 畫布上的一塊板子：器具板或操作面板，各有原點與是否鏡射 */
interface Board { id: PanelId; x0: number; y0: number; w: number; h: number; mirror: boolean; name: string; note?: string;
  /** 板內器具的垂直位移：讓 TB4 對齊 TB3，但板子外框本身仍與器具板齊平 */
  dy: number }
/** 兩塊板子在畫布上的間距 (mm)：門邊的 TB3、TB4 要靠在一起，過門線才短 */
const BOARD_GAP = 12;

/** 單一面板（器具板 / 操作面板）的 SVG 視圖 */
export class PanelView {
  readonly root: HTMLElement;
  readonly svg: SVGSVGElement;
  private world: SVGGElement;
  private wireLayer!: SVGGElement;
  private hlLayer!: SVGGElement;
  private fxLayer!: SVGGElement;
  /** NFB 上一次的 ON/OFF（只在切換時播把手動畫與電弧） */
  private nfbState = new Map<string, boolean>();
  private magLayer!: SVGGElement;  // 放大中的器具搬到這層，浮在導線之上   // 一次性動畫（過門光點），不被 setHighlight 清掉
  private rubber!: SVGPolylineElement;
  private devices: DeviceInstance[];
  private ducts: DuctRect[];
  /** 兩塊板子排在同一張畫布上，拉線時直接平移過去 */
  private boards: Board[];
  private boardEls = new Map<PanelId, SVGGElement>();
  /** 目前正在繪製的器具所在板子是否鏡射（buildStatic 逐板設定） */
  private mirror = false;
  private termPos = new Map<string, Pt>();
  private termEls = new Map<string, SVGGElement>();
  private termLabels = new Map<string, SVGTextElement>();
  /** 考場引接線要落在哪一點（小端子台為上排螺絲，其餘為端子本身） */
  private preAnchor = new Map<string, Pt>();
  /** 導線離開端子的第一個轉折點：朝器具外側直出，不從其他端子頭上跨過去 */
  private termExit = new Map<string, Pt>();
  private spares: Set<string>;
  private deviceEls = new Map<string, SVGGElement>();
  private view: View = { x: 0, y: 0, k: 1 };
  private sim: Simulator | null = null;
  private pendingTid: string | null = null;
  private wires: Wire[] = [];
  private knownWireIds = new Set<string>();
  private pointers = new Map<number, Pt>();
  private drag: { start: Pt; view: View; moved: boolean; target: Element | null; dev: string | null; cap?: boolean } | null = null;
  private pinchDist = 0;
  private hoverTid: string | null = null;
  private hoverDev: string | null = null;
  /** 端子在哪一塊板子（磁吸只找與起點同一塊板的端子） */
  private termPanel = new Map<string, PanelId>();
  /** 拉線中磁吸到的端子（游標附近最近的可接端子）；點任何地方都等於點它 */
  private snapTid: string | null = null;
  private snapRing: SVGCircleElement | null = null;
  /** 游標最後位置（client 座標）；離開畫布為 null。邊緣平移與磁吸用 */
  private lastPtr: { x: number; y: number; mouse: boolean } | null = null;
  private edgeRaf = 0;
  private edgeLast = 0;
  private edgeSince = 0;
  /** 導線走線（不含端子端點），放大器具時只重算首尾點 */
  private wireRoutes = new Map<string, { a: string; b: string; mid: Pt[] }>();
  /** 滑過的器具原地放大 */
  private magDev: string | null = null;
  private magScale = 1;
  private magCenter: Pt = { x: 0, y: 0 };
  private magNext: Node | null = null;
  private magParent: Node | null = null;
  /** 點器具固定放大（取代原本的 HTML 接點面板） */
  private pinnedDev: string | null = null;
  private magTimer = 0;
  private hoverWire: string | null = null;
  /** 第八題（有比壓器／比流器的儀表盤）：導線依回路上色、主線路直走 */
  private readonly hasMeters: boolean;
  /** 指針目前的角度（阻尼用）、瓦時計圓盤的角度與計量器累計 */
  private needles = new Map<string, number>();
  private discs = new Map<string, { a: number; reg: number }>();

  constructor(container: HTMLElement, readonly q: QuestionDef, private ev: PanelEvents) {
    this.spares = spareTerminals(q);
    this.hasMeters = q.devices.some(d => d.kind === 'PT' || d.kind === 'CT');
    let x0 = 0;
    this.boards = (['device', 'operator'] as PanelId[]).filter(id => q.panels[id]).map(id => {
      const P = q.panels[id];
      const b: Board = { id, x0, y0: 0, w: P.w, h: P.h, mirror: !!P.mirror, name: P.name, note: P.note, dy: 0 };
      x0 += P.w + BOARD_GAP;
      return b;
    });
    const boardOf = (id: PanelId) => this.boards.find(b => b.id === id)!;
    // 操作面板的器具整體上下平移，讓 TB4 與 TB3 的腳位對齊（同號腳位為過門線）；板子外框仍與器具板齊平
    const tb3 = q.devices.find(d => DOOR_TB.has(d.kind) && d.panel === 'device');
    const tb4 = q.devices.find(d => DOOR_TB.has(d.kind) && d.panel === 'operator');
    if (tb3 && tb4) boardOf('operator').dy = tb3.y - tb4.y;
    const mx = (b: Board, x: number, w: number) => b.mirror ? b.x0 + b.w - x - w : b.x0 + x;
    this.devices = q.devices.map(d => { const b = boardOf(d.panel); return { ...d, x: mx(b, d.x, d.w ?? defOf(d.kind).w), y: b.y0 + b.dy + d.y }; });
    this.ducts = q.ducts.map(d => { const b = boardOf(d.panel); return { ...d, x: mx(b, d.x, d.w), y: b.y0 + b.dy + d.y }; });

    this.root = container;
    const note = this.boards.map(b => b.note).filter(Boolean).join('；');
    container.innerHTML = `<div class="panel-head"><span class="name">${this.boards.map(b => b.name).join('　|　')}</span>${note ? `<span class="note">${note}</span>` : ''}</div>
      <div class="zoom"><button data-z="in" title="放大">＋</button><button data-z="out" title="縮小">－</button><button data-z="fit" title="置中 (F)">⤢</button></div>`;
    this.svg = el('svg', { xmlns: NS });
    this.svg.appendChild(buildDefs());
    this.world = el('g', {}, 'world');
    this.svg.appendChild(this.world);
    this.buildStatic();
    container.appendChild(this.svg);
    for (const g of this.svg.querySelectorAll<SVGGElement>('g.term')) this.termEls.set(g.getAttribute('data-tid')!, g);
    container.querySelectorAll<HTMLButtonElement>('[data-z]').forEach(b => b.onclick = () => {
      const z = b.dataset.z;
      if (z === 'fit') this.fit(); else this.zoomBy(z === 'in' ? 1.3 : 1 / 1.3);
    });
    this.bindPointer();
    requestAnimationFrame(() => this.fit(false));
    new ResizeObserver(() => this.fit(false)).observe(container);
  }

  /* ================= 靜態繪製 ================= */
  private buildStatic(): void {
    for (const b of this.boards) {
      const g = el('g', { 'data-board': b.id }, 'board-group');
      g.appendChild(el('rect', { x: b.x0, y: b.y0, width: b.w, height: b.h, rx: 4 }, 'board'));
      g.appendChild(text(b.x0 + b.w / 2, b.y0 - 10, b.name, 12, 'board-title'));
      // 第二個箱體（ATS 盤）與箱體之間的導線管：畫在器具底下
      for (const x of this.q.extra ?? []) {
        if (x.panel !== b.id) continue;
        const ex = b.mirror ? b.x0 + b.w - x.x - x.w : b.x0 + x.x, ey = b.y0 + b.dy + x.y;
        if (x.kind === 'window') {
          // 門上的視窗（關門後看得到器具板上的瓦時計、乏時計）
          g.appendChild(el('rect', { x: ex, y: ey, width: x.w, height: x.h, rx: 3 }, 'door-window'));
          if (x.name) g.appendChild(text(ex + x.w / 2, ey + x.h / 2 + 2, x.name, 5.5, 'device-sub'));
          continue;
        }
        g.appendChild(el('rect', { x: ex, y: ey, width: x.w, height: x.h, rx: x.kind === 'board' ? 4 : 2 }, x.kind === 'board' ? 'board' : 'conduit'));
        if (x.name) g.appendChild(x.kind === 'board' ? text(ex + x.w / 2, ey - 6, x.name, 10, 'board-title') : text(ex + x.w + 4, ey + x.h / 2 + 2, x.name, 6, 'device-sub', 'start'));
      }
      for (const d of this.ducts) if (d.panel === b.id) g.appendChild(el('rect', { x: d.x, y: d.y, width: d.w, height: d.h, rx: 1 }, 'duct'));
      this.mirror = b.mirror;
      for (const d of this.devices) if (d.panel === b.id) g.appendChild(this.drawDevice(d));
      this.world.appendChild(g);
      this.boardEls.set(b.id, g);
    }
    this.drawPreWired();
    this.wireLayer = el('g', {}, 'wires');
    this.hlLayer = el('g', {}, 'hl-layer');
    this.fxLayer = el('g', {}, 'fx-layer');
    this.magLayer = el('g', {}, 'mag-layer');
    this.rubber = el('polyline', {}, 'rubber');
    this.rubber.style.display = 'none';
    this.world.append(this.wireLayer, this.hlLayer, this.magLayer, this.fxLayer, this.rubber);
  }

  /** 考場已引接線（器具本體端子 → 無編號小 TB）：灰色虛線，只畫本面板內、非過門線的 passThrough */
  private drawPreWired(): void {
    const g = el('g', {}, 'prewires');
    const devOf = (tid: string) => tid.slice(0, tid.lastIndexOf('.'));
    const SIMPLE = new Set(['PB', 'PL', 'BZ', 'THRY', 'COS', 'LC', 'LC2', 'ELEC', 'FS', 'BS', 'CNT', 'LS', 'PH', 'WH', 'VARH', 'PFM', 'VM', 'AM', 'VS', 'AS', 'PT', 'DFL']);
    const cables = new Map<string, { dev: string; xs: number[]; y: number; sx: number[] }>();
    const tbvFeed = new Map<string, { src: DeviceInstance; ys: number[]; x: number }>();
    const kindOf = (tid: string) => this.devices.find(d => d.id === devOf(tid))?.kind;
    for (const p of this.q.passThrough) {
      if (p.a.startsWith('TB3.') || p.b.startsWith('TB3.')) continue;
      // 第七題：ATS 盤的引線走盤內線槽與導線管到 TB2／TB1，逐條畫只會糊成一團（端子台上有編號可對照）
      if ([p.a, p.b].some(t => { const k = kindOf(t); return k === 'TBL' || k === 'ATS'; })) continue;
      // 燈／按鈕／BZ：本體到小 TB 畫成一條短纜，不畫 2～4 條交叉虛線
      const src = this.devices.find(d => d.id === devOf(p.a));
      const dst = this.devices.find(d => d.id === devOf(p.b));
      // 第八題：NFB 負載側 → TB1（主線路，依相色）；TB1 → TB6 的 R S T 另外畫成一條纜線
      if (src && dst && (src.kind === 'NFB' || src.kind === 'NFB2') && dst.kind === 'TB3P') {
        const a = this.termPos.get(p.a), b = this.preAnchor.get(p.b);
        const ph = defOf(dst.kind).terminals.find(t => `${dst.id}.${t.id}` === p.b)?.phase;
        if (a && b && ph) {
          const my = (a.y + b.y) / 2, dd = `M${a.x},${a.y} L${a.x},${my} L${b.x},${my} L${b.x},${b.y}`;
          g.appendChild(el('path', { d: dd }, 'mainlead-case'));
          g.appendChild(el('path', { d: dd, stroke: PHASE_COLOR[ph] }, 'mainlead'));
        }
        continue;
      }
      if (src && dst && src.kind === 'TB3P' && dst.kind === 'TB10V') {
        const b = this.preAnchor.get(p.b);
        if (b) (tbvFeed.get(src.id + '>' + dst.id) ?? tbvFeed.set(src.id + '>' + dst.id, { src, ys: [], x: b.x }).get(src.id + '>' + dst.id)!).ys.push(b.y);
        continue;
      }
      // 比流器二次側 → 直立端子台：橫向出線
      if (src && dst && dst.kind === 'TB10V') {
        const a = this.termPos.get(p.a), b = this.preAnchor.get(p.b);
        if (a && b) { const dx = Math.max(10, Math.abs(b.x - a.x) * .45) * Math.sign(b.x - a.x); g.appendChild(el('path', { d: `M${a.x},${a.y} C${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}` }, 'prewire')); }
        continue;
      }
      if (src && SIMPLE.has(src.kind)) {
        const b = this.preAnchor.get(p.b) ?? this.termPos.get(p.b);
        if (!b) continue;
        const c = cables.get(src.id) ?? { dev: src.id, xs: [], y: b.y, sx: [] as number[] };
        c.xs.push(b.x); c.y = Math.min(c.y, b.y); cables.set(src.id, c);
        const a = this.termPos.get(p.a); if (a) c.sx.push(a.x);
        continue;
      }
      const a = this.preAnchor.get(p.a) ?? this.termPos.get(p.a);
      const b = this.preAnchor.get(p.b) ?? this.termPos.get(p.b);
      if (!a || !b) continue;
      // 上下正對（變壓器 → TB6／TB5）：直線；否則畫一條下垂的曲線
      const dy = Math.max(6, Math.abs(b.y - a.y) * 0.5);
      g.appendChild(el('path', { d: Math.abs(a.x - b.x) < .5 ? `M${a.x},${a.y} L${b.x},${b.y}` : `M${a.x},${a.y} C${a.x},${a.y + dy} ${b.x},${b.y - dy} ${b.x},${b.y}` }, 'prewire'));
    }
    for (const c of cables.values()) {
      const d = this.devices.find(x => x.id === c.dev)!;
      const { w, h } = this.geom(d);
      // 燈／按鈕從本體底緣中央出線；TH-RY 從接點座（95/96/98）下方出線
      // 引接端子台在器具上方（第八題：VS／AS、D-F、比壓器）就從本體上緣出線
      const above = c.y < d.y;
      const x0 = (d.kind === 'THRY' || d.kind === 'PT') && c.sx.length ? (Math.min(...c.sx) + Math.max(...c.sx)) / 2 : d.x + w / 2, y0 = above ? d.y : d.y + h;
      const x1 = (Math.min(...c.xs) + Math.max(...c.xs)) / 2, y1 = above ? c.y + 2 : c.y - 2;
      const my = (y0 + y1) / 2;
      g.appendChild(el('path', { d: `M${x0},${y0} L${x0},${my} L${x1},${my} L${x1},${y1}` }, 'prewire cable'));
    }
    // TB1 → TB6 的 R S T：從端子台側邊拉一條纜線過去，末端分到三格
    for (const f of tbvFeed.values()) {
      const { w } = this.geom(f.src);
      const right = f.x > f.src.x, x0 = right ? f.src.x + w : f.src.x, y0 = f.src.y + 12;
      const lo = Math.min(...f.ys), hi = Math.max(...f.ys), bx = f.x + (right ? -7 : 7), mx = f.x + (right ? -16 : 16);
      g.appendChild(el('path', { d: `M${x0},${y0} L${mx},${y0} L${mx},${(lo + hi) / 2} L${bx},${(lo + hi) / 2}` }, 'prewire cable'));
      g.appendChild(el('path', { d: `M${bx},${lo} L${bx},${hi} ` + f.ys.map(y => `M${bx},${y} L${f.x},${y}`).join(' ') }, 'prewire cable'));
    }
    // 主電源（考場已配妥）：電源 → TB1 → NFB 電源側，依電工法規 R 紅、S 白、T 黑
    // 第七題有兩組（TB5 → NFB1、TB6 → NFB2）：依序一對一，電源從端子台上方引入
    const tb1s = this.devices.filter(d => d.kind === 'TB1'), nfbs = this.devices.filter(d => d.kind === 'NFB' || d.kind === 'NFB2');
    const multi = tb1s.length > 1;
    for (const [i, tb1] of tb1s.entries()) {
      const nfb = multi ? nfbs[i] : nfbs[0];
      const b0 = this.boards.find(x => x.id === tb1.panel)!;
      const b = multi ? { ...b0, y0: tb1.y - 17 } : b0;
      for (const [k, ph] of [['A', 'R'], ['B', 'S'], ['C', 'T']] as const) {
        const p = this.termPos.get(`${tb1.id}.${k}`); if (!p) continue;
        const q = nfb && this.termPos.get(`${nfb.id}.電源${k}`);
        if (nfb?.kind === 'NFB2' && !q) continue;   // 單相：TB1 第三格沒有用到
        const segs: string[] = [];
        if (this.q.tb1AfterNfb && nfb && q) {
          // 第四題：電源 → 主開關 NFB3 電源側；NFB3 負載側 → TB1（再分到 NFB1／NFB2，不畫）
          const l = this.termPos.get(`${nfb.id}.${k}`);
          segs.push(`M${q.x},${b.y0 + 3} L${q.x},${q.y}`);
          if (l) segs.push(`M${l.x},${l.y} L${l.x},${(l.y + p.y) / 2} L${p.x},${(l.y + p.y) / 2} L${p.x},${p.y}`);
        } else {
          segs.push(`M${p.x},${b.y0 + 3} L${p.x},${p.y}`);
          if (q) segs.push(`M${p.x},${p.y} L${p.x},${(p.y + q.y) / 2} L${q.x},${(p.y + q.y) / 2} L${q.x},${q.y}`);
        }
        for (const dd of segs) {
          g.appendChild(el('path', { d: dd }, 'mainlead-case'));
          g.appendChild(el('path', { d: dd, stroke: PHASE_COLOR[ph] }, 'mainlead'));
        }
      }
    }
    this.drawMotor(g);
    this.world.appendChild(g);
  }

  /** 主電路端子台下排引出到電動機：TB2（Y-Δ 六線 U V W X Y Z）或 TB4M（直接起動三線 U V W）；G 格下排以綠黃線接電動機外殼，上排到 G 端子板那條由考生接 */
  private drawMotor(g: SVGGElement): void {
    const tbs = this.devices.filter(d => d.kind === 'TB2' || d.kind === 'TB4M' || d.kind === 'TB4W');
    tbs.forEach((tb, i) => this.drawMotorAt(g, tb, tb.kind === 'TB2' ? ['U', 'V', 'W', 'X', 'Y', 'Z', 'G'] : ['U', 'V', 'W', 'G'], 'G', i, tb.kind === 'TB2' ? '3φ Y-Δ' : `3φ ${tb.desc ?? ''}`));
  }
  private drawMotorAt(g: SVGGElement, tb2: DeviceInstance, ids: string[], gId: string, idx: number, sub: string): void {
    const b = this.boards.find(x => x.id === tb2.panel)!;
    const leads = ids.map(id => ({ id, p: this.termPos.get(`${tb2.id}.${id}`) })).filter(l => l.p) as { id: string; p: Pt }[];
    if (!leads.length) return;
    const { w } = this.geom(tb2);
    const bottom = b.y0 + b.h;
    // 電動機預設放在端子台右側、板子底部；那個位置被別的器具占用時，改畫到箱外（端子台正下方）
    const mx0 = tb2.x + w + 22, bw = 44, bh = 24;
    const taken = this.devices.some(d => {
      if (d.id === tb2.id || d.panel !== tb2.panel) return false;
      const g2 = this.geom(d);
      return d.x < mx0 + bw + 2 && mx0 - 2 < d.x + g2.w && d.y < bottom - 6 && bottom - 72 < d.y + g2.h;
    });
    const bx = taken ? tb2.x + w / 2 - bw / 2 : mx0, by = taken ? bottom + 62 : bottom - 30;
    const cx = bx + bw / 2, cy = by - 19;   // 端子盒貼在電動機底部
    // 引線：最左邊那條走最低，彼此不交叉
    leads.forEach((l, j) => {
      const x0 = l.p.x, y0 = tb2.y + TB2_LOW;
      const isG = l.id === gId;
      const d = taken
        ? `M${x0},${y0} L${x0},${bottom + 5 + Math.abs(x0 - cx) * .2} L${cx + (j - (leads.length - 1) / 2) * 5},${bottom + 5 + Math.abs(x0 - cx) * .2} L${cx + (j - (leads.length - 1) / 2) * 5},${cy - 20}`
        : `M${x0},${y0} L${x0},${bottom - 6 - j * 2.6} L${bx},${bottom - 6 - j * 2.6}`;
      g.appendChild(el('path', { d }, isG ? 'motorlead ground' : 'motorlead'));
    });
    g.appendChild(el('circle', { cx, cy, r: 22 }, 'motor-body'));
    g.appendChild(el('rect', { x: bx, y: by, width: bw, height: bh, rx: 2 }, 'motor-box'));
    g.appendChild(text(bx + bw / 2, by + bh / 2 + 1.6, '端子盒', 4, 'motor-text'));
    g.appendChild(text(cx, cy - 1, tb2.kind === 'TB2' ? 'IM' : `M${idx + 1}`, 9, 'motor-text'));
    g.appendChild(text(cx, cy + 8, sub, 4.2, 'motor-text'));
  }

  /**
   * 直接拉的接地線怎麼走：到 G 端子板的線先走到銅排上方的一條「車道」再落進螺絲（第 n 顆螺絲用第 n 條車道，彼此不重疊）；
   * 其餘（G ↔ E、E3 → 電極棒）走 L 形。車道在銅排上緣之上；有線來自底排端子台（不比銅排高）時，還要高過那顆端子台。
   */
  private groundPath(w: Wire, a: Pt, b: Pt): Pt[] {
    const devOf = (t: string) => this.devices.find(d => d.id === t.slice(0, t.lastIndexOf('.')));
    const da = devOf(w.a), db = devOf(w.b);
    const aBar = da?.kind === 'GBAR', bBar = db?.kind === 'GBAR';
    if (!this.hasMeters && aBar !== bBar && da && db && (aBar ? db : da).kind !== 'EBAR') {
      const [g, p, bar] = aBar ? [a, b, da] : [b, a, db];
      const n = Math.max(0, defOf('GBAR').terminals.findIndex(t => `${bar.id}.${t.id}` === (aBar ? w.a : w.b)));
      // 車道的基準高度：這塊銅排上所有接地線共用（不然從上面下來的線會和底排端子台上來的線交叉）
      let base = bar.y;
      for (const x of this.wires) {
        const xa = devOf(x.a), xb = devOf(x.b);
        const other = xa?.id === bar.id ? xb : xb?.id === bar.id ? xa : null;
        const tp = other && this.termPos.get(xa?.id === bar.id ? x.b : x.a);
        if (other && tp && other.kind !== 'EBAR' && other.kind !== 'GBAR' && tp.y > bar.y - 12) base = Math.min(base, other.y);
      }
      const lane = base - 4 - n * 3;
      const pts = [p, { x: p.x, y: lane }, { x: g.x, y: lane }, g];
      return aBar ? pts.reverse() : pts;
    }
    return Math.abs(a.x - b.x) < .5 ? [a, b] : [a, { x: a.x, y: b.y }, b];
  }

  private geom(d: DeviceInstance) {
    const def = defOf(d.kind);
    return { def, w: d.w ?? def.w, h: d.h ?? def.h };
  }
  private tx(t: TerminalDef, w: number): number { return this.mirror ? w - t.x : t.x; }

  private drawDevice(d: DeviceInstance): SVGGElement {
    const { def, w, h } = this.geom(d);
    // 外層用 transform 屬性定位（CSS 不能對它下 transform）；內層 .mag 沒有屬性 transform，滑過時用 CSS scale 原地放大
    const og = el('g', { transform: `translate(${d.x},${d.y})`, 'data-dev': d.id }, 'device');
    const g = el('g', {}, 'mag');
    og.appendChild(g);
    const label = d.label ?? d.id;
    const bodyCls = 'body' + (d.display ? ' display' : '');

    artOf(d.kind)(g, d, {
      q: this.q, def, w, h, tx: t => this.tx(t, w), mirror: this.mirror, label, bodyCls, spares: this.spares, flip: d.flip,
      anchor: (tid, x, y) => this.preAnchor.set(tid, { x: d.x + x, y: d.y + y }),
    });

    // 端子
    for (const t of def.terminals) {
      const tid = `${d.id}.${t.id}`;
      if (this.spares.has(tid)) continue;
      const tx = this.tx(t, w);
      const ty = d.flip ? h - t.y : t.y;
      this.termPos.set(tid, { x: d.x + tx, y: d.y + ty });
      this.termPanel.set(tid, d.panel);
      // 出線方向：端子最靠近器具的哪一邊，就從那一邊直出到器具外 8mm，再去找線槽
      {
        const EXIT = 8;
        const side = [['l', tx], ['r', w - tx], ['t', ty], ['b', h - ty]].sort((p, q) => (p[1] as number) - (q[1] as number))[0][0];
        const ex = side === 'l' ? -EXIT : side === 'r' ? w + EXIT : tx;
        const ey = side === 't' ? -EXIT : side === 'b' ? h + EXIT : ty;
        this.termExit.set(tid, { x: d.x + ex, y: d.y + ey });
      }
      const wireable = t.wireable !== false && !d.display;
      // 燈／按鈕／BZ 本體上的接點由考場引接到小 TB，本體上不畫方塊與字樣（位置仍登記給引接線用）
      if (!wireable && (d.kind === 'PB' || d.kind === 'PL' || d.kind === 'BZ' || d.kind === 'COS' || d.kind === 'TB2' || d.kind === 'TB4M' || d.kind === 'TB4W' || d.kind === 'CNT' || d.kind === 'LS' || d.kind === 'TRREC' || d.kind === 'PH')) continue;
      // 第八題的電表、比壓器、比流器二次側、切換開關、D-F：本體端子已引接到端子台，螺絲與端子名由外觀層畫
      if (!wireable && ART_TERMS.has(d.kind)) continue;
      // TH-RY 的 95/96/98 由考場引接到下方小 TB：本體只畫接點座，不畫點與字
      if (!wireable && d.kind === 'THRY' && t.role !== 'main') continue;
      const tg = el('g', { 'data-tid': tid, transform: `translate(${tx},${ty})` }, 'term' + (wireable ? '' : ' main'));
      if (wireable) {
        tg.appendChild(el('circle', { cx: 0, cy: 0, r: 7 }, 'hit'));   // 透明點擊區：把點與環之間的死區補起來
        tg.appendChild(el('circle', { cx: 0, cy: 0, r: 5.4 }, 'halo'));
        tg.appendChild(el('circle', { cx: 0, cy: 0, r: 5.4 }, 'ring'));
        // 端子就畫螺絲：螺絲頭＋十字槽
        const screw = el('g', {}, 'dot');
        screw.appendChild(el('circle', { cx: 0, cy: 0, r: 3.4 }, 'screw-head'));
        screw.appendChild(el('path', { d: 'M-1.7,.5 L2.3,.5 M.5,-1.7 L.5,2.3' }, 'screw-slot-hi'));
        screw.appendChild(el('path', { d: 'M-2,0 L2,0 M0,-2 L0,2' }, 'screw-slot'));
        tg.appendChild(screw);
      } else {
        if (d.kind === 'MC' || d.kind === 'THRY' || d.kind === 'THRY2' || d.kind === 'NFB' || d.kind === 'NFB2') tg.appendChild(el('circle', { cx: 0, cy: 0, r: 4 }, 'hit'));
        else tg.appendChild(el('rect', { x: -2.2, y: -2.2, width: 4.4, height: 4.4, rx: .6, fill: t.phase ? PHASE_COLOR[t.phase] : ROLE_COLOR[t.role] }, 'dot'));
      }
      g.appendChild(tg);
      // 標籤
      if (t.label && !LEAD_TB.has(d.kind) && d.kind !== 'TBLD') {
        const socket8 = d.kind === 'TR' || d.kind === 'TRF' || d.kind === 'RY' || d.kind === 'MR' || d.kind === 'TRI' || d.kind === 'TRN';
        const isTB = DOOR_TB.has(d.kind);
        const inner = d.kind === 'PB' || d.kind === 'PL' || d.kind === 'BZ';
        const size = d.kind === 'TBL' ? 3.9 : wireable ? (isTB ? 5 : 4.2) : 3.6;
        let lx = tx, ly = t.y + 8, anchor = 'middle';
        if (isTB) { lx = w / 2; ly = t.y + 1.8; anchor = 'middle'; }
        else if ((d.kind === 'MC' || d.kind === 'MCP') && (t.role === 'a' || t.role === 'b')) { ly = t.y - 5.2; }
        else if ((d.kind === 'MC' || d.kind === 'MCP') && t.role === 'coil') { lx = tx + (tx < w / 2 ? 9 : -9); ly = t.y + 1.6; anchor = tx < w / 2 ? 'start' : 'end'; }
        else if (inner) { ly = t.y < h / 2 ? t.y - 5 : t.y + 8.5; }
        else if (socket8) { ly = t.y < h / 2 ? t.y + 13 : t.y - 10; }   // 編號印在端子排與圓座之間
        else if (d.kind === 'LC' || d.kind === 'LC2') { ly = t.y + 9.5; }   // 61F-G 端子名印在端子排下緣
        else if (d.kind === 'KR' || d.kind === 'RY3') {
          // 外側欄的編號標在螺絲旁；上下排中間兩顆（1、10／6、7）彼此太近，改標在端子外側（上排往上、下排往下）
          if (Math.abs(tx - w / 2) < 12) { ly = t.y < h / 2 ? t.y - 6.6 : t.y + 9.6; }
          else { lx = tx + (tx < w / 2 ? 7.5 : -7.5); ly = t.y + 1.6; anchor = tx < w / 2 ? 'start' : 'end'; }
        }
        else if (d.kind === 'TBL') { ly = h / 2 + 1.4; }   // 編號印在兩排螺絲之間的號碼條上
        else if (d.kind === 'CT') { lx = tx - 8; ly = t.y + 1.6; anchor = 'end'; }   // K／L 標在穿線口左側
        else if (t.phase) { lx = tx - 6.5; ly = t.y + 1.6; anchor = 'end'; }   // R/S/T 標在螺絲左側，不被引線壓到
        const lbl = text(lx, ly, t.short ?? t.label, size, wireable ? 'term-label' : 'term-sub', anchor);
        if (inner || socket8 || d.kind === 'KR' || d.kind === 'RY3' || (d.kind === 'MC' && !wireable) || (d.kind === 'MCP' && t.role === 'mainw')) lbl.style.fill = '#e9ecf0';   // CSS 的 .term-label fill 會蓋過屬性，要用 style
        g.appendChild(lbl);
        this.termLabels.set(tid, lbl);
      }
    }
    this.deviceEls.set(d.id, og);
    return og;
  }


  /** NFB 投入／切離瞬間，三極負載側各閃一下電弧 */
  private nfbArc(dev: string): void {
    for (const k of ['A', 'B', 'C']) {
      const p = this.termPos.get(`${dev}.${k}`); if (!p) continue;
      const c = el('circle', { cx: p.x, cy: p.y - 14, r: 2.6 }, 'nfb-arc');
      this.fxLayer.appendChild(c);
      setTimeout(() => c.remove(), 320);
    }
  }

  /* ================= 導線 ================= */
  setWires(wires: Wire[], selected: string | null): void {
    this.wires = wires;
    this.wireLayer.replaceChildren();
    this.wireRoutes.clear();
    const counts = new Map<string, number>();
    for (const w of wires) {
      counts.set(w.a, (counts.get(w.a) ?? 0) + 1);
      counts.set(w.b, (counts.get(w.b) ?? 0) + 1);
      const a = this.termPos.get(w.a), b = this.termPos.get(w.b);
      if (!a || !b) continue;
      // 先從端子直出到器具外側，再由外側點走線槽；最後一段同樣從外側直進端子
      const ea = this.termExit.get(w.a) ?? a, eb = this.termExit.get(w.b) ?? b;
      // 接地線（綠線，線徑依題目）不進線槽，直接拉：G ↔ E 拉到箱外的接地極，電動機外殼、E3 拉到 G 端子板
      const gnd = isGroundWire(this.q, w);
      const mw = this.hasMeters ? meterWireClass(this.q, w) : null;
      // 考生要配的主電路線：直流煞車 3.5mm² 藍、變壓器電源側 3.5mm² 黑；第八題的主線路 8mm² 黑
      const pc = gnd ? null : powerWireClass(this.devices, w);
      // 第八題：主線路不進線槽，上下直走、中途轉折一次；二次側與外殼的接地線（2mm² 綠）走線槽，只有 G ↔ E、負載外殼直接拉
      const onLead = (t: string) => { const k = this.devices.find(d => d.id === t.slice(0, t.lastIndexOf('.')))?.kind; return !!k && LEAD_TB.has(k); };
      const direct = gnd && !(this.hasMeters && (onLead(w.a) || onLead(w.b)));
      const my = (a.y + b.y) / 2;
      const mid = direct ? this.groundPath(w, a, b)
        : this.hasMeters && pc === 'ac' ? (Math.abs(a.x - b.x) < .5 ? [a, b] : [a, { x: a.x, y: my }, { x: b.x, y: my }, b])
        : routeWire(ea, eb, this.ducts.filter(d => d.panel === w.panel), w.id);
      this.wireRoutes.set(w.id, { a: w.a, b: w.b, mid });
      const pts = this.wirePoints(w.id)!;
      // 點擊區只到出線點為止，端子本身不被導線蓋住（第二條線才點得到端子）
      const hit = el('polyline', { points: mid.map(p => `${p.x},${p.y}`).join(' '), 'data-wire': w.id }, 'wire-hit');
      // 接地線依線徑畫粗細；滑鼠停在線上顯示線徑
      const mm2 = gnd ? groundMm2(this.q, w) : null;
      if (mm2) { const tt = el('title', {}); tt.textContent = `接地線 ${mm2}mm² 綠線`; hit.appendChild(tt); }
      const gCls = !gnd ? '' : mm2 ? ` ground g${Math.round(mm2 * 10)}` : direct ? ' ground' : ' ground thin';
      const line = el('polyline', { points: pts, 'data-wire': w.id }, 'wire' + gCls + (pc ? ` pw-${pc}` : '') + (pc && this.hasMeters ? ' pw-8' : '') + (mw && !gnd && !pc ? ` w-${mw}` : '') + (w.id === selected ? ' sel' : '') + (w.id === this.hoverWire ? ' hover' : ''));
      const ph = this.sim?.terminalPhase(w.a);
      if (ph) line.classList.add('live-' + ph);
      this.wireLayer.append(hit, line);
      if (!this.knownWireIds.has(w.id) && this.knownWireIds.size > 0) {
        const len = line.getTotalLength();
        line.style.strokeDasharray = `${len}`;
        line.style.strokeDashoffset = `${len}`;
        line.classList.add('draw');
        requestAnimationFrame(() => { line.style.strokeDashoffset = '0'; });
        setTimeout(() => { line.style.strokeDasharray = ''; line.classList.remove('draw'); }, 400);
      }
    }
    this.knownWireIds = new Set(wires.map(w => w.id));
    if (this.knownWireIds.size === 0) this.knownWireIds.add('__init__');
    for (const [tid, g] of this.termEls) g.classList.toggle('full', (counts.get(tid) ?? 0) >= 2);
  }

  setPending(tid: string | null): void {
    if (this.pendingTid) this.termEls.get(this.pendingTid)?.classList.remove('pending');
    this.pendingTid = tid;
    this.setSnap(null);
    if (tid && this.termEls.has(tid)) {
      this.termEls.get(tid)!.classList.add('pending');
      // 拉線中不做滑過放大（端子不會在游標下跳動），改靠磁吸選端子；點器具固定放大的不受影響
      if (!this.pinnedDev) { clearTimeout(this.magTimer); this.setMagnify(null); }
      if (this.lastPtr) this.updatePending(this.lastPtr.x, this.lastPtr.y); else this.rubber.style.display = 'none';
      if (!this.edgeRaf) { this.edgeLast = performance.now(); this.edgeSince = 0; this.edgeRaf = requestAnimationFrame(this.edgeLoop); }
    } else {
      this.rubber.style.display = 'none';
      if (this.hoverTid) { this.setHoverTerminal(null); this.ev.terminalHover(null, 0, 0); }
    }
  }

  /* ================= 拉線中：磁吸與邊緣平移 ================= */
  /** 磁吸半徑（畫面像素）：游標離端子這麼近就吸過去 */
  private static readonly SNAP_PX = 26;
  /** 游標附近最近的可接端子：同一塊板、未滿 2 條、不是起點 */
  private nearestTerm(cx: number, cy: number): string | null {
    const from = this.pendingTid; if (!from) return null;
    const panel = this.termPanel.get(from);
    const pt = this.clientToWorld(cx, cy);
    const max = PanelView.SNAP_PX / this.view.k;
    let best: string | null = null, bd = max * max;
    for (const [tid, g] of this.termEls) {
      if (tid === from || this.termPanel.get(tid) !== panel) continue;
      if (g.classList.contains('main') || g.classList.contains('full')) continue;
      const p = this.termVisualPos(tid)!;
      const d = (p.x - pt.x) ** 2 + (p.y - pt.y) ** 2;
      if (d < bd) { bd = d; best = tid; }
    }
    return best;
  }
  private setSnap(tid: string | null): void {
    if (tid === this.snapTid) return;
    if (this.snapTid) this.termEls.get(this.snapTid)?.classList.remove('snap');
    this.snapTid = tid;
    if (tid) this.termEls.get(tid)?.classList.add('snap');
    else { this.snapRing?.remove(); this.snapRing = null; }
  }
  /** 橡皮筋線跟到游標；附近有可接端子就吸過去，並把它當成滑到的端子（提示框顯示它是誰） */
  private updatePending(cx: number, cy: number): void {
    if (!this.pendingTid) return;
    const a = this.termVisualPos(this.pendingTid); if (!a) return;
    const snap = this.ev.canWire() ? this.nearestTerm(cx, cy) : null;
    const changed = snap !== this.snapTid;
    this.setSnap(snap);
    const sp = snap ? this.termVisualPos(snap)! : null;
    if (sp) {
      // 吸附圈：畫面上固定大小（全景時螺絲很小也看得到）
      if (!this.snapRing) { this.snapRing = el('circle', {}, 'snap-ring'); this.fxLayer.appendChild(this.snapRing); }
      this.snapRing.setAttribute('cx', String(sp.x)); this.snapRing.setAttribute('cy', String(sp.y));
      this.snapRing.setAttribute('r', String(Math.max(6.5, 11 / this.view.k)));
    }
    if (changed || snap) {
      if (snap !== this.hoverTid) this.setHoverTerminal(snap);
      // 提示框釘在端子旁（不是游標旁），邊緣平移時跟著端子走
      const r = this.svg.getBoundingClientRect();
      if (sp) this.ev.terminalHover(snap, r.left + this.view.x + sp.x * this.view.k, r.top + this.view.y + sp.y * this.view.k);
      else if (changed) this.ev.terminalHover(null, 0, 0);
    }
    const end = sp ?? this.clientToWorld(cx, cy);
    this.rubber.setAttribute('points', `${a.x},${a.y} ${end.x},${end.y}`); this.rubber.style.display = '';
  }
  /** 兩塊板子加上箱外器具的範圍（置中與邊緣平移的邊界） */
  private contentBounds(): { x: number; y: number; w: number; h: number } {
    const x = Math.min(...this.boards.map(b => b.x0)), y = Math.min(...this.boards.map(b => b.y0));
    const x2 = Math.max(...this.boards.map(b => b.x0 + b.w));
    const y2 = Math.max(...this.boards.map(b => b.y0 + b.h), ...this.devices.map(d => d.y + (d.h ?? defOf(d.kind).h) + 12));
    return { x, y, w: x2 - x, h: y2 - y };
  }
  /**
   * 邊緣平移：只在拉線中、滑鼠（非觸控）停在畫布內緣 44px 內超過 0.15 秒才啟動；越靠邊越快，
   * 板子邊緣露出來就停。游標離開畫布（到側欄、工具列、縮放鈕）即停。
   */
  private edgeLoop = (now: number): void => {
    this.edgeRaf = 0;
    if (!this.pendingTid) return;
    this.edgeRaf = requestAnimationFrame(this.edgeLoop);
    const dt = Math.min(.05, (now - this.edgeLast) / 1000); this.edgeLast = now;
    const p = this.lastPtr;
    if (!p || !p.mouse || this.drag || this.flying || !this.ev.canWire()) { this.edgeSince = 0; return; }
    const r = this.svg.getBoundingClientRect(), E = 44;
    const f = (d: number) => d < E ? Math.pow(1 - Math.max(0, d) / E, 1.6) : 0;
    const vx = f(p.x - r.left) - f(r.right - p.x), vy = f(p.y - r.top) - f(r.bottom - p.y);
    if (!vx && !vy) { this.edgeSince = 0; return; }
    if (!this.edgeSince) this.edgeSince = now;
    if (now - this.edgeSince < 150) return;
    const V = 900, k = this.view.k, M = 40, b = this.contentBounds();
    let nx = this.view.x + vx * V * dt, ny = this.view.y + vy * V * dt;
    // 游標在左緣 → 畫面往右移，露出左邊；板子左緣進到畫面內 M 就停（本來就超過的不往回推）
    if (vx > 0) nx = Math.min(nx, Math.max(this.view.x, M - b.x * k));
    if (vx < 0) nx = Math.max(nx, Math.min(this.view.x, r.width - M - (b.x + b.w) * k));
    if (vy > 0) ny = Math.min(ny, Math.max(this.view.y, M - b.y * k));
    if (vy < 0) ny = Math.max(ny, Math.min(this.view.y, r.height - M - (b.y + b.h) * k));
    if (nx === this.view.x && ny === this.view.y) return;
    this.view = { k, x: nx, y: ny };
    this.applyView();
    this.updatePending(p.x, p.y);
  };

  setTargets(tids: Iterable<string>): void {
    for (const g of this.termEls.values()) g.classList.remove('target');
    for (const t of tids) this.termEls.get(t)?.classList.add('target');
  }

  setHighlight(soft: Iterable<string>, strong: Iterable<string>): void {
    this.hlLayer.replaceChildren();
    const add = (tid: string, cls: string, r: number) => {
      const p = this.termPos.get(tid); if (!p) return;
      this.hlLayer.appendChild(el('circle', { cx: p.x, cy: p.y, r }, cls));
    };
    for (const t of soft) add(t, 'hl soft', 6.5);
    for (const t of strong) add(t, 'hl', 8.5);
  }

  setHoverTerminal(tid: string | null): void {
    if (this.hoverTid) this.termEls.get(this.hoverTid)?.classList.remove('hover');
    this.hoverTid = tid;
    if (tid) this.termEls.get(tid)?.classList.add('hover');
    this.setMuted(tid);
  }

  /** 滑過某端子時，同一器具的其他端子（含標籤）隨時間霧化、黯淡，但不完全消失 */
  private setMuted(tid: string | null): void {
    const dev = tid ? tid.slice(0, tid.lastIndexOf('.')) : null;
    const off = (id: string) => !!dev && id !== tid && id.slice(0, id.lastIndexOf('.')) === dev;
    for (const [id, g] of this.termEls) g.classList.toggle('muted', off(id));
    for (const [id, l] of this.termLabels) l.classList.toggle('muted', off(id));
  }
  setHoverWire(wid: string | null): void {
    this.hoverWire = wid;
    for (const l of this.wireLayer.querySelectorAll<SVGElement>('polyline.wire')) l.classList.toggle('hover', l.getAttribute('data-wire') === wid);
  }
  /** 單線圖互動：圖上滑到的符號 → 面板上對應器具閃紅框、這個接點用到的端子加脈動圈 */
  /* ---------- 動作解說：一次性的演示效果（全部用 setTimeout 清掉，不靠 rAF／animationend） ---------- */
  /** 端子上放一圈短暫脈動：接點閉合綠、打開橘、線圈／燈得電黃、失電灰 */
  pulseTerminals(marks: { tid: string; cls: string }[], ms = 900): void {
    for (const m of marks) {
      const p = this.termVisualPos(m.tid); if (!p) continue;
      const c = el('circle', { cx: p.x, cy: p.y, r: 4.2 }, `ex-ring ${m.cls}`);
      this.fxLayer.appendChild(c);
      setTimeout(() => c.remove(), ms);
    }
  }
  /** 剛帶電／剛斷電的導線閃一下（兩端任一端子在集合內） */
  flashWires(terms: string[], on: boolean, ms = 700): void {
    if (!terms.length) return;
    const set = new Set(terms);
    for (const w of this.wires) {
      if (!set.has(w.a) && !set.has(w.b)) continue;
      for (const l of this.wireLayer.querySelectorAll<SVGPolylineElement>(`polyline.wire[data-wire="${w.id}"]`)) {
        const cls = on ? 'flash-on' : 'flash-off';
        l.classList.remove('flash-on', 'flash-off');
        l.classList.add(cls);
        setTimeout(() => l.classList.remove(cls), ms);
      }
    }
  }
  /** 器具外框短暫發光（外層 g 只加 class，CSS 只動內層圖形） */
  markDevices(ids: string[], cls: 'ex-on' | 'ex-off', ms = 900): void {
    for (const id of ids) {
      const g = this.deviceEls.get(id); if (!g) continue;
      g.classList.add(cls);
      setTimeout(() => g.classList.remove(cls), ms);
    }
  }
  /** 清掉所有演示效果（離開通電測試） */
  clearFx(): void {
    for (const c of this.fxLayer.querySelectorAll('.ex-ring, .nfb-arc')) c.remove();
    for (const l of this.wireLayer.querySelectorAll('.flash-on, .flash-off')) l.classList.remove('flash-on', 'flash-off');
    for (const g of this.deviceEls.values()) g.classList.remove('ex-on', 'ex-off');
  }

  setSchemHighlight(devs: string[], terms: string[] = []): void {
    const set = new Set(devs), ts = new Set(terms);
    for (const [id, g] of this.deviceEls) g.classList.toggle('schem-hl', set.has(id));
    for (const [id, g] of this.termEls) g.classList.toggle('schem-term', ts.has(id));
  }
  /** 鏡頭帶到某器具（不改縮放；已在畫面內就不動） */
  panToDevice(devId: string): void {
    const d = this.devices.find(x => x.id === devId); if (!d) return;
    const { w, h } = this.geom(d);
    const r = this.svg.getBoundingClientRect(), k = this.view.k, M = 60;
    const cx = d.x + w / 2, cy = d.y + h / 2;
    const sx = this.view.x + cx * k, sy = this.view.y + cy * k;
    if (sx >= M && sx <= r.width - M && sy >= M && sy <= r.height - M) return;
    this.flyTo({ k, x: r.width / 2 - cx * k, y: r.height / 2 - cy * k });
  }
  setDeviceFocus(devId: string | null): void {
    for (const [id, g] of this.deviceEls) g.classList.toggle('focus', id === devId);
  }
  /** 拉線中：只有起點所在的板子保持清楚，另一塊變暗（跨板要經 TB3 / TB4） */
  dimExcept(panel: PanelId | null): void {
    for (const [id, g] of this.boardEls) g.classList.toggle('dim', panel !== null && id !== panel);
  }
  /** 器具在畫面上的矩形（client 座標），供彈出面板定位 */
  deviceRect(devId: string): DOMRect | null { return this.deviceEls.get(devId)?.getBoundingClientRect() ?? null; }
  /** 其他器具的畫面矩形（彈出面板擺放時要避開） */
  deviceRects(except: string): DOMRect[] {
    const out: DOMRect[] = [];
    for (const [id, g] of this.deviceEls) if (id !== except) out.push(g.getBoundingClientRect());
    return out;
  }

  /* ================= 器具原地放大 ================= */
  /** 端子目前畫在哪（器具放大時跟著放大） */
  termVisualPos(tid: string): Pt | undefined {
    const p = this.termPos.get(tid); if (!p) return p;
    if (!this.magDev || tid.slice(0, tid.lastIndexOf('.')) !== this.magDev) return p;
    const c = this.magCenter, s = this.magScale;
    return { x: c.x + (p.x - c.x) * s, y: c.y + (p.y - c.y) * s };
  }
  private wirePoints(id: string): string | null {
    const r = this.wireRoutes.get(id); if (!r) return null;
    const a = this.termVisualPos(r.a), b = this.termVisualPos(r.b); if (!a || !b) return null;
    return [a, ...r.mid, b].map(p => `${p.x},${p.y}`).join(' ');
  }
  /** 器具放大／還原後，接在它身上的導線首尾點跟著移 */
  private refreshWireEnds(dev: string): void {
    for (const [id, r] of this.wireRoutes) {
      if (r.a.slice(0, r.a.lastIndexOf('.')) !== dev && r.b.slice(0, r.b.lastIndexOf('.')) !== dev) continue;
      const pts = this.wirePoints(id); if (!pts) continue;
      for (const l of this.wireLayer.querySelectorAll<SVGPolylineElement>(`polyline.wire[data-wire="${id}"]`)) l.setAttribute('points', pts);
    }
    if (this.pendingTid && this.pendingTid.slice(0, this.pendingTid.lastIndexOf('.')) === dev && this.rubber.style.display !== 'none') {
      const a = this.termVisualPos(this.pendingTid);
      const cur = this.rubber.getAttribute('points')?.split(' ')[1];
      if (a && cur) this.rubber.setAttribute('points', `${a.x},${a.y} ${cur}`);
    }
  }
  private scheduleMagnify(dev: string | null): void {
    clearTimeout(this.magTimer);
    if (this.pinnedDev) return;   // 固定中：hover 不改放大
    if (this.pendingTid) { this.setMagnify(null); return; }   // 拉線中靠磁吸選端子，不放大
    if (!dev || !this.ev.canWire()) { this.setMagnify(null); return; }   // 通電測試不放大，按鈕不會跑
    this.magTimer = window.setTimeout(() => this.setMagnify(dev), 60);
  }
  /** 放大倍率：hover 以畫面 2.2 倍為目標；固定時 3.2 倍。已經夠大就不放大 */
  private magFactor(kind: string, pinned: boolean): number {
    const MAX: Partial<Record<string, number>> = pinned ? { TB16: 1.6, MC: 2.6 } : { TB16: 1.25, MC: 1.7 };
    const target = pinned ? 3.2 : 2.2;
    const s = Math.min(MAX[kind] ?? target, Math.max(1, target / this.view.k));
    return pinned ? Math.max(1.3, s) : s;
  }
  /** 器具原地放大，並搬到 magLayer 浮在鄰居與導線之上 */
  setMagnify(dev: string | null, pinned = false): void {
    if (dev === this.magDev && !pinned) return;
    if (this.magDev) {
      const g = this.deviceEls.get(this.magDev)!;
      g.classList.remove('magnified', 'pinned');
      g.style.removeProperty('--s');
      this.magParent?.insertBefore(g, this.magNext); // 放回原本的疊放順序
      const prev = this.magDev;
      this.magDev = null; this.magScale = 1;
      this.refreshWireEnds(prev);
    }
    if (!dev) return;
    const g = this.deviceEls.get(dev); const d = this.devices.find(x => x.id === dev);
    if (!g || !d) return;
    const s = this.magFactor(d.kind, pinned);
    if (s < 1.05) return;
    const inner = g.querySelector<SVGGElement>(':scope > .mag')!;
    const bb = inner.getBBox();   // CSS transform-box: fill-box 以內容 bbox 中心為原點，端子座標要用同一個中心算
    this.magDev = dev; this.magScale = s;
    this.magCenter = { x: d.x + bb.x + bb.width / 2, y: d.y + bb.y + bb.height / 2 };
    this.magParent = g.parentNode; this.magNext = g.nextSibling;
    this.magLayer.appendChild(g);
    g.style.setProperty('--s', String(s));
    g.classList.add('magnified');
    g.classList.toggle('pinned', pinned);
    this.refreshWireEnds(dev);
    if (pinned) {
      // 放大後超出畫面就平移進來（不改縮放）
      const r = this.svg.getBoundingClientRect(), k = this.view.k, c = this.magCenter;
      const hw = bb.width * s * k / 2 + 12, hh = bb.height * s * k / 2 + 12;
      const sx = this.view.x + c.x * k, sy = this.view.y + c.y * k;
      const nx = Math.min(Math.max(sx, hw), r.width - hw), ny = Math.min(Math.max(sy, hh), r.height - hh);
      if (Math.abs(nx - sx) > 1 || Math.abs(ny - sy) > 1) this.flyTo({ k, x: this.view.x + (nx - sx), y: this.view.y + (ny - sy) });
    }
  }
  /** 點器具：固定放大；null 解除，並恢復目前 hover 的放大 */
  setPinned(dev: string | null): void {
    if (dev === this.pinnedDev) return;
    this.pinnedDev = dev;
    clearTimeout(this.magTimer);
    if (dev) { this.setMagnify(null); this.setMagnify(dev, true); return; }
    this.setMagnify(null);
    if (this.hoverDev && this.ev.canWire()) this.setMagnify(this.hoverDev);
  }
  /** 讓橡皮筋線跟到指定畫面座標（指標在彈出面板上時由外部呼叫） */
  rubberTo(clientX: number, clientY: number): void {
    if (!this.pendingTid) return;
    const a = this.termVisualPos(this.pendingTid); if (!a) return;
    const pt = this.clientToWorld(clientX, clientY);
    this.rubber.setAttribute('points', `${a.x},${a.y} ${pt.x},${pt.y}`); this.rubber.style.display = '';
  }
  hasTerminal(tid: string): boolean { return this.termPos.has(tid); }
  hasDevice(id: string): boolean { return this.deviceEls.has(id); }

  /* ================= 模擬狀態 ================= */
  setSim(sim: Simulator | null): void {
    this.sim = sim;
    for (const d of this.devices) {
      const g = this.deviceEls.get(d.id)!;
      const s = sim?.state.get(d.id);
      if (d.kind === 'PL' || d.kind === 'BZ') {
        const lamp = g.querySelector<SVGCircleElement>('[data-lamp]')!;
        const on = !!sim && sim.energized.has(`${d.id}.${d.kind === 'PL' ? 'lamp' : 'buzzer'}`);
        // 蜂鳴器本體是灰的，鳴叫時改用紫色（與 HUD 狀態格一致）才看得出來
        const onColor = d.kind === 'BZ' ? '#d98cff' : (d.color ?? '#fff');
        lamp.style.color = onColor;
        lamp.setAttribute('fill', on ? onColor : dimLamp(d.color ?? '#999'));
        lamp.classList.toggle('lamp-glow', on);
        if (d.kind === 'BZ') g.classList.toggle('buzzing', on);
      }
      if (d.kind === 'MC' || d.kind === 'MCP' || d.kind === 'TRREC') g.querySelector('[data-led]')!.classList.toggle('on', !!s?.actuated);
      if (d.kind === 'CNT') {
        g.querySelector<SVGTextElement>('[data-cnttext]')!.textContent = sim && s?.actuated ? String(s.count) : '';
        g.querySelector<SVGTextElement>('[data-cntset]')!.textContent = sim ? String(sim.presetOf(d)) : String(d.preset ?? '');
        g.querySelector('[data-cntled]')?.classList.toggle('on', !!s?.latched);
      }
      // 限制開關被自動沖壓壓下時也要看得到（.down；用 .pressed 會和滑鼠按壓的收尾打架）
      if (d.kind === 'LS') g.querySelector('.pb-cap')?.classList.toggle('down', !!s?.pressed);
      if (d.kind === 'PH') { g.classList.toggle('blocked', !!s?.pressed); g.querySelector('[data-led]')?.classList.toggle('on', !!s?.actuated); }
      if (d.kind === 'TR' || d.kind === 'TRI' || d.kind === 'TRN') {
        const t = g.querySelector<SVGTextElement>('[data-trtext]')!;
        t.textContent = s?.actuated ? `${Math.max(0, (sim!.timerOf(d) - s.timerMs) / 1000).toFixed(1)}` : '';
      }
      if (d.kind === 'TR' || d.kind === 'TRF' || d.kind === 'RY' || d.kind === 'MR' || d.kind === 'TRI' || d.kind === 'TRN' || d.kind === 'RY3') {
        g.querySelector('[data-trled="pwr"]')?.classList.toggle('on', !!sim?.energized.has(`${d.id}.coil`));
        g.querySelector('[data-trled="out"]')?.classList.toggle('on', !!s?.actuated && !!s?.timedOut);
      }
      if (d.kind === 'RY') g.querySelector('.ry-arm')?.classList.toggle('on', !!s?.actuated);
      if (d.kind === 'MR') g.querySelector<SVGTextElement>('[data-mrtext]')!.textContent = sim ? (s?.latched ? '2' : '1') : '';
      if (d.kind === 'LC' || d.kind === 'LC2') {
        g.querySelector('[data-lcled="pwr"]')?.classList.toggle('on', !!sim?.energized.has(`${d.id}.coil`));
        g.querySelector('[data-lcled="out"]')?.classList.toggle('on', !!s?.actuated);
        g.querySelector('[data-lcled="out2"]')?.classList.toggle('on', !!s?.actuated2);
      }
      if (d.kind === 'COS') g.querySelector('[data-cos]')?.setAttribute('data-cos', s?.pressed ? 'A' : 'M');
      if (d.kind === 'FS' || d.kind === 'BS') {
        // 給水源浮球平常浮著（有水）；污水池的水銀浮球平常垂著，水位到了或用手抬才浮起
        const up = d.kind === 'FS' ? (!sim || !!s?.pressed) : !!s?.pressed;
        g.querySelector('.fs-ball')?.classList.toggle('up', up);
        g.querySelector<SVGRectElement>('[data-water]')?.setAttribute('height', String(up ? 10 : 2));
        g.querySelector<SVGRectElement>('[data-water]')?.setAttribute('y', String(this.geom(d).h - (up ? 10 : 2)));
      }
      if (d.kind === 'ELEC') {
        const { h } = this.geom(d);
        const lv = sim ? sim.level : 0;
        const wh = 4 + lv * 42;   // 水面：空 4mm、滿淹到 E1 以上
        const wr = g.querySelector<SVGRectElement>('[data-water]');
        wr?.setAttribute('height', String(wh)); wr?.setAttribute('y', String(h - wh));
      }
      if (d.kind === 'KR') {
        g.querySelector('[data-krled="set"]')?.classList.toggle('on', !!sim && !!s?.latched);
        g.querySelector('[data-krled="reset"]')?.classList.toggle('on', !!sim && !s?.latched);
      }
      // 斷電延遲：得電中顯示「ON」，斷電後倒數到復歸
      if (d.kind === 'TRF') {
        const t = g.querySelector<SVGTextElement>('[data-trtext]')!;
        const coil = !!sim?.energized.has(`${d.id}.coil`);
        t.textContent = !s?.actuated ? '' : coil ? 'ON' : `${Math.max(0, (sim!.timerOf(d) - s.timerMs) / 1000).toFixed(1)}`;
      }
      if (d.kind === 'KR') {
        const t = g.querySelector<SVGTextElement>('[data-krtext]')!;
        t.textContent = sim ? (s?.latched ? 'SET 正' : 'RESET 反') : '';
      }
      if (d.kind === 'PB' && d.latch) g.querySelector('.pb-cap')?.classList.toggle('locked', !!s?.pressed);
      if (d.kind === 'THRY' || d.kind === 'THRY2') { g.querySelector('[data-trip]')!.setAttribute('fill', s?.tripped ? '#ff3b3b' : '#333'); g.classList.toggle('tripped', !!s?.tripped); }
      if (d.kind === 'NFB' || d.kind === 'NFB2') {
        const on = !!sim?.nfbIs(d.id);
        const lever = g.querySelector('.nfb-lever')!;
        const prev = this.nfbState.get(d.id);
        if (prev !== on) {
          // 狀態改變才播翻轉動畫；第一次畫（prev 未定）不播「切離」
          lever.classList.toggle('on', on);
          lever.classList.toggle('off', !on && prev === true);
          if (prev !== undefined && sim) this.nfbArc(d.id);
          this.nfbState.set(d.id, on);
        }
        g.classList.toggle('nfb-on', on);
        g.querySelector('[data-nfb]')!.setAttribute('fill', on ? '#2ecc71' : '#444');
        g.querySelector<SVGTextElement>('[data-nfbtext]')!.textContent = on ? 'ON' : 'OFF';
      }
      if (d.kind === 'DF' || d.kind === 'DFL') g.querySelector('[data-fuse]')!.setAttribute('fill', s?.blown ? '#333' : '#c9b458');
      if (d.kind === 'PT') g.querySelector('[data-ptled]')?.classList.toggle('on', !!s?.actuated);
      if (d.kind === 'VS' || d.kind === 'AS') {
        const pos = sim ? s?.pos ?? 0 : 0, { w } = this.geom(d);
        g.querySelector('[data-sel]')?.setAttribute('transform', `rotate(${SEL_ANGLE[pos]} ${w / 2} 33)`);
        for (const mk of g.querySelectorAll('[data-selmark]')) mk.classList.toggle('on', !!sim && mk.getAttribute('data-selmark') === String(pos));
      }
      if (d.kind === 'VM' || d.kind === 'AM' || d.kind === 'PFM' || d.kind === 'WH' || d.kind === 'VARH') {
        const m = sim?.meters(), v = m?.values[d.id] ?? 0;
        const rd = g.querySelector<SVGTextElement>('[data-meter]');
        if (rd) rd.textContent = sim ? meterText(this.q, d.id, v) : '';
        if (d.kind === 'WH' || d.kind === 'VARH') {
          // 圓盤：轉速正比於功率（負值逆轉）；盤緣記號轉到正面才看得到。計量器跟著累計（時間加速，僅示意）
          const st = this.discs.get(d.id) ?? { a: 0, reg: 0 };
          if (sim) { st.a += v * .035; st.reg = Math.max(0, st.reg + v * .004); } else { st.a = 0; st.reg = 0; }
          this.discs.set(d.id, st);
          const mk = g.querySelector<SVGRectElement>('[data-disc]');
          const { w } = this.geom(d), amp = w / 2 - 18;
          if (mk) { mk.setAttribute('x', String(w / 2 - 3 + Math.sin(st.a) * amp)); mk.style.opacity = Math.cos(st.a) >= 0 ? '1' : '0'; }
          const rg = g.querySelector<SVGTextElement>('[data-reg]');
          if (rg) rg.textContent = st.reg.toFixed(1).padStart(7, '0');
          g.classList.toggle('reverse', !!sim && v < -.05);
        } else {
          // 指針：帶一點阻尼慢慢擺到定位
          const target = !sim ? (d.kind === 'PFM' ? 0 : -NEEDLE.span)
            : d.kind === 'VM' ? -NEEDLE.span + 2 * NEEDLE.span * Math.min(1.04, v / 300)
            : d.kind === 'AM' ? -NEEDLE.span + 2 * NEEDLE.span * Math.min(1.04, v / 50)
            : v === 0 ? 0 : Math.max(-60, Math.min(60, m?.angle[d.id] ?? 0)) * NEEDLE.span / 60;
          const cur = this.needles.get(d.id) ?? target;
          const next = Math.abs(target - cur) < .2 ? target : cur + (target - cur) * .35;
          this.needles.set(d.id, next);
          g.querySelector('[data-needle]')?.setAttribute('transform', `rotate(${next.toFixed(2)} ${NEEDLE.cx} ${NEEDLE.cy})`);
        }
      }
      // ATS：指示窗的滑塊跟著切換機構走（左＝常用側、右＝備用側），馬達轉動時變色
      if (d.kind === 'ATS') {
        const f = sim ? sim.atsFrac : 0, run = !!s?.actuated;
        const mk = g.querySelector('[data-ats-pos]');
        mk?.setAttribute('transform', `translate(${(f * 56).toFixed(1)},0)`);
        mk?.setAttribute('fill', f === 0 ? '#2ecc71' : f === 1 ? '#e74c3c' : '#f1c40f');
        g.querySelector('[data-ats-led="A"]')?.classList.toggle('on', !!sim && f === 0);
        g.querySelector('[data-ats-led="B"]')?.classList.toggle('on', !!sim && f === 1);
        g.querySelector('[data-ats-motor]')?.setAttribute('fill', run ? '#f1c40f' : '#2a2e34');
        const tx = g.querySelector<SVGTextElement>('[data-ats-text]');
        if (tx) tx.textContent = f === 0 ? '常用側' : f === 1 ? '備用側' : '切換中…';
      }
    }
    for (const line of this.wireLayer.querySelectorAll<SVGPolylineElement>('polyline.wire')) {
      const w = this.wires.find(x => x.id === line.getAttribute('data-wire'));
      line.classList.remove('live-A', 'live-B', 'live-C', 'live-P', 'live-N', 'live-D', 'live-X');
      const ph = w && sim ? sim.terminalPhase(w.a) : null;
      if (ph) line.classList.add('live-' + ph);
    }
  }

  /** 器具設定改了（標籤、顏色、自鎖…）：同步實例欄位並重畫該器具；導線與模擬狀態由呼叫端接著 setWires／setSim */
  redrawDevice(id: string): void {
    const i = this.devices.findIndex(d => d.id === id);
    const src = this.q.devices.find(d => d.id === id);
    const old = this.deviceEls.get(id);
    if (i < 0 || !src || !old) return;
    this.setMagnify(null);
    const d = this.devices[i];
    for (const k of ['label', 'desc', 'color', 'latch', 'timerSec', 'spec'] as const) {
      if (src[k] === undefined) delete (d as unknown as Record<string, unknown>)[k]; else (d as unknown as Record<string, unknown>)[k] = src[k];
    }
    for (const tid of [...this.termEls.keys()]) if (tid.startsWith(id + '.')) { this.termEls.delete(tid); this.termLabels.delete(tid); }
    this.mirror = this.boards.find(b => b.id === d.panel)!.mirror;
    const ng = this.drawDevice(d);
    old.replaceWith(ng);
    for (const g of ng.querySelectorAll<SVGGElement>('g.term')) this.termEls.set(g.getAttribute('data-tid')!, g);
    this.nfbState.delete(id);
    if (this.pendingTid && this.termEls.has(this.pendingTid)) this.termEls.get(this.pendingTid)!.classList.add('pending');
  }

  /* ================= 導覽 ================= */
  private clientToWorld(x: number, y: number): Pt {
    const r = this.svg.getBoundingClientRect();
    return { x: (x - r.left - this.view.x) / this.view.k, y: (y - r.top - this.view.y) / this.view.k };
  }
  private applyView(): void { this.world.setAttribute('transform', `translate(${this.view.x},${this.view.y}) scale(${this.view.k})`); this.ev.viewChanged(); }

  /** 鏡頭補間：畫面中心點走直線、縮放走對數，使用者一動滑鼠就中止 */
  private flying = 0;
  private flyTo(target: View, ms = 380): void {
    cancelAnimationFrame(this.flying);
    const r = this.svg.getBoundingClientRect();
    const from = { ...this.view };
    const center = (v: View) => ({ x: (r.width / 2 - v.x) / v.k, y: (r.height / 2 - v.y) / v.k });
    const c0 = center(from), c1 = center(target);
    const lk0 = Math.log(from.k), lk1 = Math.log(target.k);
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ms);
      const e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;   // easeInOutQuad
      const k = Math.exp(lk0 + (lk1 - lk0) * e);
      const cx = c0.x + (c1.x - c0.x) * e, cy = c0.y + (c1.y - c0.y) * e;
      this.view = { k, x: r.width / 2 - cx * k, y: r.height / 2 - cy * k };
      this.applyView();
      if (t < 1) this.flying = requestAnimationFrame(step); else this.flying = 0;
    };
    this.flying = requestAnimationFrame(step);
  }
  private stopFly(): void { if (this.flying) { cancelAnimationFrame(this.flying); this.flying = 0; } }

  /** 整張畫布置中，兩塊板子都看得到 */
  fit(animate = true): void {
    // 箱外的器具（E 接地極）也要框進來
    this.fitRect(this.contentBounds(), animate);
  }
  /** 轉身：把某一塊板子放大到剛好塞滿視窗 */
  fitBoard(id: PanelId, animate = true): void {
    const b = this.boards.find(x => x.id === id); if (!b) return;
    const bottom = Math.max(b.y0 + b.h, ...this.devices.filter(d => d.panel === id).map(d => d.y + (d.h ?? defOf(d.kind).h) + 12));
    this.fitRect({ x: b.x0, y: b.y0, w: b.w, h: bottom - b.y0 }, animate);
  }
  private fitRect(b: { x: number; y: number; w: number; h: number }, animate: boolean): void {
    const r = this.svg.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    const k = Math.min(r.width / (b.w + 12), (r.height - 12) / (b.h + 12));
    const v = { k, x: (r.width - b.w * k) / 2 - b.x * k, y: (r.height - b.h * k) / 2 + 4 - b.y * k };
    if (animate) this.flyTo(v); else { this.stopFly(); this.view = v; this.applyView(); }
  }
  zoomBy(f: number, cx?: number, cy?: number): void {
    this.stopFly();
    const r = this.svg.getBoundingClientRect();
    const px = cx ?? r.left + r.width / 2, py = cy ?? r.top + r.height / 2;
    const pt = this.clientToWorld(px, py);
    const k = Math.max(0.3, Math.min(14, this.view.k * f));
    this.view = { k, x: px - r.left - pt.x * k, y: py - r.top - pt.y * k };
    this.applyView();
  }
  get zoom(): number { return this.view.k; }
  /** 不改縮放；端子已在畫面內就不動，不在才平移過去 */
  panTo(tid: string): void {
    const p = this.termPos.get(tid); if (!p) return;
    const r = this.svg.getBoundingClientRect(), k = this.view.k, M = 60;
    const sx = this.view.x + p.x * k, sy = this.view.y + p.y * k;
    if (sx >= M && sx <= r.width - M && sy >= M && sy <= r.height - M) return;
    this.flyTo({ k, x: r.width / 2 - p.x * k, y: r.height / 2 - p.y * k });
  }
  /** 過門接續提示：一顆光點沿過門線從 TB3.n 滑到 TB4.n，抵達後目標端子閃兩下 */
  doorPulse(from: string, to: string): void {
    const a = this.termPos.get(from), b = this.termPos.get(to); if (!a || !b) return;
    const trail = el('line', { x1: a.x, y1: a.y, x2: a.x, y2: a.y }, 'door-trail');
    const spark = el('circle', { cx: a.x, cy: a.y, r: 3.2 }, 'door-spark');
    this.fxLayer.append(trail, spark);
    const t0 = performance.now(), MS = 450;
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / MS), e = 1 - Math.pow(1 - t, 3);
      const x = a.x + (b.x - a.x) * e, y = a.y + (b.y - a.y) * e;
      spark.setAttribute('cx', String(x)); spark.setAttribute('cy', String(y));
      trail.setAttribute('x2', String(x)); trail.setAttribute('y2', String(y));
      if (t < 1) { requestAnimationFrame(step); return; }
      spark.remove(); trail.classList.add('fade');
      const ring = el('circle', { cx: b.x, cy: b.y, r: 6 }, 'door-arrive');
      this.fxLayer.appendChild(ring);
      setTimeout(() => { trail.remove(); ring.remove(); }, 900);
    };
    requestAnimationFrame(step);
    // 分頁在背景時 rAF 不跑：保底清掉，不留殘影
    setTimeout(() => { spark.remove(); trail.remove(); }, MS + 1200);
  }
  focusTerminal(tid: string, k = 3.2, animate = true): void {
    const p = this.termPos.get(tid); if (!p) return;
    const r = this.svg.getBoundingClientRect();
    const v = { k, x: r.width / 2 - p.x * k, y: r.height / 2 - p.y * k };
    if (animate) this.flyTo(v); else { this.stopFly(); this.view = v; this.applyView(); }
  }

  private hitTarget(t: Element | null): Element | null {
    return t?.closest('.term:not(.main), .wire-hit, .wire, .pb-cap, .nfb-handle, .thry-btn') ?? null;
  }

  private bindPointer(): void {
    const svg = this.svg;
    // 中鍵按下不要進入瀏覽器的自動捲動
    svg.addEventListener('mousedown', ev => { if (ev.button === 1) ev.preventDefault(); });
    svg.addEventListener('wheel', ev => {
      ev.preventDefault();
      this.zoomBy(Math.exp(-ev.deltaY * 0.0015), ev.clientX, ev.clientY);
    }, { passive: false });

    svg.addEventListener('pointerdown', ev => {
      if (ev.button === 2) return;   // 右鍵交給 contextmenu，不拖曳、不當左鍵點擊
      if (ev.button === 1) {         // 中鍵：單線圖
        ev.preventDefault();
        const t = ev.target as Element;
        this.ev.middleClick(t.closest('.term')?.getAttribute('data-tid') ?? null, t.closest('.device')?.getAttribute('data-dev') ?? null, ev.clientX, ev.clientY);
        return;
      }
      this.stopFly();
      svg.setPointerCapture(ev.pointerId);
      this.pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
        this.drag = null;
        return;
      }
      const target = this.hitTarget(this.preferTerm(ev.target as Element, ev.clientX, ev.clientY));
      // 器具要在 pointerdown 就記下來：setPointerCapture 之後 pointerup 的 target 會被改成 svg 本身
      const devDown = (ev.target as Element).closest('.device')?.getAttribute('data-dev') ?? null;
      this.drag = { start: { x: ev.clientX, y: ev.clientY }, view: { ...this.view }, moved: false, target, dev: devDown };
      // 按鈕：配線模式要點中帽子（視覺按下）；通電測試整顆按鈕都是按壓區
      let cap = (ev.target as Element).closest('.pb-cap') as SVGElement | null;
      if (!cap && !this.ev.canWire()) cap = (ev.target as Element).closest('.device')?.querySelector<SVGElement>('.pb-cap') ?? null;
      if (cap) { cap.classList.add('pressed'); this.ev.press(cap.getAttribute('data-cap')!, true); this.drag.cap = true; }
      if (!target) svg.classList.add('grabbing');
    });

    svg.addEventListener('pointermove', ev => {
      this.lastPtr = { x: ev.clientX, y: ev.clientY, mouse: ev.pointerType === 'mouse' };
      if (this.pointers.has(ev.pointerId)) this.pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinchDist > 0) this.zoomBy(d / this.pinchDist, (a.x + b.x) / 2, (a.y + b.y) / 2);
        this.pinchDist = d;
        return;
      }
      if (this.drag) {
        const dx = ev.clientX - this.drag.start.x, dy = ev.clientY - this.drag.start.y;
        if (Math.hypot(dx, dy) > 5) this.drag.moved = true;
        if (this.drag.moved && !this.drag.target) {
          this.view.x = this.drag.view.x + dx; this.view.y = this.drag.view.y + dy;
          this.applyView();
        }
      }
      if (this.pendingTid) this.updatePending(ev.clientX, ev.clientY);
    });

    const end = (ev: PointerEvent) => {
      this.pointers.delete(ev.pointerId);
      svg.classList.remove('grabbing');
      const cap = svg.querySelector('.pb-cap.pressed') as SVGElement | null;
      if (cap) { cap.classList.remove('pressed'); this.ev.press(cap.getAttribute('data-cap')!, false); }
      const d = this.drag; this.drag = null;
      // 按住期間 hover 凍結；放開後依游標位置重新判定一次
      const under = document.elementFromPoint(ev.clientX, ev.clientY);
      if (under && svg.contains(under)) this.hoverFrom(under, ev.clientX, ev.clientY); else this.hoverFrom(null, 0, 0);
      if (!d || d.moved || ev.type === 'pointercancel' || d.cap) return;
      const t = d.target;
      // 拉線中：沒有直接點中端子時，游標附近磁吸到的端子就是目標（觸控點在端子旁邊也算）
      if (this.pendingTid && this.ev.canWire() && !t?.classList.contains('term')) {
        const snap = this.nearestTerm(ev.clientX, ev.clientY);
        if (snap) { this.ev.terminalClick(snap); return; }
      }
      if (!t) {
        if (d.dev) this.ev.deviceClick(d.dev);
        else this.ev.backgroundClick();
        return;
      }
      if (t.classList.contains('term')) { if (this.ev.canWire()) this.ev.terminalClick(t.getAttribute('data-tid')!); return; }
      if (t.classList.contains('wire-hit') || t.classList.contains('wire')) { this.ev.wireClick(t.getAttribute('data-wire')!); return; }
      if (t.classList.contains('nfb-handle')) { if (!this.ev.canWire()) this.ev.nfbToggle(t.closest('[data-dev]')?.getAttribute('data-dev') ?? 'NFB'); return; }
      if (t.classList.contains('thry-btn')) { if (!this.ev.canWire()) this.ev.thryTrip(t.closest('[data-dev]')?.getAttribute('data-dev') ?? 'THRY', t.getAttribute('data-thry') === 'trip'); return; }
    };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);
    svg.addEventListener('dblclick', ev => {
      const dev = (ev.target as Element).closest('.device')?.getAttribute('data-dev');
      if (dev) { ev.preventDefault(); this.ev.deviceOpen(dev); }
    });
    svg.addEventListener('contextmenu', ev => {
      ev.preventDefault();
      const t = ev.target as Element;
      const term = t.closest('.term:not(.main)')?.getAttribute('data-tid');
      const wire = t.closest('[data-wire]')?.getAttribute('data-wire');
      const dev = t.closest('.device')?.getAttribute('data-dev');
      if (term) this.ev.contextMenu('terminal', term, ev.clientX, ev.clientY);
      else if (wire) this.ev.contextMenu('wire', wire, ev.clientX, ev.clientY);
      else if (dev) this.ev.contextMenu('device', dev, ev.clientX, ev.clientY);
      else this.ev.contextMenu('blank', null, ev.clientX, ev.clientY);
    });

    svg.addEventListener('pointerover', ev => {
      // 按下時 setPointerCapture 會對 svg 補發 pointerover；按住期間不改 hover，放大的器具才不會在按下瞬間縮回
      if (this.drag) return;
      this.hoverFrom(ev.target as Element, ev.clientX, ev.clientY);
    });
    svg.addEventListener('pointerleave', () => {
      this.lastPtr = null;
      if (this.pendingTid && this.snapTid) { this.setSnap(null); this.setHoverTerminal(null); this.ev.terminalHover(null, 0, 0); }
      if (!this.drag) this.hoverFrom(null, 0, 0);
    });
  }

  /** 導線點擊區蓋在端子上時，端子優先（附近導線多時也點得到端子） */
  private preferTerm(t: Element, x: number, y: number): Element {
    if (!t.closest('.wire-hit, .wire')) return t;
    const under = document.elementsFromPoint(x, y).find(e => e.closest('.term:not(.main)') && this.svg.contains(e));
    return under ?? t;
  }

  private hoverFrom(target: Element | null, cx: number, cy: number): void {
    if (target) target = this.preferTerm(target, cx, cy);
    {
      if (!target) {
        if (this.hoverTid && !this.pendingTid) { this.setHoverTerminal(null); this.ev.terminalHover(null, 0, 0); }
        if (this.hoverDev) { this.hoverDev = null; this.ev.deviceHover(null); this.scheduleMagnify(null); }
        if (this.hoverWire) { this.setHoverWire(null); this.ev.wireHover(null); }
        return;
      }
      const t = target;
      const ev = { clientX: cx, clientY: cy };
      const tid = t.closest('.term:not(.main)')?.getAttribute('data-tid') ?? null;
      // 拉線中滑到哪個端子由磁吸（updatePending）決定，這裡不動
      if (!this.pendingTid && tid !== this.hoverTid) { this.setHoverTerminal(tid); this.ev.terminalHover(tid, ev.clientX, ev.clientY); }
      const devId = t.closest('.device')?.getAttribute('data-dev') ?? null;
      if (devId !== this.hoverDev) { this.hoverDev = devId; this.ev.deviceHover(devId); this.scheduleMagnify(devId); }
      const wid = t.closest('[data-wire]')?.getAttribute('data-wire') ?? null;
      if (wid !== this.hoverWire) { this.setHoverWire(wid); this.ev.wireHover(wid); }
    }
  }
}
