/**
 * 單線圖（控制電路）資料模型：符號 + 連線，符號的每支腳對應到實體端子。
 * 連線的電氣關係完全由「畫出來的幾何」決定（端點落在另一條線上才算相連，單純交叉不算），
 * 測試會拿這個幾何連通性去和老師參考接線的節點比對，保證圖面與模擬器一致。
 */
import type { PassThrough, Wire } from './types';

export type SymKind = 'no' | 'nc' | 'pb-no' | 'pb-nc' | 'td-no' | 'td-nc' | 'coil' | 'lamp' | 'bz' | 'fuse' | 'co' | 'src'
  | 'tf-no' | 'tf-nc'   // 斷電延遲（OFF-delay）限時接點
  | 'ems'               // 緊急停止（蕈狀 b 接點，橫放）
  | 'trip-nc' | 'trip-no'   // 積熱電驛 b／a 接點（單獨使用時）
  | 'sw-no' | 'sw-nc'   // 切換開關的單一接點（A 側 a 接點／M 側 b 接點；COS 的兩個接點分開畫）
  | 'ls-no' | 'ls-nc'   // 限制開關 a／b 接點（柱塞記號）
  | 'ph-no'             // 光電開關 a 接點（圓框）
  | 'fs'                // 浮球開關 a 接點
  | 'lv-no' | 'lv-nc'   // 液面控制器 61F-G 輸出接點（Tc-Ta／Tc-Tb）
  | 'electrode'         // 電極棒 [E3, E2, E1]（三支腳在上，棒子向下插入水中）
  // 主電路
  | 'main-no' | 'heater' | 'breaker' | 'term' | 'motor' | 'motor3'
  // 儀表回路（第八題）
  | 'meter'             // 伏特計／安培計（圓框，兩腳）
  | 'pt'                // 比壓器 [U, V, u, v]：一次側在左、二次側在右
  | 'ct'                // 比流器 [K, L, k, ℓ]：主線路直穿（K 上 L 下），二次側在右
  | 'wh'                // 瓦時計／乏時計 [P1, P2, P3, 1S, 1L, 3S, 3L]：電壓端子在上、電流端子在下
  | 'pfm'               // 功因計 [P2, P3, 1S, 1L]
  | 'vs'                // 伏特計切換開關 [R, S, T, V1, V2]
  | 'as';               // 安培計切換開關 [R, T, A1, A2]

/** 多腳位符號裡含哪幾個元件（腳位索引成對）：驗證「符號對到真的元件」與「用到的元件都畫了」用 */
export const MULTI: Partial<Record<SymKind, [number, number][]>> = {
  pt: [[0, 1], [2, 3]], ct: [[0, 1], [2, 3]],
  wh: [[0, 1], [2, 1], [3, 4], [5, 6]], pfm: [[0, 1], [2, 3]],
  vs: [[0, 3], [1, 4], [1, 3], [2, 4], [2, 3], [0, 4]], as: [[0, 2], [1, 2], [0, 3], [1, 3]],
};
/** 多腳位符號的腳位（相對符號中心），順序同 t */
const MULTI_PINS: Partial<Record<SymKind, [number, number][]>> = {
  pt: [[-20, -25], [-20, 25], [20, -25], [20, 25]],
  ct: [[0, -30], [0, 30], [30, -15], [30, 15]],
  wh: [[-40, -60], [0, -60], [40, -60], [-60, 60], [-20, 60], [20, 60], [60, 60]],
  pfm: [[-20, -60], [20, -60], [-20, 60], [20, 60]],
  vs: [[-30, -60], [-30, 0], [-30, 60], [30, -60], [30, 60]],
  as: [[-30, -40], [-30, 40], [30, -40], [30, 40]],
};

export interface SchSym {
  id: string;
  dev: string;          // 面板上的器具 id
  kind: SymKind;
  x: number; y: number; // 符號中心
  /** 每支腳對應的實體端子：直立 2 腳 [上, 下]；fuse [左, 右]；co（1c 接點）[c, b, a]；src／term [端子]；motor [U V W X Y Z] */
  t: string[];
  label?: string;       // 主標（預設 dev）
  note?: string;        // 副標（接點名稱，例如 a左、8-5）
  /** 標籤放左側（右邊緊鄰其他符號時） */
  left?: boolean;
  /** 1c 接點（co）上下顛倒：c 在上、a／b 在下（電流由上往下流時比較順） */
  flip?: boolean;
}

export interface Pt { x: number; y: number }
export interface SchDiagram {
  w: number; h: number;
  syms: SchSym[];
  /** 連線（折線），座標與符號腳位同一座標系 */
  wires: [number, number][][];
  /**
   * 主電路（考場已配妥）：同樣是符號＋連線，另有純裝飾的 SVG（外框、機械連動線、接地符號）。
   * sep：與考生配線部分之間的分隔線 x（預設 370；null＝不畫）；title：考生配線部分的標題（預設「控制電路（考生配線）」）與位置
   */
  main?: { syms: SchSym[]; wires: [number, number][][]; deco: string; sep?: number | null; title?: { text: string; x: number; y: number } };
}

export const PIN = 20;   // 直立符號腳位離中心的距離

/** 符號各腳位的座標，順序同 t */
export function pinPos(s: SchSym): Pt[] {
  const multi = MULTI_PINS[s.kind];
  if (multi) return multi.map(([dx, dy]) => ({ x: s.x + dx, y: s.y + dy }));
  switch (s.kind) {
    case 'fuse': case 'ems': return [{ x: s.x - PIN, y: s.y }, { x: s.x + PIN, y: s.y }];
    case 'co': return s.flip
      ? [{ x: s.x, y: s.y - PIN }, { x: s.x + 14, y: s.y + PIN }, { x: s.x - 14, y: s.y + PIN }]
      : [{ x: s.x, y: s.y + PIN }, { x: s.x + 14, y: s.y - PIN }, { x: s.x - 14, y: s.y - PIN }];
    case 'electrode': return [{ x: s.x - 14, y: s.y - PIN }, { x: s.x, y: s.y - PIN }, { x: s.x + 14, y: s.y - PIN }];
    // 三相電動機（直接起動）：上 U V W
    case 'motor3': return [[-16, -16], [0, -22], [16, -16]].map(([dx, dy]) => ({ x: s.x + dx, y: s.y + dy }));
    case 'src': case 'term': return [{ x: s.x, y: s.y }];
    // 電動機：上 U V W、下 X Y Z（繞組 U-X、V-Y、W-Z）
    case 'motor': return [[-16, -16], [0, -22], [16, -16], [-16, 16], [0, 22], [16, 16]].map(([dx, dy]) => ({ x: s.x + dx, y: s.y + dy }));
    default: return [{ x: s.x, y: s.y - PIN }, { x: s.x, y: s.y + PIN }];
  }
}

const EPS = 0.01;
const onSeg = (p: Pt, a: Pt, b: Pt): boolean => {
  const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  if (Math.abs(cross) > EPS) return false;
  return p.x >= Math.min(a.x, b.x) - EPS && p.x <= Math.max(a.x, b.x) + EPS && p.y >= Math.min(a.y, b.y) - EPS && p.y <= Math.max(a.y, b.y) + EPS;
};
const pts = (w: [number, number][]): Pt[] => w.map(([x, y]) => ({ x, y }));
const onWire = (p: Pt, w: Pt[]): boolean => w.some((a, i) => i > 0 && onSeg(p, w[i - 1], a));

class UF {
  private p = new Map<string, string>();
  find(a: string): string { let r = this.p.get(a) ?? a; if (r !== a) { r = this.find(r); this.p.set(a, r); } else this.p.set(a, a); return r; }
  union(a: string, b: string): void { const ra = this.find(a), rb = this.find(b); if (ra !== rb) this.p.set(ra, rb); }
}

export const pinKey = (s: SchSym, i: number) => `${s.id}:${i}`;

/**
 * 依幾何算連通：線 i、j 相連 ⇔ 其中一條的端點落在另一條上；腳位落在線上即接上。
 * 回傳每支腳、每條線所屬的網路編號，以及自動算出的接點（T 形分支或三條以上交會）。
 */
export function connectivity(d: Pick<SchDiagram, 'syms' | 'wires'>, prefix = ''): { pinNet: Map<string, string>; wireNet: string[]; junctions: Pt[]; dangling: Pt[] } {
  const uf = new UF();
  const w_ = (i: number) => `${prefix}w${i}`;
  const W = d.wires.map(pts);
  W.forEach((w, i) => {
    for (const e of [w[0], w[w.length - 1]]) W.forEach((o, j) => { if (i !== j && onWire(e, o)) uf.union(w_(i), w_(j)); });
  });
  const pinNet = new Map<string, string>();
  const pinPts: Pt[] = [];
  for (const s of d.syms) pinPos(s).forEach((p, i) => {
    pinPts.push(p);
    const k = pinKey(s, i);
    uf.find(k);
    W.forEach((w, j) => { if (onWire(p, w)) uf.union(k, w_(j)); });
  });
  for (const s of d.syms) pinPos(s).forEach((_, i) => pinNet.set(pinKey(s, i), uf.find(pinKey(s, i))));
  const wireNet = W.map((_, i) => uf.find(w_(i)));
  // 接點：某條線的端點落在另一條線的「中間」（不是它的端點），或同一點有三個以上端點
  const junctions: Pt[] = [];
  const same = (a: Pt, b: Pt) => Math.abs(a.x - b.x) < EPS && Math.abs(a.y - b.y) < EPS;
  const ends = W.flatMap(w => [w[0], w[w.length - 1]]);
  W.forEach((w, i) => {
    for (const e of [w[0], w[w.length - 1]]) {
      const tee = W.some((o, j) => j !== i && onWire(e, o) && !same(e, o[0]) && !same(e, o[o.length - 1]));
      const many = ends.filter(x => same(x, e)).length >= 3;
      if ((tee || many) && !junctions.some(p => same(p, e))) junctions.push(e);
    }
  });
  // 懸空端點：線的端點既不在腳位上，也不在其他線上
  const dangling: Pt[] = [];
  W.forEach((w, i) => {
    for (const e of [w[0], w[w.length - 1]]) {
      const ok = pinPts.some(p => same(p, e)) || W.some((o, j) => j !== i && onWire(e, o));
      if (!ok) dangling.push(e);
    }
  });
  return { pinNet, wireNet, junctions, dangling };
}

/**
 * 主電路功能驗證用：給定哪些器具的主接點閉合，算出每支腳帶哪些相（只看圖面幾何與 TB1 電源）。
 * NFB、積熱電驛加熱器（heater）預設導通；openHeaters 可指定斷開的加熱器符號 id。
 */
export function mainPhases(main: NonNullable<SchDiagram['main']>, closed: Set<string>, phaseOf: (tid: string) => string | null, openHeaters: Set<string> = new Set()): { phase: Map<string, Set<string>>; node: Map<string, string> } {
  const { pinNet } = connectivity(main, 'm');
  const uf = new UF();
  for (const [k, n] of pinNet) uf.union(k, n);
  for (const s of main.syms) {
    const conduct = s.kind === 'breaker' || (s.kind === 'heater' && !openHeaters.has(s.id)) || (s.kind === 'main-no' && closed.has(s.dev));
    if (conduct) uf.union(pinKey(s, 0), pinKey(s, 1));
  }
  const phases = new Map<string, Set<string>>();
  for (const s of main.syms) s.t.forEach((t, i) => {
    const ph = phaseOf(t); if (!ph) return;
    const r = uf.find(pinKey(s, i));
    phases.set(r, (phases.get(r) ?? new Set()).add(ph));
  });
  const phase = new Map<string, Set<string>>(), node = new Map<string, string>();
  for (const s of main.syms) s.t.forEach((t, i) => { const r = uf.find(pinKey(s, i)); phase.set(t, phases.get(r) ?? new Set()); node.set(t, r); });
  return { phase, node };
}

/** 參考接線的節點：導線 + 考場已配妥的引接線／過門線（不經過器具內部接點） */
export function referenceNets(wires: Wire[], pass: PassThrough[]): { root: (tid: string) => string; wired: Set<string> } {
  const uf = new UF();
  const wired = new Set<string>();
  for (const w of wires) { uf.union(w.a, w.b); wired.add(w.a); wired.add(w.b); }
  for (const p of pass) uf.union(p.a, p.b);
  return { root: (tid: string) => uf.find(tid), wired };
}
