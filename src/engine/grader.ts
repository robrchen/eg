import type { QuestionDef, Scenario, Wire } from '../model/types';
import { defOf, groundOk, LEAD_TB, DOOR_TB } from '../library';
import { teacherWiresOf } from '../model/questions/common';
import { Simulator } from './simulator';
import { UnionFind } from './netlist';

export interface Finding { code: string; text: string; terminals?: string[] }
export interface ScenarioResult { name: string; pass: boolean; failures: string[]; short: boolean }
export interface GradeReport {
  pass: boolean;
  major: Finding[];
  minor: Finding[];
  scenarios: ScenarioResult[];
  hints: Finding[];
}

const dev = (tid: string) => tid.split('.')[0];

export function runScenario(q: QuestionDef, wires: Wire[], sc: Scenario, timerSec: number): ScenarioResult {
  const sim = new Simulator(q, wires, { timerSec });
  const failures: string[] = [];
  for (const st of sc.steps) {
    switch (st.do) {
      case 'nfb': sim.nfb(st.on, undefined, st.device); break;
      case 'wait': sim.run(st.ms); break;
      case 'press': sim.press(st.device, true); sim.run(st.ms); sim.press(st.device, false); break;
      case 'trip': sim.trip(st.device, st.on); break;
      case 'set': sim.setSwitch(st.device, st.on); break;
      case 'level': sim.setLevel(st.value); break;
      case 'sel': sim.setSel(st.device, st.pos); break;
      case 'expect': {
        const snap = sim.snapshot();
        const bad = Object.entries(st.state).filter(([k, v]) => (snap[k] ?? false) !== v).map(([k]) => `${k}=${snap[k] ? 'ON' : 'OFF'}`);
        if (st.meters) {
          const m = sim.meters();
          for (const [k, [lo, hi]] of Object.entries(st.meters)) {
            const v = m.values[k] ?? 0;
            if (v < lo || v > hi) bad.push(`${k}=${meterText(q, k, v)}`);
          }
          if (m.ctOpen.length) bad.push(`${m.ctOpen.join('、')} 二次側開路`);
        }
        if (bad.length) failures.push(`${st.note}；實際：${bad.join(', ')}`);
        break;
      }
    }
    if (sim.shortCircuit) { failures.push('發生短路，D-F 燒斷'); break; }
  }
  return { name: sc.name, pass: failures.length === 0, failures, short: sim.shortCircuit };
}

/** 儀表讀值的文字（評審訊息、劇本說明共用） */
export function meterText(q: QuestionDef, id: string, v: number): string {
  const k = q.devices.find(d => d.id === id)?.kind;
  if (k === 'VM') return `${v.toFixed(0)} V`;
  if (k === 'AM') return `${v.toFixed(1)} A`;
  if (k === 'WH') return Math.abs(v) < .05 ? '不轉' : `${v < 0 ? '逆轉 ' : ''}${Math.abs(v).toFixed(1)} kW`;
  if (k === 'VARH') return Math.abs(v) < .05 ? '不轉' : `${v < 0 ? '逆轉 ' : ''}${Math.abs(v).toFixed(1)} kvar`;
  if (k === 'PFM') return v === 0 ? '無指示' : `${v < 0 ? '超前' : '滯後'} ${Math.abs(v).toFixed(2)}`;
  return v.toFixed(2);
}

/** 結構檢查（對應評審表可自動判定的項目） */
export function structuralChecks(q: QuestionDef, wires: Wire[]): { major: Finding[]; minor: Finding[] } {
  const major: Finding[] = [], minor: Finding[] = [];
  const used = new Map<string, number>();
  for (const w of wires) {
    used.set(w.a, (used.get(w.a) ?? 0) + 1);
    used.set(w.b, (used.get(w.b) ?? 0) + 1);
  }
  const usedDevices = new Set([...used.keys()].map(dev));

  // 每一器具均需配線使用
  for (const d of q.devices) {
    if (d.display || d.id === 'TB1' || d.kind === 'GBAR' || d.kind === 'EBAR') continue;   // 接地另外判
    if (!defOf(d.kind).terminals.some(t => t.wireable !== false && t.role !== 'ground')) continue;   // 只有接地端子可接的（電動機端子台）由接地那一段判
    if (!usedDevices.has(d.id)) major.push({ code: 'M1', text: `器具 ${d.label ?? d.id} 未配線使用（未完工）` });
  }
  // 控制電路必須接至 NFB 負載側
  // （第七題的控制電源由考場從 NFB1／NFB2 負載側引到 TB1，考生就是接 TB1，不適用這兩條）
  if (!q.sources) {
    if (usedDevices.has('TB1')) major.push({ code: 'M10', text: '控制電路接至 TB1 電源側，未受 NFB 控制（未按電路圖接線）', terminals: [...used.keys()].filter(t => dev(t) === 'TB1') });
    if (!usedDevices.has('NFB')) major.push({ code: 'M10', text: '控制電路未接至無熔線開關負載側' });
  }
  // 設備接地：每一塊 G 端子板（控制箱；第七題還有 ATS 盤）都必須接至檢定崗位的 E（題目說明二）
  const gbars = q.devices.filter(d => d.kind === 'GBAR'), ebars = q.devices.filter(d => d.kind === 'EBAR');
  const gbar = gbars[0];
  if (ebars.length) gbars.forEach((gb, i) => {
    const isE = (id: string) => ebars.some(e => e.id === id);
    const grounded = wires.some(w => (dev(w.a) === gb.id && isE(dev(w.b))) || (dev(w.b) === gb.id && isE(dev(w.a))));
    if (!grounded) major.push({ code: 'M11', text: i === 0 ? '未施作設備接地：控制箱的 G 端子板未接至檢定崗位 E' : `未施作設備接地：${gb.desc ?? gb.label ?? gb.id} 的 G 端子板未接至檢定崗位 E`, terminals: [`${gb.id}.G2`, `${ebars[Math.min(i, ebars.length - 1)].id}.E1`] });
  });
  // 接地線只能接在接地端子之間
  for (const w of wires) {
    if (!groundOk(q, w.a, w.b)) major.push({ code: 'M11', text: `接地端子與控制電路相接 ${w.a} ↔ ${w.b}`, terminals: [w.a, w.b] });
  }
  // 器具上需接地的端子（電動機端子台的 G、61F-G 的 E3、光電開關配線板）：經導線／引接線要連到 G 端子板
  if (gbar) {
    const uf = new UnionFind();
    for (const w of wires) uf.union(w.a, w.b);
    for (const p of q.passThrough) uf.union(p.a, p.b);
    for (const d of q.devices) {
      if (d.kind === 'GBAR' || d.kind === 'EBAR' || d.kind === 'ELEC') continue;
      const motor = d.kind === 'TB2' || d.kind === 'TB4M' || d.kind === 'TB4W';
      for (const t of defOf(d.kind).terminals) {
        if (t.role !== 'ground') continue;
        const tid = `${d.id}.${t.id}`;
        if (!defOf(gbar.kind).terminals.some(g => uf.same(tid, `${gbar.id}.${g.id}`))) major.push({ code: 'M11', text: motor ? `電動機未施作設備接地：${d.label ?? d.id} 的 G 須接至 G 端子板` : `${d.label ?? d.id} 的 ${t.id} 未施行接地（須接至 G 端子板）`, terminals: [tid] });
      }
    }
    // 題目指定要接地的點（第八題：比壓器、比流器的二次側）
    for (const m of q.mustGround ?? []) {
      if (!defOf(gbar.kind).terminals.some(g => uf.same(m.t, `${gbar.id}.${g.id}`))) major.push({ code: 'M11', text: `${m.text}未接地（須接至 G 端子板）`, terminals: [m.t] });
    }
  }
  // 端子容量
  for (const [t, n] of used) if (n > 2) minor.push({ code: 'C2', text: `端子 ${t} 接了 ${n} 條線（最多 2 條）`, terminals: [t] });
  // 重複 / 自接
  const seen = new Set<string>();
  for (const w of wires) {
    if (w.a === w.b) minor.push({ code: 'C2', text: `導線兩端同一端子 ${w.a}`, terminals: [w.a] });
    const k = [w.a, w.b].sort().join('|');
    if (seen.has(k)) minor.push({ code: 'C2', text: `重複導線 ${w.a} ↔ ${w.b}`, terminals: [w.a, w.b] });
    seen.add(k);
  }
  // 過門線只用了單邊（只看 TB3↔TB4）
  for (const p of q.passThrough.filter(x => x.a.startsWith('TB3.'))) {
    const ua = used.has(p.a), ub = used.has(p.b);
    if (ua !== ub) minor.push({ code: 'C8', text: `過門線 ${p.a} ↔ ${p.b} 只有一邊接線`, terminals: [ua ? p.a : p.b] });
  }
  return { major, minor };
}

/* ---------- 與參考接線的差異提示（WL 節點雜湊） ---------- */

function termClass(q: QuestionDef, tid: string): string | null {
  const [d, t] = tid.split('.');
  const inst = q.devices.find(x => x.id === d);
  if (!inst) return null;
  const def = defOf(inst.kind);
  const td = def.terminals.find(x => x.id === t);
  if (!td) return null;
  if (DOOR_TB.has(inst.kind) || LEAD_TB.has(inst.kind) || inst.kind === 'TBL') return null; // 端子台是透明的
  if (inst.kind === 'VM' || inst.kind === 'AM' || inst.kind === 'DFL') return `${d}:x`;   // 兩端無極性
  if (inst.kind === 'GBAR' || inst.kind === 'EBAR') return `${d}:gnd`;   // 同一塊銅排，接哪顆螺絲都一樣
  if (inst.kind === 'MC' || inst.kind === 'MCP') return `${d}:${td.role}`;         // a/b/coil（與可接線的主接點），左右上下可互換
  if (inst.kind === 'CNT' && (t === 'AC1' || t === 'AC2')) return `${d}:pwr`;
  if (inst.kind === 'TB4W' && (t === 'U' || t === 'W')) return `${d}:brake`;       // 直流煞車兩條線接 U、W 哪一邊都可以
  if (inst.kind === 'PB') return `${d}:${td.role}`;
  if (inst.kind === 'PL' || inst.kind === 'BZ') return `${d}:load`;
  if ((inst.kind === 'TR' || inst.kind === 'TRF' || inst.kind === 'RY' || inst.kind === 'MR' || inst.kind === 'TRI' || inst.kind === 'TRN') && (t === '2' || t === '7')) return `${d}:pwr`;
  if (inst.kind === 'TRI' && (t === '1' || t === '3')) return `${d}:inst`;        // 瞬時 a 兩端可對調
  if (inst.kind === 'RY3' && (t === '2' || t === '10')) return `${d}:pwr`;
  if (inst.kind === 'PH' && (t === 'V1' || t === 'V2')) return `${d}:pwr`;
  if ((inst.kind === 'LC' || inst.kind === 'LC2') && (t === 'S0' || t === 'S2')) return `${d}:pwr`;
  if (inst.kind === 'FS' || inst.kind === 'COS' || inst.kind === 'BS') return `${d}:${td.role}`;
  if (inst.kind === 'KR' && (t === '2' || t === '10')) return `${d}:SC`;
  if (inst.kind === 'KR' && (t === '5' || t === '7')) return `${d}:RC`;
  return `${d}:${t}`;
}

/** 每個端子的「元件夥伴」（同一接點/線圈/燈的另一端） */
function partners(q: QuestionDef): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const d of q.devices) for (const el of defOf(d.kind).elements) {
    if (el.kind === 'link') continue;
    const a = `${d.id}.${el.t[0]}`, b = `${d.id}.${el.t[1]}`;
    m.set(a, [...(m.get(a) ?? []), b]);
    m.set(b, [...(m.get(b) ?? []), a]);
  }
  return m;
}

function staticNets(q: QuestionDef, wires: Wire[]): UnionFind {
  const uf = new UnionFind();
  for (const w of wires) uf.union(w.a, w.b);
  for (const p of q.passThrough) uf.union(p.a, p.b);
  for (const d of q.devices) for (const el of defOf(d.kind).elements)
    if (el.kind === 'link') uf.union(`${d.id}.${el.t[0]}`, `${d.id}.${el.t[1]}`);
  // 確保所有端子都有節點
  for (const d of q.devices) for (const t of defOf(d.kind).terminals) uf.find(`${d.id}.${t.id}`);
  return uf;
}

function netHashes(q: QuestionDef, wires: Wire[], rounds = 3): Map<string, string> {
  const uf = staticNets(q, wires);
  const part = partners(q);
  const groups = uf.groups();
  let hash = new Map<string, string>();
  for (const [r, ts] of groups) {
    const labels = ts.map(t => termClass(q, t)).filter((x): x is string => !!x).sort();
    hash.set(r, labels.join(','));
  }
  for (let i = 0; i < rounds; i++) {
    const next = new Map<string, string>();
    for (const [r, ts] of groups) {
      const parts: string[] = [];
      for (const t of ts) {
        const c = termClass(q, t);
        if (!c) continue;
        const far = (part.get(t) ?? []).map(p => hash.get(uf.find(p)) ?? '').sort().join('/');
        parts.push(`${c}(${far})`);
      }
      next.set(r, `${hash.get(r)}|${parts.sort().join(',')}`);
    }
    hash = next;
  }
  return hash;
}

export function diffHints(q: QuestionDef, wires: Wire[]): Finding[] {
  const ref = netHashes(q, teacherWiresOf(q));
  const usr = netHashes(q, wires);
  const refCount = new Map<string, number>();
  for (const h of ref.values()) refCount.set(h, (refCount.get(h) ?? 0) + 1);
  const uf = staticNets(q, wires);
  const groups = uf.groups();
  const hints: Finding[] = [];
  for (const [r, h] of usr) {
    const n = refCount.get(h) ?? 0;
    if (n > 0) { refCount.set(h, n - 1); continue; }
    const ts = (groups.get(r) ?? []).filter(t => termClass(q, t) !== null && !t.startsWith('TB'));
    // 單一未接端子不提示（由「未使用」處理）
    const wired = ts.filter(t => wires.some(w => w.a === t || w.b === t));
    if (wired.length === 0) continue;
    hints.push({ code: 'H', text: `此節點與參考接線不同：${wired.join('、')}`, terminals: wired });
  }
  return hints;
}

export function grade(q: QuestionDef, wires: Wire[], timerSec = 5): GradeReport {
  const { major, minor } = structuralChecks(q, wires);
  const scenarios = q.scenarios.map(sc => runScenario(q, wires, sc, timerSec));
  for (const r of scenarios) {
    if (r.short) major.push({ code: 'M2', text: `短路：${r.name} 過程中 D-F 燒斷` });
    else if (!r.pass) major.push({ code: 'M2', text: `功能錯誤（${r.name}）：${r.failures.join('；')}` });
  }
  const hints = diffHints(q, wires);
  return { pass: major.length === 0 && minor.length < 5, major, minor, scenarios, hints };
}
