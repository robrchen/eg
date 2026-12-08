import type { DeviceInstance, ElementDef, QuestionDef, Wire } from '../model/types';
import { defOf } from '../library';
import { UnionFind } from './netlist';
import { solveMeters, type LoadSpec, type MeterResult } from './metering';

export interface DevState {
  actuated: boolean;   // 線圈得電（MC）/ 計時中（TR）
  timerMs: number;
  timedOut: boolean;
  tripped: boolean;    // TH-RY
  pressed: boolean;    // PB（EMS 自鎖型按一下鎖住）
  blown: boolean;      // D-F
  latched: boolean;    // KR 保持電驛：設定中（斷電仍保持）
  actuated2: boolean;  // 61F-G2 第二組電驛 U2（異常水位）
  count: number;       // 計數器目前的計數值
  edge: boolean;       // 計數器 COUNT IN 上一個 tick 的準位（抓上升緣用）
  pos: number;         // 多段切換開關（VS／AS）目前的檔位，0＝OFF
}

export interface ElementInst {
  key: string;         // 'MCF.coil' / 'MCF.a左' / 'G.lamp'
  device: DeviceInstance;
  def: ElementDef;
  t: [string, string]; // 全域端子 id
}

/** A／B／C 為三相；P／N 為整流器直流輸出的 +／−、D 為計數器的 +12V（直流沒有相別，用假想相讓同一套「跨兩相就得電」的判斷也適用） */
export type Phase = 'A' | 'B' | 'C' | 'P' | 'N' | 'D'
  | 'X';   // 儀表回路（比壓器、比流器二次側）帶電：只給視圖顯示用，不參與得電判斷

export interface SimOptions { timerSec?: number; tickMs?: number; trace?: boolean }

/** 器具狀態變化（動作解說用） */
export type DeviceWhat = 'actuate' | 'release' | 'timer-start' | 'timer-done' | 'timer-reset'
  | 'offdelay-start' | 'offdelay-done' | 'offdelay-cancel' | 'latch-set' | 'latch-reset' | 'blown'
  | 'ratchet'        // 棘輪電驛翻轉
  | 'level-on' | 'level-off'    // 液面控制器內部電驛動作／復歸
  | 'level2-on' | 'level2-off'  // 61F-G2 第二組電驛（異常水位）動作／復歸
  | 'count' | 'count-up' | 'count-reset'   // 計數器：計數加一（ms 欄放目前計數）、計到設定值、歸零
  | 'ats-run' | 'ats-a' | 'ats-b'           // ATS：切換馬達開始轉、機構到常用側、到備用側
  | 'pt-short' | 'ct-open';                 // 比壓器二次側短路、比流器二次側開路
export type ActionKind = 'nfb' | 'press' | 'release' | 'trip' | 'reset'
  | 'switch'   // 切換式器具（COS 手動／自動、FS 有水／無水）
  | 'select'   // 多段切換開關換檔（reason 為檔位名稱）
  | 'level';   // 水塔水位改變（reason 為百分比）
/**
 * 模擬事件（trace 開啟才記錄）。同一個 wave 是同一波變化：
 * 使用者動作自成一波；之後每個 tick 一波——本 tick 用「上一波翻轉後的接點」算得電，所以第 n 波就是第 n-1 波的結果。
 */
export type SimEvent =
  | { kind: 'action'; wave: number; t: number; action: ActionKind; dev: string; on: boolean; reason?: string }
  | { kind: 'contact'; wave: number; t: number; key: string; dev: string; name: string; closed: boolean }
  | { kind: 'power'; wave: number; t: number; key: string; dev: string; el: 'coil' | 'lamp' | 'buzzer'; name?: string; on: boolean }
  | { kind: 'device'; wave: number; t: number; dev: string; what: DeviceWhat; ms?: number }
  | { kind: 'live'; wave: number; t: number; on: string[]; off: string[] }
  | { kind: 'short'; wave: number; t: number };

/**
 * 逐 tick 的電驛邏輯模擬器。
 * 每 tick 以「上一 tick 的接點狀態」建立導通網路，判定負載是否跨接兩相而得電，再更新狀態。
 */
export class Simulator {
  readonly elements: ElementInst[] = [];
  readonly state = new Map<string, DevState>();
  nfbOn = false;
  /** 各只 NFB 的 ON／OFF：題目有自訂電源（sources，第七題）時每只分開；其他題目只有一個主開關，看 nfbOn */
  private nfbs = new Map<string, boolean>();
  /** 自訂電源裡受 NFB 控制的那幾只（依出現順序） */
  readonly nfbIds: string[];
  shortCircuit = false;
  timerMs: number;
  readonly tickMs: number;
  /** 上一 tick 得電的元件 key */
  energized = new Set<string>();
  /** 水塔水位 0（空）～1（滿）；E2 電極在 0.35、E1 在 0.85（第三題；其他題目用不到） */
  level = 0;
  /** 自動水位：依吸合中的泵接觸器數量注水、固定耗水（場景動畫的開關；評審劇本用 level 動作直接設定） */
  hydro = false;
  /** 污水池進水量（每秒水位增量；第四題自動水位用）：一般 0.03、大量 0.10（一台泵排不完 → 升到異常水位） */
  inflow = .03;
  /** 每台污水泵的排水量（每秒水位減量） */
  static readonly PUMP_OUT = .07;
  /** 門的位置 0（全關）～1（全開）：第六題依開門／關門接觸器吸合推算，全程 DOOR_MS */
  door = 0;
  static readonly DOOR_MS = 3000;
  /** 門自動帶動限制開關：開到底壓下全開 LS、關到底壓下全關 LS（關掉就由使用者自己點 LS） */
  doorAuto = true;
  /**
   * ATS 切換機構的位置（第七題）：0＝常用側（A）、1＝備用側（B）。切換馬達單方向帶動凸輪，
   * 得電就往下一個位置轉（0→1→2＝0），全程 ATS_MS；LSA 在 0 動作、LSB 在 1 動作。
   */
  ats = 0;
  static readonly ATS_MS = 1500;
  /** 顯示用：0（常用側）～1（備用側）之間的位置 */
  get atsFrac(): number { return this.ats <= 1 ? this.ats : 2 - this.ats; }
  /** 自動沖壓（第五題場景）：運轉用接觸器吸合時，每 STROKE_MS 壓一下限制開關 */
  autoStroke = false;
  static readonly STROKE_MS = 1000;
  private strokeAcc = 0;
  private strokeDown = -1;
  /** 計數器設定值（通電測試中可改；沒改過就用題目裡器具的 preset） */
  private presets = new Map<string, number>();
  presetOf(d: DeviceInstance): number { return this.presets.get(d.id) ?? d.preset ?? 5; }
  setPreset(device: string, n: number): void { this.presets.set(device, Math.max(1, Math.min(99, Math.round(n)))); }
  /** 模擬負載（第八題）：容量、功因、超前或滯後；通電測試中可以改 */
  load: LoadSpec = { kva: 10, pf: .8, lead: false };
  private meterCache: { sig: string; res: MeterResult } | null = null;
  /** 儀表讀值（第八題）：依目前的接線、切換開關檔位、NFB 狀態用相量算出；狀態沒變就用上一次的結果 */
  meters(): MeterResult {
    let sig = `${this.wires.length}|${this.load.kva}|${this.load.pf}|${this.load.lead}|`;
    for (const el of this.elements) if (el.def.kind !== 'coil' && el.def.kind !== 'lamp' && el.def.kind !== 'buzzer') sig += this.closed(el) ? '1' : '0';
    const src = this.sources();
    sig += '|' + src.map(s => s[0] + s[1]).join(',');
    if (this.meterCache?.sig === sig && this.meterWires === this.wires) return this.meterCache.res;
    const res = solveMeters(this.q, this.wires, this.elements, el => this.closed(el), src, this.load);
    this.meterCache = { sig, res }; this.meterWires = this.wires;
    return res;
  }
  private meterWires: Wire[] | null = null;
  private readonly hasMeters: boolean;
  /** 上一 tick 的儀表異常（動作解說用） */
  private meterFault = { ptShort: false, ctOpen: false };
  /** 上一 tick 各端子的 root 與 root 上的相別（供視圖顯示帶電） */
  lastUF: UnionFind | null = null;
  lastPhases = new Map<string, Set<Phase>>();
  elapsedMs = 0;
  /** 記錄事件給「動作解說」；評審與劇本不開，零額外負擔 */
  readonly trace: boolean;
  private events: SimEvent[] = [];
  private wave = 0;
  private tickNo = 0;
  /** 接點或電源變了，下一 tick 要比對端子帶電 */
  private dirty = true;
  private prevLive = new Map<string, Phase | null>();
  /** 按鈕按下時的 tick 編號：按下後還沒經過任何 tick 就放開，放開延到下一 tick 結尾（最短按壓一 tick） */
  private pressTick = new Map<string, number>();
  private pendingRelease = new Set<string>();
  /** 切換開關轉動途中（先斷後接）：這一個 tick 兩邊接點都不通，轉到位後才接上另一邊 */
  private transit = new Set<string>();

  constructor(readonly q: QuestionDef, public wires: Wire[], opts: SimOptions = {}) {
    this.timerMs = (opts.timerSec ?? q.timerDefaultSec) * 1000;
    this.tickMs = opts.tickMs ?? 50;
    this.trace = !!opts.trace;
    this.nfbIds = [...new Set((q.sources ?? []).flatMap(s => (s.nfb ? [s.nfb] : [])))];
    for (const d of q.devices) {
      // 浮球開關預設「給水源有水」（pressed＝浮起）
      this.state.set(d.id, { actuated: false, timerMs: 0, timedOut: false, tripped: false, pressed: d.kind === 'FS', blown: false, latched: false, actuated2: false, count: 0, edge: false, pos: 0 });
      for (const el of defOf(d.kind).elements) {
        const name = el.kind === 'contact' ? el.name : (el.kind === 'coil' && el.name) || el.kind;
        this.elements.push({ key: `${d.id}.${name}`, device: d, def: el, t: [`${d.id}.${el.t[0]}`, `${d.id}.${el.t[1]}`] });
      }
    }
    for (const el of this.elements) this.byPair.set(el.t[0] < el.t[1] ? `${el.t[0]}|${el.t[1]}` : `${el.t[1]}|${el.t[0]}`, el);
    this.hasMeters = q.devices.some(d => d.kind === 'PT' || d.kind === 'CT');
  }

  reset(): void {
    for (const [id, s] of this.state) Object.assign(s, { actuated: false, timerMs: 0, timedOut: false, tripped: false, pressed: this.q.devices.find(d => d.id === id)?.kind === 'FS', blown: false, latched: false, actuated2: false, count: 0, edge: false, pos: 0 });
    this.meterCache = null; this.meterFault = { ptShort: false, ctOpen: false };
    this.strokeAcc = 0; this.strokeDown = -1; this.door = 0; this.ats = 0;
    this.nfbs.clear(); this.nfbOn = false; this.shortCircuit = false; this.energized.clear(); this.elapsedMs = 0; this.level = 0;
    this.lastUF = null; this.lastPhases.clear();
    this.events = []; this.prevLive.clear(); this.pressTick.clear(); this.pendingRelease.clear(); this.transit.clear(); this.dirty = true;
  }

  private byPair = new Map<string, ElementInst>();
  /** 兩個端子之間那個元件的現況：接點／保險絲回 closed，線圈／燈／蜂鳴器回 on（單線圖通電常駐顯示用） */
  pairState(a: string, b: string): { closed?: boolean; on?: boolean } | null {
    const el = this.byPair.get(a < b ? `${a}|${b}` : `${b}|${a}`);
    if (!el) return null;
    const k = el.def.kind;
    return k === 'contact' || k === 'link' ? { closed: this.closed(el) } : { on: this.energized.has(el.key) };
  }

  /** 取走累積的事件（動作解說） */
  drainEvents(): SimEvent[] { const e = this.events; this.events = []; return e; }
  private emit(e: SimEvent): void {
    this.events.push(e);
    if (this.events.length > 4000) this.events.splice(0, this.events.length - 4000);
  }
  private contactState(): Map<ElementInst, boolean> | null {
    if (!this.trace) return null;
    const m = new Map<ElementInst, boolean>();
    for (const el of this.elements) if (el.def.kind === 'contact') m.set(el, this.closed(el));
    return m;
  }
  /** 比對接點前後，翻轉的記一筆 */
  private diffContacts(before: Map<ElementInst, boolean> | null, wave: number): void {
    if (!before) return;
    for (const [el, was] of before) {
      const now = this.closed(el);
      if (now === was) continue;
      this.dirty = true;
      this.emit({ kind: 'contact', wave, t: this.elapsedMs, key: el.key, dev: el.device.id, name: el.def.kind === 'contact' ? el.def.name : '', closed: now });
    }
  }
  /** 使用者動作：自成一波 */
  private userAction(action: ActionKind, dev: string, on: boolean, change: () => void, reason?: string): void {
    const before = this.contactState();
    change();
    this.dirty = true;
    if (!this.trace) return;
    const wave = ++this.wave;
    this.emit({ kind: 'action', wave, t: this.elapsedMs, action, dev, on, reason });
    this.diffContacts(before, wave);
  }

  /** 這只 NFB 是不是投入中（一般題目只有一個主開關，所有 NFB 同進退） */
  nfbIs(id: string): boolean { return this.nfbIds.length ? !!this.nfbs.get(id) : this.nfbOn; }
  /** 投入／切離 NFB。有自訂電源的題目可指定哪一只（id 省略＝全部一起）；nfbOn 表示「至少一只投入」 */
  nfb(on: boolean, reason?: string, id?: string): void {
    if (!this.nfbIds.length) {
      if (on === this.nfbOn) return;
      this.userAction('nfb', 'NFB', on, () => { this.nfbOn = on; }, reason);
      return;
    }
    for (const n of id && this.nfbIds.includes(id) ? [id] : this.nfbIds) {
      if (!!this.nfbs.get(n) === on) continue;
      this.userAction('nfb', n, on, () => { this.nfbs.set(n, on); this.nfbOn = this.nfbIds.some(x => this.nfbs.get(x)); }, reason);
    }
  }
  press(device: string, down: boolean): void {
    const s = this.state.get(device); if (!s) return;
    const inst = this.q.devices.find(d => d.id === device);
    // 切換式（COS 旋鈕、FS 浮球、水銀浮球開關用手抬起／放下）：點一下換一個狀態
    if (inst?.kind === 'COS' || inst?.kind === 'FS' || inst?.kind === 'BS' || inst?.kind === 'PH') { if (down) this.setSwitch(device, !s.pressed); return; }
    // 多段切換開關（VS／AS）：點一下轉到下一檔
    if (inst?.kind === 'VS' || inst?.kind === 'AS') { if (down) this.setSel(device, (s.pos + 1) % 4); return; }
    // 自鎖型（EMS）：按一下鎖住、再按一下解除；放開不動作
    if (inst?.latch) {
      if (down) this.userAction('press', device, !s.pressed, () => { s.pressed = !s.pressed; });
      return;
    }
    if (down) {
      if (s.pressed) return;
      this.pressTick.set(device, this.tickNo);
      this.userAction('press', device, true, () => { s.pressed = true; });
    } else {
      if (!s.pressed) return;
      if (this.pressTick.get(device) === this.tickNo) { this.pendingRelease.add(device); return; }
      this.userAction('release', device, false, () => { s.pressed = false; });
    }
  }
  /** 計時器設定（毫秒）：器具自己的 timerSec 優先，否則用通電測試滑桿 */
  timerOf(d: DeviceInstance): number { return d.timerSec !== undefined ? d.timerSec * 1000 : this.timerMs; }
  trip(device: string, on: boolean): void {
    const s = this.state.get(device); if (!s || s.tripped === on) return;
    this.userAction(on ? 'trip' : 'reset', device, on, () => { s.tripped = on; });
  }
  /** 切換式器具（COS：on＝自動 A；FS：on＝有水）直接設狀態 */
  setSwitch(device: string, on: boolean): void {
    const s = this.state.get(device); if (!s || s.pressed === on) return;
    const k = this.q.devices.find(d => d.id === device)?.kind;
    this.userAction('switch', device, on, () => { s.pressed = on; if (k === 'COS') this.transit.add(device); });
  }
  /** 多段切換開關（VS／AS）轉到第 pos 檔（0＝OFF） */
  setSel(device: string, pos: number): void {
    const s = this.state.get(device); if (!s) return;
    const p = Math.max(0, Math.min(3, Math.round(pos)));
    if (s.pos === p) return;
    const k = this.q.devices.find(d => d.id === device)?.kind;
    const names = k === 'VS' ? ['OFF', 'RS', 'ST', 'TR'] : ['OFF', 'R', 'S', 'T'];
    this.userAction('select', device, p > 0, () => { s.pos = p; }, names[p]);
  }
  /** 水塔水位 0～1（自成一波：電極接點可能翻轉） */
  setLevel(v: number): void {
    const nv = Math.max(0, Math.min(1, v));
    if (nv === this.level) return;
    this.userAction('level', '水塔', nv > this.level, () => { const prev = this.level; this.level = nv; this.updateFloats(prev); }, `${Math.round(nv * 100)}%`);
  }
  /** 水銀浮球開關隨水位動作：往上越過 levelOn 浮起（閉合），往下越過 levelOff 落下（打開）；中間維持原狀（上下仰角的遲滯） */
  private updateFloats(prev: number): void {
    for (const d of this.q.devices) {
      if (d.kind !== 'BS') continue;
      const s = this.state.get(d.id)!;
      const on = d.levelOn ?? .6, off = d.levelOff ?? .2;
      if (prev < on && this.level >= on) s.pressed = true;
      else if (prev > off && this.level <= off) s.pressed = false;
    }
  }
  /** 水位對電極：E1（高）0.85、E2（低）0.35 */
  static readonly E1 = .85;
  static readonly E2 = .35;

  /** 接點目前是否閉合 */
  private closed(el: ElementInst): boolean {
    const d = el.def;
    const s = this.state.get(el.device.id)!;
    if (d.kind === 'link') return !(d.fuse && s.blown);
    if (d.kind !== 'contact') return false;
    if (this.transit.has(el.device.id)) return false;
    let act = false;
    switch (d.driver) {
      case 'coil': act = s.actuated; break;
      case 'timer': act = s.timedOut; break;
      case 'trip': act = s.tripped; break;
      case 'press': act = s.pressed; break;
      case 'offdelay': act = s.actuated; break;
      case 'latch': act = s.latched; break;
      case 'level': act = s.actuated; break;
      case 'water1': act = this.level >= Simulator.E1; break;
      case 'water2': act = this.level >= Simulator.E2; break;
      case 'float': act = s.pressed; break;
      case 'level2': act = s.actuated2; break;
      case 'bs': act = s.pressed; break;
      case 'atsA': act = this.ats === 0; break;
      case 'atsB': act = this.ats === 1; break;
      case 'sel': act = !!d.pos?.includes(s.pos); break;
    }
    return d.type === 'a' ? act : !act;
  }

  private sources(): [string, Phase][] {
    // 題目自訂電源（第七題）：每個電源點各自看它那只 NFB
    if (this.q.sources) return this.q.sources.filter(s => !s.nfb || this.nfbs.get(s.nfb)).map(s => [s.t, s.phase] as [string, Phase]);
    // TB1 平常在 NFB 電源側（永遠有電）；第四題的 TB1 在主開關 NFB3 負載側，沒投入就沒電
    const out: [string, Phase][] = this.q.tb1AfterNfb && !this.nfbOn ? [] : [['TB1.A', 'A'], ['TB1.B', 'B'], ['TB1.C', 'C']];
    if (this.nfbOn) out.push(['NFB.A', 'A'], ['NFB.B', 'B'], ['NFB.C', 'C']);
    // 直流電源：整流器（變壓器一次側有電時）送出 +／−；計數器有電時送出 +12V
    for (const d of this.q.devices) {
      if (d.kind !== 'TRREC' && d.kind !== 'CNT') continue;
      if (!this.state.get(d.id)!.actuated) continue;
      if (d.kind === 'TRREC') out.push([`${d.id}.DC+`, 'P'], [`${d.id}.DC-`, 'N']);
      else out.push([`${d.id}.V+`, 'D']);
    }
    return out;
  }

  /** 建立目前導通網路並回傳 root→相別 */
  solve(): { uf: UnionFind; phases: Map<string, Set<Phase>> } {
    const uf = new UnionFind();
    for (const w of this.wires) uf.union(w.a, w.b);
    for (const p of this.q.passThrough) uf.union(p.a, p.b);
    for (const el of this.elements) if (this.closed(el)) uf.union(el.t[0], el.t[1]);
    const phases = new Map<string, Set<Phase>>();
    for (const [tid, ph] of this.sources()) {
      const r = uf.find(tid);
      const set = phases.get(r) ?? new Set<Phase>();
      set.add(ph);
      phases.set(r, set);
    }
    return { uf, phases };
  }

  tick(dt = this.tickMs): void {
    this.tickNo++;
    const tr = this.trace;
    const wave = tr ? ++this.wave : 0;
    const before = this.contactState();
    const prevEnergized = this.energized;
    const prev = tr ? new Map([...this.state].map(([k, v]) => [k, { ...v }])) : null;
    const wasShort = this.shortCircuit;
    const doLive = tr && this.dirty;
    this.dirty = false;

    const { uf, phases } = this.solve();
    this.lastUF = uf; this.lastPhases = phases;
    this.elapsedMs += dt;
    this.hydroTick(dt);
    this.doorTick(dt);

    // 短路：同一節點出現兩相 → 保險絲燒斷
    let short = false;
    for (const set of phases.values()) if (set.size > 1) short = true;
    // 儀表回路（第八題）：比壓器二次側被短路也算短路——一次側的保險絲燒斷
    let fault = { ptShort: false, ctOpen: false };
    if (this.hasMeters) {
      const m = this.meters();
      fault = { ptShort: m.ptShort.length > 0, ctOpen: m.ctOpen.length > 0 };
      if (fault.ptShort) short = true;
    }
    if (short) {
      this.shortCircuit = true;
      for (const d of this.q.devices) if (d.kind === 'DF' || d.kind === 'DFL') this.state.get(d.id)!.blown = true;
    }

    const energized = new Set<string>();
    for (const el of this.elements) {
      const k = el.def.kind;
      if (k !== 'coil' && k !== 'lamp' && k !== 'buzzer') continue;
      const p1 = phases.get(uf.find(el.t[0])), p2 = phases.get(uf.find(el.t[1]));
      if (p1 && p2 && p1.size === 1 && p2.size === 1 && [...p1][0] !== [...p2][0]) energized.add(el.key);
    }
    this.energized = energized;

    for (const d of this.q.devices) {
      const s = this.state.get(d.id)!;
      const coilOn = energized.has(`${d.id}.coil`);
      if (d.kind === 'MC' || d.kind === 'MCP' || d.kind === 'TRREC') s.actuated = coilOn;
      // 計數器：有電才動作；COUNT IN 接到 +12V 的那一刻加一，RESET IN 接到 +12V 就歸零；計到設定值輸出接點動作並保持到復歸
      if (d.kind === 'CNT') {
        const same = (a: string, b: string) => uf.same(`${d.id}.${a}`, `${d.id}.${b}`);
        if (!coilOn) { s.count = 0; s.latched = false; s.edge = false; }
        else {
          const inp = same('V+', 'CNT');
          if (same('V+', 'RST')) { s.count = 0; s.latched = false; }
          else if (inp && !s.edge && !s.latched) s.count++;
          s.edge = inp;
          if (s.count >= this.presetOf(d)) s.latched = true;
        }
        s.actuated = coilOn;
      }
      if (d.kind === 'TR' || d.kind === 'TRI' || d.kind === 'TRN') {
        s.actuated = coilOn;
        if (coilOn) { s.timerMs += dt; s.timedOut = s.timerMs >= this.timerOf(d); }
        else { s.timerMs = 0; s.timedOut = false; }
      }
      // 斷電延遲：得電立即動作；斷電後繼續計時（不需電源），到時才復歸
      if (d.kind === 'TRF') {
        if (coilOn) { s.actuated = true; s.timerMs = 0; }
        else if (s.actuated) { s.timerMs += dt; if (s.timerMs >= this.timerOf(d)) { s.actuated = false; s.timerMs = 0; } }
      }
      // 保持電驛：SC 設定、RC 復歸；兩個都沒電就維持原狀
      if (d.kind === 'KR') {
        const set = energized.has(`${d.id}.SC`), rst = energized.has(`${d.id}.RC`);
        if (set && !rst) s.latched = true;
        else if (rst && !set) s.latched = false;
        s.actuated = s.latched;
      }
      if (d.kind === 'RY' || d.kind === 'RY3' || d.kind === 'ATS' || d.kind === 'PT') s.actuated = coilOn;
      // 光電開關：有電而且光被遮住（pressed＝有人）才動作
      if (d.kind === 'PH') s.actuated = coilOn && s.pressed;
      // 棘輪電驛：線圈由無電變有電的那一刻翻轉一次
      if (d.kind === 'MR') {
        if (coilOn && !prevEnergized.has(`${d.id}.coil`)) s.latched = !s.latched;
        s.actuated = coilOn;
      }
      // 液面控制器：電源有電，E1 碰水（E1-E3 經水、經考生配線相通）就動作；動作後 E2 仍碰水就保持
      if (d.kind === 'LC') {
        const same = (a: string, b: string) => uf.same(`${d.id}.${a}`, `${d.id}.${b}`);
        s.actuated = coilOn && (same('E1', 'E3') || (s.actuated && same('E2', 'E3')));
      }
      // 61F-G2：U1 同 61F-G（E1-E3 相通動作、E2-E3 自保持）；U2 在 E4-E3 相通（異常水位）時動作。電極之間由浮球接點＋考生配線接通
      if (d.kind === 'LC2') {
        const same = (a: string, b: string) => uf.same(`${d.id}.${a}`, `${d.id}.${b}`);
        s.actuated = coilOn && (same('E1', 'E3') || (s.actuated && same('E2', 'E3')));
        s.actuated2 = coilOn && same('E4', 'E3');
      }
    }

    this.atsTick(dt);
    if (tr && this.hasMeters) {
      const m = this.meters();
      if (fault.ptShort && !this.meterFault.ptShort) for (const id of m.ptShort) this.emit({ kind: 'device', wave, t: this.elapsedMs, dev: id, what: 'pt-short' });
      if (fault.ctOpen && !this.meterFault.ctOpen) for (const id of m.ctOpen) this.emit({ kind: 'device', wave, t: this.elapsedMs, dev: id, what: 'ct-open' });
    }
    this.meterFault = fault;
    // 切換開關轉到位：另一邊接點這時才接上（下一個 tick 生效）
    if (this.transit.size) { this.transit.clear(); this.dirty = true; }
    if (tr) this.traceTick(wave, prevEnergized, prev!, wasShort, before, doLive);
    // 最短按壓一 tick：按下與放開在同一個 tick 之間發生的，這時才放開
    for (const dev of this.pendingRelease) {
      const s = this.state.get(dev); if (!s) continue;
      this.userAction('release', dev, false, () => { s.pressed = false; });
    }
    this.pendingRelease.clear();
    this.strokeTick(dt);
  }

  /** 自動沖壓：運轉中每 STROKE_MS 壓一下限制開關 0.2 秒（停機就不再壓；已壓下的照樣放開） */
  private strokeTick(dt: number): void {
    const sc = this.q.scene;
    if (sc?.kind !== 'press') return;
    if (this.strokeDown >= 0) {
      this.strokeDown += dt;
      if (this.strokeDown >= 200) { this.strokeDown = -1; this.press(sc.ls, false); }
      return;
    }
    if (!this.autoStroke || !this.state.get(sc.mc)?.actuated) { this.strokeAcc = 0; return; }
    this.strokeAcc += dt;
    if (this.strokeAcc >= Simulator.STROKE_MS && !this.state.get(sc.ls)?.pressed) { this.strokeAcc = 0; this.strokeDown = 0; this.press(sc.ls, true); }
  }

  /** 本 tick 的差異：得電、器具狀態、接點翻轉、端子帶電 */
  private traceTick(wave: number, prevEnergized: Set<string>, prev: Map<string, DevState>, wasShort: boolean,
    before: Map<ElementInst, boolean> | null, doLive: boolean): void {
    const t = this.elapsedMs;
    if (this.shortCircuit && !wasShort) this.emit({ kind: 'short', wave, t });
    for (const el of this.elements) {
      const k = el.def.kind;
      if (k !== 'coil' && k !== 'lamp' && k !== 'buzzer') continue;
      const on = this.energized.has(el.key);
      if (on === prevEnergized.has(el.key)) continue;
      this.dirty = true;
      this.emit({ kind: 'power', wave, t, key: el.key, dev: el.device.id, el: k, name: el.def.kind === 'coil' ? el.def.name : undefined, on });
    }
    for (const d of this.q.devices) {
      const s = this.state.get(d.id)!, p = prev.get(d.id)!;
      const ev = (what: DeviceWhat, ms?: number) => this.emit({ kind: 'device', wave, t, dev: d.id, what, ms });
      const coilOn = this.energized.has(`${d.id}.coil`), coilWas = prevEnergized.has(`${d.id}.coil`);
      if ((d.kind === 'MC' || d.kind === 'MCP' || d.kind === 'TRREC') && s.actuated !== p.actuated) ev(s.actuated ? 'actuate' : 'release');
      if (d.kind === 'CNT') {
        if (s.count > p.count) ev('count', s.count);
        if (s.latched && !p.latched) ev('count-up', this.presetOf(d));
        if ((p.latched && !s.latched) || (p.count > 0 && s.count === 0)) ev('count-reset');
      }
      if (d.kind === 'TR' || d.kind === 'TRI' || d.kind === 'TRN') {
        if (coilOn && !coilWas) ev('timer-start', this.timerOf(d));
        if (s.timedOut && !p.timedOut) ev('timer-done', this.timerOf(d));
        if (!coilOn && coilWas) ev('timer-reset');
      }
      if (d.kind === 'TRF') {
        if (s.actuated && !p.actuated) ev('actuate');
        else if (coilOn && !coilWas && p.actuated) ev('offdelay-cancel');
        if (!coilOn && coilWas && s.actuated) ev('offdelay-start', this.timerOf(d));
        if (!s.actuated && p.actuated) ev('offdelay-done', this.timerOf(d));
      }
      if (d.kind === 'KR' && s.latched !== p.latched) ev(s.latched ? 'latch-set' : 'latch-reset');
      if (d.kind === 'MR' && s.latched !== p.latched) ev('ratchet');
      if ((d.kind === 'RY' || d.kind === 'RY3' || d.kind === 'PH') && s.actuated !== p.actuated) ev(s.actuated ? 'actuate' : 'release');
      if (d.kind === 'ATS' && s.actuated && !p.actuated) ev('ats-run');
      if ((d.kind === 'LC' || d.kind === 'LC2') && s.actuated !== p.actuated) ev(s.actuated ? 'level-on' : 'level-off');
      if (d.kind === 'LC2' && s.actuated2 !== p.actuated2) ev(s.actuated2 ? 'level2-on' : 'level2-off');
      if ((d.kind === 'DF' || d.kind === 'DFL') && s.blown && !p.blown) ev('blown');
      if (d.kind === 'PT' && s.actuated !== p.actuated) ev(s.actuated ? 'actuate' : 'release');
    }
    this.diffContacts(before, wave);
    if (doLive) this.diffLive(wave);
  }

  /** 端子帶電的前後差異（只在接點或電源變過之後才比對） */
  private diffLive(wave: number): void {
    const on: string[] = [], off: string[] = [];
    for (const d of this.q.devices) for (const td of defOf(d.kind).terminals) {
      const tid = `${d.id}.${td.id}`;
      const ph = this.terminalPhase(tid), was = this.prevLive.get(tid) ?? null;
      if (ph === was) continue;
      this.prevLive.set(tid, ph);
      if (ph && !was) on.push(tid); else if (!ph && was) off.push(tid);
    }
    if (on.length || off.length) this.emit({ kind: 'live', wave, t: this.elapsedMs, on, off });
  }

  /** ATS 切換機構：切換馬達這個 tick 得電就往下一個位置轉；轉到常用側（0）或備用側（1）就停在定位上，下一個 tick 限制開關才會切斷馬達（仍有電就繼續轉往另一側） */
  private atsTick(dt: number): void {
    const d = this.q.devices.find(x => x.kind === 'ATS');
    if (!d || !this.state.get(d.id)!.actuated) return;
    const prev = this.ats;
    let nv = prev + dt / Simulator.ATS_MS;
    if (prev < 1 && nv >= 1) nv = 1;
    else if (nv >= 2) nv = 0;
    this.ats = nv; this.dirty = true;
    if (this.trace && (nv === 0 || nv === 1)) this.emit({ kind: 'device', wave: this.wave, t: this.elapsedMs, dev: d.id, what: nv === 0 ? 'ats-a' : 'ats-b' });
  }

  /** 自動門：開門／關門接觸器單獨吸合時門往那邊移動；門自動帶動限制開關時，到底就壓下對應的 LS */
  private doorTick(dt: number): void {
    const sc = this.q.scene;
    if (sc?.kind !== 'door') return;
    const op = !!this.state.get(sc.open)?.actuated, cl = !!this.state.get(sc.close)?.actuated;
    if (op !== cl) {
      const nv = Math.max(0, Math.min(1, this.door + (op ? 1 : -1) * dt / Simulator.DOOR_MS));
      if (nv !== this.door) { this.door = nv; this.dirty = true; }
    }
    if (!this.doorAuto) return;
    for (const [id, on] of [[sc.lsOpen, this.door >= 1], [sc.lsClose, this.door <= 0]] as const) {
      const s = this.state.get(id);
      if (s && s.pressed !== on) { s.pressed = on; this.dirty = true; }
    }
  }

  /** 自動水位：每台吸合中的泵注水 0.06/s（給水源要有水），固定耗水 0.03/s */
  private hydroTick(dt: number): void {
    const sc = this.q.scene;
    // 污水池：持續進水，每台吸合中的泵往外排
    if (this.hydro && sc?.kind === 'sump') {
      const out = sc.pumps.filter(id => this.state.get(id)?.actuated).length * Simulator.PUMP_OUT;
      const prev = this.level;
      const nv = Math.max(0, Math.min(1, prev + (this.inflow - out) * dt / 1000));
      if (nv !== prev) { this.level = nv; this.updateFloats(prev); this.dirty = true; }
      return;
    }
    if (!this.hydro || sc?.kind !== 'pump') return;
    const fsOn = this.state.get(sc.fs)?.pressed ?? true;
    const pumping = fsOn ? sc.pumps.filter(id => this.state.get(id)?.actuated).length : 0;
    const nv = Math.max(0, Math.min(1, this.level + (pumping * .06 - .03) * dt / 1000));
    if (nv !== this.level) { this.level = nv; this.dirty = true; }
  }

  run(ms: number): void { for (let t = 0; t < ms; t += this.tickMs) this.tick(); }

  /** 供劇本比對：MC/TR 動作、燈、蜂鳴器 */
  snapshot(): Record<string, boolean> {
    const out: Record<string, boolean> = {};
    for (const d of this.q.devices) {
      const s = this.state.get(d.id)!;
      if (d.kind === 'MC' || d.kind === 'TR' || d.kind === 'TRF' || d.kind === 'RY' || d.kind === 'LC' || d.kind === 'MCP' || d.kind === 'TRREC' || d.kind === 'TRI' || d.kind === 'TRN' || d.kind === 'RY3' || d.kind === 'PH') out[d.id] = s.actuated;
      if (d.kind === 'CNT') out[d.id] = s.latched;
      if (d.kind === 'LS') out[d.id] = s.pressed;
      if (d.kind === 'TB4W') out[`${d.id}.brake`] = this.energized.has(`${d.id}.brake`);
      if (d.kind === 'KR' || d.kind === 'MR') out[d.id] = s.latched;
      if (d.kind === 'COS' || d.kind === 'FS' || d.kind === 'BS') out[d.id] = s.pressed;
      if (d.kind === 'LC2') { out[d.id] = s.actuated; out[`${d.id}.U2`] = s.actuated2; }
      if (d.kind === 'ATS') { out[d.id] = s.actuated; out[`${d.id}.A`] = this.ats === 0; out[`${d.id}.B`] = this.ats === 1; }
      if (d.kind === 'PT') out[d.id] = s.actuated;
      if (d.kind === 'PL') out[d.id] = this.energized.has(`${d.id}.lamp`);
      if (d.kind === 'BZ') out[d.id] = this.energized.has(`${d.id}.buzzer`);
    }
    return out;
  }

  /** 端子是否帶電（供視圖） */
  terminalPhase(tid: string): Phase | null {
    if (!this.lastUF) return null;
    const set = this.lastPhases.get(this.lastUF.find(tid));
    if (set) return set.size === 1 ? [...set][0] : null;
    return this.hasMeters && this.meters().live(tid) ? 'X' : null;
  }
}
