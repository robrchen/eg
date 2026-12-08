import { describe, it, expect } from 'vitest';
import { Q2_8 } from './questions/q2-8';
import { teacherWiresOf } from './questions/common';
import { connectivity } from './schematic';
import { elementError, netMismatches, coverage, pinClashes } from './schematicCheck';
import { structuralChecks, runScenario, grade } from '../engine/grader';
import { Simulator } from '../engine/simulator';
import { defOf, overlaps, specOf, isGroundWire, meterWireClass, groundMm2 } from '../library';
import { computeProgress } from './schemProgress';
import type { Wire } from './types';

const q = Q2_8;
const ref = teacherWiresOf(q);
const D = q.schematic!;
/** 把接在某端子上的線頭換到另一個端子（a ↔ b 互換就把兩個都列出來） */
const swapWires = (map: Record<string, string>): Wire[] => ref.map(w => ({ ...w, a: map[w.a] ?? w.a, b: map[w.b] ?? w.b }));
const swap2 = (a: string, b: string) => swapWires({ [a]: b, [b]: a });
const sc = (name: string) => q.scenarios.find(s => s.name.startsWith(name))!;
/** 投入 NFB、切換開關切到指定檔位後的讀值 */
const read = (wires: Wire[], vs = 1, as = 1, setup?: (sim: Simulator) => void) => {
  const sim = new Simulator(q, wires);
  setup?.(sim);
  sim.nfb(true); sim.setSel('VS', vs); sim.setSel('AS', as); sim.run(300);
  return { sim, m: sim.meters(), v: sim.meters().values };
};

describe('第二站第八題 題目資料', () => {
  it('器具不互相重疊，參考接線用到的端子都存在且可接', () => {
    expect(overlaps(q.devices)).toEqual([]);
    const bad = ref.flatMap(w => [w.a, w.b]).filter(tid => {
      const [d, t] = [tid.slice(0, tid.indexOf('.')), tid.slice(tid.indexOf('.') + 1)];
      const inst = q.devices.find(x => x.id === d);
      return !inst || inst.display || !defOf(inst.kind).terminals.some(x => x.id === t && x.wireable !== false);
    });
    expect(bad).toEqual([]);
  });

  it('材料表的器具都在（含數量），且都帶規格', () => {
    const count = (k: string) => q.devices.filter(d => d.kind === k).length;
    // NFB 1、PT 2、CT 2、D-F 3、WH／VARH／PF／V／A 各 1、VS／AS 各 1、過門端子台 2、G、E
    expect(['NFB', 'PT', 'CT', 'DFL', 'WH', 'VARH', 'PFM', 'VM', 'AM', 'VS', 'AS', 'TB10D', 'GBAR', 'EBAR'].map(count))
      .toEqual([1, 2, 2, 3, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1]);
    expect(q.devices.filter(d => !['TBM3', 'TBM4', 'TBM6', 'TB20', 'TB10V'].includes(d.kind) && !specOf(d)).map(d => d.id)).toEqual([]);
  });

  it('每一格引接端子只引接一個本體端子（外殼接地併接的那一格除外）', () => {
    const lead = new Map<string, string[]>();
    for (const p of q.passThrough) {
      if (p.a.startsWith('TB3.') || p.a.startsWith('NFB.') || p.a.startsWith('TB1.')) continue;
      lead.set(p.b, [...(lead.get(p.b) ?? []), p.a]);
    }
    const multi = [...lead].filter(([, v]) => v.length > 1).map(([k]) => k).sort();
    expect(multi).toEqual(['TB6.10', 'TB7.14']);
  });

  it('參考接線：6 條過門線、每端子 ≤ 2 條線、無結構缺點', () => {
    const door = new Set(ref.flatMap(w => [w.a, w.b]).filter(t => t.startsWith('TB3.')));
    expect(door.size).toBe(6);
    const { major, minor } = structuralChecks(q, ref);
    expect(major).toEqual([]);
    expect(minor).toEqual([]);
  });

  it('線色：電壓回路紅、電流回路黑、接地（含二次側接地）綠', () => {
    const ctx = q;
    const cls = (a: string, b: string) => { const w = ref.find(x => (x.a === a && x.b === b) || (x.a === b && x.b === a))!; return isGroundWire(ctx, w) ? 'gnd' : meterWireClass(ctx, w); };
    expect(cls('TB6.1', 'TB7.1')).toBe('pt');
    expect(cls('TB7.12', 'TB5.1')).toBe('pt');
    expect(cls('TB9.5', 'TB8.1')).toBe('pt');
    expect(cls('TB6.5', 'TB5.4')).toBe('ct');
    expect(cls('TB12.4', 'TB10.1')).toBe('ct');
    expect(cls('TB7.17', 'G_BAR.G5')).toBe('gnd');
    expect(cls('TB6.6', 'G_BAR.G3')).toBe('gnd');
    // 線徑依材料表：外殼與 G→E 5.5mm²（O 型端子 12 只），PT／CT 二次側 2mm²
    const mm = (a: string) => groundMm2(q, ref.find(x => x.a === a)!);
    expect([mm('G_BAR.G1'), mm('TB2.G'), mm('TB6.10'), mm('TB7.14'), mm('TB7.17'), mm('TB6.6')]).toEqual([5.5, 5.5, 5.5, 5.5, 2, 2]);
    expect(cls('TB1.A', 'CT1.K')).toBe(null);
  });
});

describe('第二站第八題 儀表讀值（參考接線）', () => {
  it('10kVA、功因 0.8 滯後：220V、26.2A、8kW、6kvar、cosφ 0.8', () => {
    const { v, m } = read(ref);
    expect(v.VM).toBeCloseTo(220, 0);
    expect(v.AM).toBeCloseTo(26.24, 0);
    expect(v.WH).toBeCloseTo(8, 1);
    expect(v.VARH).toBeCloseTo(6, 1);
    expect(v.PF).toBeCloseTo(.8, 2);
    expect(m.angle.PF).toBeCloseTo(36.87, 0);
    expect(m.ptShort).toEqual([]);
    expect(m.ctOpen).toEqual([]);
  });

  it('伏特計、安培計切換開關每一檔的讀值都對；AS 換檔途中比流器二次側不會開路', () => {
    for (const pos of [1, 2, 3]) {
      const { v, m } = read(ref, pos, pos);
      expect(v.VM).toBeCloseTo(220, 0);
      expect(v.AM).toBeCloseTo(26.24, 0);
      expect(m.ctOpen).toEqual([]);
    }
    const off = read(ref, 0, 0);
    expect(off.v.VM).toBeCloseTo(0, 0);
    expect(off.v.AM).toBeCloseTo(0, 0);
    expect(off.m.ctOpen).toEqual([]);
    expect(off.v.WH).toBeCloseTo(8, 1);
  });

  it('負載改變，讀值跟著變：超前功因 → 乏時計逆轉、功因計指 LEAD；純電阻 → 乏時計不轉', () => {
    const lead = read(ref, 1, 1, sim => { sim.load = { kva: 10, pf: .8, lead: true }; });
    expect(lead.v.WH).toBeCloseTo(8, 1);
    expect(lead.v.VARH).toBeCloseTo(-6, 1);
    expect(lead.v.PF).toBeCloseTo(-.8, 2);
    const res = read(ref, 1, 1, sim => { sim.load = { kva: 5, pf: 1, lead: false }; });
    expect(res.v.WH).toBeCloseTo(5, 1);
    expect(res.v.VARH).toBeCloseTo(0, 1);
    expect(res.v.AM).toBeCloseTo(13.12, 0);
    expect(Math.abs(res.v.PF)).toBeCloseTo(1, 2);
    const none = read(ref, 1, 1, sim => { sim.load = { kva: 0, pf: .8, lead: false }; });
    expect(none.v.VM).toBeCloseTo(220, 0);
    expect(none.v.AM).toBeCloseTo(0, 0);
    expect(none.v.WH).toBeCloseTo(0, 1);
  });

  it('通電時二次側回路標成帶電（單線圖、盤面用），NFB 切離就沒有', () => {
    const { sim } = read(ref);
    expect(sim.terminalPhase('TB1.A')).toBe('A');
    expect(sim.terminalPhase('TB7.1')).toBe('A');     // D-F1 電源側＝R 相
    expect(sim.terminalPhase('TB7.12')).toBe('X');    // P1（比壓器二次側）
    expect(sim.terminalPhase('TB5.4')).toBe('X');     // CT1 的 k → WH 1S
    expect(sim.snapshot()).toMatchObject({ PT1: true, PT2: true });
    sim.nfb(false); sim.run(200);
    expect(sim.terminalPhase('TB7.12')).toBe(null);
    expect(sim.snapshot()).toMatchObject({ PT1: false, PT2: false });
  });
});

describe('第二站第八題 功能劇本（參考接線）', () => {
  for (const s of q.scenarios) {
    it(s.name, () => {
      const r = runScenario(q, ref, s, q.timerDefaultSec);
      expect(r.failures).toEqual([]);
    });
  }
  it('評審：參考接線通過', () => {
    const r = grade(q, ref, q.timerDefaultSec);
    expect(r.major).toEqual([]);
    expect(r.pass).toBe(true);
  });
  it('評審：無極性的地方對調也通過（伏特計、安培計兩端；D-F 上下）', () => {
    const w = swapWires({ 'TB8.1': 'TB8.3', 'TB8.3': 'TB8.1', 'TB12.1': 'TB12.2', 'TB12.2': 'TB12.1', 'TB7.1': 'TB7.2', 'TB7.2': 'TB7.1' });
    const r = grade(q, w, q.timerDefaultSec);
    expect(r.major).toEqual([]);
    const p = computeProgress(q, D, w);
    expect(p.done).toBe(p.total);
    expect(p.bad).toBe(0);
  });
});

describe('第二站第八題 接錯抓得到', () => {
  it('CT1 的 k、ℓ 接反：瓦時計變慢、AS 切到 S 讀到 √3 倍', () => {
    const w = swap2('TB6.5', 'TB6.6');
    const { v } = read(w, 1, 2);
    expect(v.AM).toBeCloseTo(26.24 * Math.sqrt(3), 0);
    expect(v.WH).toBeLessThan(4);
    expect(runScenario(q, w, sc('安培計'), 5).pass).toBe(false);
    expect(runScenario(q, w, sc('瓦時計'), 5).pass).toBe(false);
  });
  it('主線路穿反（CT2 的 K、L 對調）：和二次側接反一樣', () => {
    const w = swap2('CT2.K', 'CT2.L');
    expect(read(w, 1, 2).v.AM).toBeGreaterThan(40);
    expect(runScenario(q, w, sc('瓦時計'), 5).pass).toBe(false);
  });
  it('PT2 二次側極性接反：VS 切到 TR 讀到 √3 倍（381V）', () => {
    const w = swap2('TB7.17', 'TB7.18');
    expect(read(w, 3).v.VM).toBeCloseTo(381, -1);
    expect(runScenario(q, w, sc('伏特計'), 5).pass).toBe(false);
  });
  it('PT1 一次側極性接反：一樣是 V-V 開口電壓變 √3 倍', () => {
    const w = swap2('TB7.10', 'TB7.11');
    expect(read(w, 3).v.VM).toBeGreaterThan(300);
    expect(runScenario(q, w, sc('伏特計'), 5).pass).toBe(false);
  });
  it('瓦時計 P1、P3 接反（相序錯）：讀值不對', () => {
    const w = swap2('TB5.1', 'TB5.3');
    expect(runScenario(q, w, sc('瓦時計'), 5).pass).toBe(false);
  });
  it('瓦時計 1S、1L 接反（電流線圈極性）：讀值不對，但伏特計、安培計照常', () => {
    const w = swap2('TB5.4', 'TB5.5');
    const { v } = read(w);
    expect(v.WH).toBeLessThan(7);
    expect(v.AM).toBeCloseTo(26.24, 0);
    expect(runScenario(q, w, sc('瓦時計'), 5).pass).toBe(false);
    expect(runScenario(q, w, sc('安培計'), 5).pass).toBe(true);
  });
  it('功因計 P2、P3 接反：指到另一邊', () => {
    const w = swap2('TB12.5', 'TB12.6');
    expect(read(w).v.PF).toBeCloseTo(-.5, 2);   // 指針打到 LEAD 那一頭
    expect(runScenario(q, w, sc('瓦時計'), 5).pass).toBe(false);
  });
  it('電流回路漏接一段（PF 1L → AS/R）：CT1 二次側開路', () => {
    const w = ref.filter(x => !(x.a === 'TB12.4' && x.b === 'TB10.1'));
    expect(w.length).toBe(ref.length - 1);
    const { m } = read(w);
    expect(m.ctOpen).toEqual(['CT1']);
    expect(runScenario(q, w, sc('安培計'), 5).pass).toBe(false);
  });
  it('比壓器二次側被短路（P1 直接碰 P2）：D-F 燒斷', () => {
    const w = [...ref, { id: 'x1', a: 'TB5.1', b: 'TB5.2', panel: 'device' as const }];
    const { sim, m } = read(w);
    expect(m.ptShort.length + (sim.shortCircuit ? 1 : 0)).toBeGreaterThan(0);
    expect(sim.shortCircuit).toBe(true);
    expect(grade(q, w, 5).pass).toBe(false);
  });
  it('二次側沒接地 → 重大缺點', () => {
    const noPt = ref.filter(x => !(x.a === 'TB7.17' && x.b === 'G_BAR.G5'));
    const m1 = structuralChecks(q, noPt).major.map(f => f.text);
    expect(m1.some(t => t.includes('比壓器二次側'))).toBe(true);
    const noCt = ref.filter(x => !(x.a === 'TB6.6' && x.b === 'G_BAR.G3'));
    const m2 = structuralChecks(q, noCt).major.map(f => f.text);
    expect(m2.filter(t => t.includes('二次側')).length).toBe(2);
    // 少了二次側接地，讀值仍然正確（接地是安全要求，不影響量測）
    expect(read(noCt).v.AM).toBeCloseTo(26.24, 0);
  });
});

describe('第二站第八題 單線圖', () => {
  it('每個符號都對到器具庫裡真的元件', () => {
    expect(D.syms.map(s => elementError(q, s)).filter(Boolean)).toEqual([]);
  });
  it('沒有懸空線端、腳位不重疊、符號 id 不重複', () => {
    expect(connectivity(D).dangling).toEqual([]);
    expect(pinClashes(D)).toEqual([]);
    expect(new Set(D.syms.map(s => s.id)).size).toBe(D.syms.length);
  });
  it('圖上相連 ⇔ 參考接線同節點', () => {
    expect(netMismatches(q, D, ref)).toEqual([]);
  });
  it('參考接線用到的元件都畫且只畫一次', () => {
    expect(coverage(q, D, ref)).toEqual({ missing: [], dup: [] });
  });
  it('接線進度：空白全未接、參考接線全完成（各處接地經同一塊 G 端子板相通，不算碰線）', () => {
    expect(computeProgress(q, D, []).done).toBe(0);
    const p = computeProgress(q, D, ref);
    expect(p.nets.filter(n => n.state !== 'done').map(n => `${n.state}:${n.terms.join(',')}`)).toEqual([]);
    expect(p.strays).toEqual([]);
    expect(p.bad).toBe(0);
  });
  it('接線進度：P1 碰到 P2 → 兩個節點都標接錯；極性接反 → 標接錯', () => {
    const p = computeProgress(q, D, [...ref, { id: 'x1', a: 'TB5.1', b: 'TB5.2', panel: 'device' as const }]);
    expect(p.bad).toBeGreaterThanOrEqual(2);
    const p2 = computeProgress(q, D, swap2('TB6.5', 'TB6.6'));
    expect(p2.bad).toBeGreaterThan(0);
  });
});
