import type { QuestionDef, Wire } from '../model/types';
import { UnionFind } from './netlist';
import type { ElementInst, Phase } from './simulator';

/**
 * 儀表讀值計算（第八題：瓦時、乏時、功因、電壓、電流監視盤）。
 *
 * 電驛邏輯模擬器只判斷「有沒有跨兩相」，算不出電表讀多少；這裡把整個回路當成交流電路，用相量解節點電壓：
 * - 電源：三相 220V（R 0°、S −120°、T +120°），大地為 0V。
 * - 負載：接在負載端子台上的三相平衡 Y 接負載（預設 10kVA、功因 0.8 滯後）。
 * - 比流器：一次側是一段導線（要知道流過多少電流，所以不併進同一個節點），二次側是「一次電流 ÷ 變流比」的電流源；
 *   一次電流由 K 流向 L 時，二次電流由 k 流出。
 * - 比壓器：理想變壓器（同名端同極性），二次側串一點內阻——二次側被短路時算得出很大的電流，用來判定短路。
 * - 電表：電壓線圈高阻抗、電流線圈低阻抗；讀值由線圈兩端的電壓、流過的電流算出。
 *
 * 所以極性或相序接錯，讀值就真的跟著錯（瓦時計逆轉、功因計指到超前、伏特計讀到 √3 倍……）。
 */

export interface LoadSpec { kva: number; pf: number; lead: boolean }

export interface MeterResult {
  /**
   * 各儀表讀值（鍵＝器具 id）：伏特計 V、安培計 A（都已乘上 PT／CT 比，等於一次側的值）、瓦時計 kW、乏時計 kvar（負＝逆轉）、
   * 功因計 cosφ（滯後為正、超前為負；沒有訊號為 0）。
   */
  values: Record<string, number>;
  /** 功因角（度，正＝滯後）；功因計沒有訊號就沒有這一項 */
  angle: Record<string, number>;
  /** 二次側電流過大（被短路）的比壓器 */
  ptShort: string[];
  /** 二次側開路的比流器（一次側有電流卻沒有回路，會感應出危險高壓） */
  ctOpen: string[];
  /** 這個端子是不是在帶電的儀表回路上（二次側有電壓或有電流流過） */
  live(tid: string): boolean;
}

const EMPTY: MeterResult = { values: {}, angle: {}, ptShort: [], ctOpen: [], live: () => false };

/** 相電壓（線電壓 220V） */
const VPH = 220 / Math.sqrt(3);
const PHASOR: Partial<Record<Phase, [number, number]>> = {
  A: [VPH, 0],
  B: [VPH * Math.cos(-2 * Math.PI / 3), VPH * Math.sin(-2 * Math.PI / 3)],
  C: [VPH * Math.cos(2 * Math.PI / 3), VPH * Math.sin(2 * Math.PI / 3)],
};

/** 比壓器 220/110V */
const PT_N = 0.5;
/** 比壓器二次側等效內阻（Ω） */
const PT_RS = 0.5;
/** 比流器 50/5A */
export const CT_N = 10;
/** 比流器一次側（一段導線）的電阻 */
const CT_RP = 1e-3;
/** 比流器激磁支路：二次側開路時電流只能走這裡，端電壓衝到幾千伏 */
const CT_RM = 2000;
/** 電壓線圈、電流線圈的電阻 */
const R_V = 10000, R_I = 0.05;
const GMIN = 1e-9;

/** 儀表倍率的預設值：伏特計＝PT 比、安培計＝CT 比、瓦時計／乏時計＝兩者相乘 */
const RATIO = { VM: 1 / PT_N, AM: CT_N, WH: CT_N / PT_N, VARH: CT_N / PT_N };

export function solveMeters(q: QuestionDef, wires: Wire[], elements: ElementInst[], closed: (el: ElementInst) => boolean,
  sources: [string, Phase][], load: LoadSpec): MeterResult {
  if (!q.devices.some(d => d.kind === 'PT' || d.kind === 'CT')) return EMPTY;
  const uf = new UnionFind();
  for (const w of wires) uf.union(w.a, w.b);
  for (const p of q.passThrough) uf.union(p.a, p.b);
  for (const el of elements) {
    if (el.device.kind === 'CT' && el.def.kind === 'link') continue;   // 比流器一次側另外當一條支路
    if (closed(el)) uf.union(el.t[0], el.t[1]);
  }
  const idx = new Map<string, number>();
  const node = (tid: string): number => {
    const r = uf.find(tid);
    let i = idx.get(r);
    if (i === undefined) { i = idx.size; idx.set(r, i); }
    return i;
  };
  let extra = 0;
  const newNode = (): number => { const i = idx.size; idx.set(`#${extra++}`, i); return i; };

  // 固定電位的節點：電源各相、大地
  const fixed = new Map<number, [number, number]>();
  for (const [tid, ph] of sources) {
    const v = PHASOR[ph]; if (!v) continue;
    const i = node(tid), was = fixed.get(i);
    if (was && (Math.abs(was[0] - v[0]) > 1e-6 || Math.abs(was[1] - v[1]) > 1e-6)) return EMPTY;   // 相間短路：交給電驛模擬器處理
    fixed.set(i, v);
  }
  const ground = new Set<number>();
  for (const d of q.devices) {
    if (d.kind !== 'GBAR' && d.kind !== 'EBAR') continue;
    // 銅排上每顆螺絲都是同一塊導體
    for (let k = 1; k <= (d.kind === 'GBAR' ? 5 : 4); k++) {
      const i = node(`${d.id}.${d.kind === 'GBAR' ? 'G' : 'E'}${k}`);
      if (fixed.has(i) && !ground.has(i)) return EMPTY;   // 相線碰到大地
      fixed.set(i, [0, 0]); ground.add(i);
    }
  }

  interface Adm { a: number; b: number; g: number; b2: number; coil?: string }
  const adm: Adm[] = [];
  const cts: { id: string; K: number; L: number; k: number; l: number }[] = [];
  const pts: { id: string; U: number; V: number; u: number; v: number }[] = [];
  const t = (d: { id: string }, x: string) => node(`${d.id}.${x}`);
  for (const d of q.devices) {
    if (d.kind === 'CT') {
      const c = { id: d.id, K: t(d, 'K'), L: t(d, 'L'), k: t(d, 'k'), l: t(d, 'l') };
      cts.push(c);
      adm.push({ a: c.k, b: c.l, g: 1 / CT_RM, b2: 0 });
    } else if (d.kind === 'PT') {
      const p = { id: d.id, U: t(d, 'U'), V: t(d, 'V'), u: t(d, 'u'), v: t(d, 'v') };
      pts.push(p);
      adm.push({ a: p.U, b: p.V, g: 1e-5, b2: 0 });   // 激磁支路：一次側串聯時（缺一條保險絲）各分一半電壓
    } else if (d.kind === 'TBLD') {
      // 三相平衡 Y 接負載：|Z| = V² / S，中性點浮接
      if (!(load.kva > 0)) continue;   // 無載
      const z = 220 * 220 / (load.kva * 1000);
      const pf = Math.max(.05, Math.min(1, load.pf)), sin = Math.sqrt(1 - pf * pf) * (load.lead ? -1 : 1);
      const star = newNode();
      for (const ph of ['A', 'B', 'C']) adm.push({ a: t(d, ph), b: star, g: pf / z, b2: -sin / z });
    }
  }
  for (const el of elements) {
    if (el.def.kind !== 'coil') continue;
    const k = el.device.kind;
    if (k !== 'WH' && k !== 'VARH' && k !== 'PFM' && k !== 'VM' && k !== 'AM') continue;
    const cur = k === 'AM' || (el.def.name ?? '').startsWith('I');
    adm.push({ a: node(el.t[0]), b: node(el.t[1]), g: 1 / (cur ? R_I : R_V), b2: 0, coil: el.key });
  }

  // 聯立方程式：每個節點一條 KCL，再加上每只比流器、比壓器各一條
  const n = idx.size, N = n + cts.length + pts.length;
  const re = Array.from({ length: N }, () => new Float64Array(N + 1));
  const im = Array.from({ length: N }, () => new Float64Array(N + 1));
  for (let i = 0; i < n; i++) re[i][i] += GMIN;
  for (const a of adm) {
    if (a.a === a.b) continue;
    re[a.a][a.a] += a.g; im[a.a][a.a] += a.b2; re[a.b][a.b] += a.g; im[a.b][a.b] += a.b2;
    re[a.a][a.b] -= a.g; im[a.a][a.b] -= a.b2; re[a.b][a.a] -= a.g; im[a.b][a.a] -= a.b2;
  }
  cts.forEach((c, j) => {
    const col = n + j;
    re[c.K][col] += 1; re[c.L][col] -= 1;                 // 一次電流由 K 流向 L
    re[c.k][col] -= 1 / CT_N; re[c.l][col] += 1 / CT_N;   // 二次電流由 k 流出到外部回路
    re[col][c.K] += 1; re[col][c.L] -= 1; re[col][col] -= CT_RP;
  });
  pts.forEach((p, j) => {
    const col = n + cts.length + j;
    re[p.u][col] -= 1; re[p.v][col] += 1;                 // 二次電流由 u 流出
    re[p.U][col] += PT_N; re[p.V][col] -= PT_N;           // 換算到一次側
    re[col][p.u] += 1; re[col][p.v] -= 1; re[col][p.U] -= PT_N; re[col][p.V] += PT_N; re[col][col] += PT_RS;
  });
  for (const [i, v] of fixed) {
    re[i].fill(0); im[i].fill(0);
    re[i][i] = 1; re[i][N] = v[0]; im[i][N] = v[1];
  }
  if (!gauss(re, im, N)) return EMPTY;
  const V = (i: number): [number, number] => [re[i][N], im[i][N]];
  const sub = (a: [number, number], b: [number, number]): [number, number] => [a[0] - b[0], a[1] - b[1]];
  const abs = (a: [number, number]) => Math.hypot(a[0], a[1]);

  // 線圈兩端電壓與電流（電流＝電壓 ÷ 線圈電阻）
  const coilV = new Map<string, [number, number]>();
  for (const a of adm) if (a.coil) coilV.set(a.coil, sub(V(a.a), V(a.b)));
  const volt = (key: string): [number, number] => coilV.get(key) ?? [0, 0];
  const amp = (key: string): [number, number] => { const v = volt(key); return [v[0] / R_I, v[1] / R_I]; };
  /** 複數功率 V·I* */
  const power = (v: [number, number], i: [number, number]): [number, number] => [v[0] * i[0] + v[1] * i[1], v[1] * i[0] - v[0] * i[1]];

  const values: Record<string, number> = {}, angle: Record<string, number> = {};
  for (const d of q.devices) {
    if (d.kind === 'VM') values[d.id] = abs(volt(`${d.id}.coil`)) * (d.ratio ?? RATIO.VM);
    else if (d.kind === 'AM') values[d.id] = abs(amp(`${d.id}.coil`)) * (d.ratio ?? RATIO.AM);
    else if (d.kind === 'WH' || d.kind === 'VARH') {
      const s1 = power(volt(`${d.id}.V12`), amp(`${d.id}.I1`)), s3 = power(volt(`${d.id}.V32`), amp(`${d.id}.I3`));
      values[d.id] = (d.kind === 'WH' ? s1[0] + s3[0] : s1[1] + s3[1]) * (d.ratio ?? RATIO[d.kind]) / 1000;
    } else if (d.kind === 'PFM') {
      const v = volt(`${d.id}.V23`), i = amp(`${d.id}.I1`);
      if (abs(v) < 5 || abs(i) < .05) { values[d.id] = 0; continue; }
      // S-T 線電壓落後 R 相電壓 90°：轉回來再和 R 相電流比相位
      let phi = Math.atan2(v[0], -v[1]) - Math.atan2(i[1], i[0]);
      while (phi > Math.PI) phi -= 2 * Math.PI;
      while (phi <= -Math.PI) phi += 2 * Math.PI;
      angle[d.id] = phi * 180 / Math.PI;
      // 刻度只有 LEAD 0.5 ～ 1 ～ LAG 0.5（±60°）；超出去（電壓或電流線圈極性接反）指針打到底
      const lim = Math.PI / 3, shown = Math.max(-lim, Math.min(lim, phi));
      values[d.id] = Math.cos(shown) * (phi < 0 ? -1 : 1);
    }
  }
  const ptShort = pts.filter((_, j) => abs(V(n + cts.length + j)) > 5).map(p => p.id);
  const ctOpen = cts.filter(c => abs(sub(V(c.k), V(c.l))) > 50).map(c => c.id);

  // 帶電的儀表回路：節點對地有電壓，或有電流流過接在上面的電流線圈／比流器二次側
  const liveNode = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (!ground.has(i) && abs(V(i)) > 3) liveNode[i] = 1;
  for (const a of adm) if (a.coil && a.g > 1 && abs(sub(V(a.a), V(a.b))) * a.g > .05) { liveNode[a.a] = 1; liveNode[a.b] = 1; }
  cts.forEach((c, j) => { if (abs(V(n + j)) / CT_N > .05) { liveNode[c.k] = 1; liveNode[c.l] = 1; } });
  for (const g of ground) liveNode[g] = 0;
  return {
    values, angle, ptShort, ctOpen,
    live: (tid: string) => { const i = idx.get(uf.find(tid)); return i !== undefined && i < n && liveNode[i] === 1; },
  };
}

/** 複數高斯消去（部分選主元）；解放在最後一欄。矩陣奇異回 false */
function gauss(re: Float64Array[], im: Float64Array[], N: number): boolean {
  for (let c = 0; c < N; c++) {
    let p = c, best = Math.hypot(re[c][c], im[c][c]);
    for (let r = c + 1; r < N; r++) { const m = Math.hypot(re[r][c], im[r][c]); if (m > best) { best = m; p = r; } }
    if (best < 1e-13) return false;
    if (p !== c) { [re[p], re[c]] = [re[c], re[p]]; [im[p], im[c]] = [im[c], im[p]]; }
    const pr = re[c][c], pi = im[c][c], den = pr * pr + pi * pi;
    for (let r = c + 1; r < N; r++) {
      const ar = re[r][c], ai = im[r][c];
      if (ar === 0 && ai === 0) continue;
      const fr = (ar * pr + ai * pi) / den, fi = (ai * pr - ar * pi) / den;
      const rr = re[r], ri = im[r], cr = re[c], ci = im[c];
      for (let k = c; k <= N; k++) { rr[k] -= fr * cr[k] - fi * ci[k]; ri[k] -= fr * ci[k] + fi * cr[k]; }
    }
  }
  for (let c = N - 1; c >= 0; c--) {
    let sr = re[c][N], si = im[c][N];
    for (let k = c + 1; k < N; k++) { sr -= re[c][k] * re[k][N] - im[c][k] * im[k][N]; si -= re[c][k] * im[k][N] + im[c][k] * re[k][N]; }
    const pr = re[c][c], pi = im[c][c], den = pr * pr + pi * pi;
    re[c][N] = (sr * pr + si * pi) / den; im[c][N] = (si * pr - sr * pi) / den;
  }
  return true;
}
