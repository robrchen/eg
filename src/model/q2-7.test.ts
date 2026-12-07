import { describe, it, expect } from 'vitest';
import { Q2_7 } from './questions/q2-7';
import { teacherWiresOf } from './questions/common';
import { connectivity } from './schematic';
import { elementError, netMismatches, coverage, pinClashes } from './schematicCheck';
import { structuralChecks, runScenario, grade } from '../engine/grader';
import { Simulator } from '../engine/simulator';
import { defOf, overlaps, specOf } from '../library';
import { computeProgress } from './schemProgress';
import { traceRun } from '../engine/trace';

const q = Q2_7;
const ref = teacherWiresOf(q);
const D = q.schematic!;
const swapWires = (map: Record<string, string>) => ref.map(w => ({ ...w, a: map[w.a] ?? w.a, b: map[w.b] ?? w.b }));
const sc = (name: string) => q.scenarios.find(s => s.name.startsWith(name))!;

describe('第二站第七題 題目資料', () => {
  it('器具不互相重疊，參考接線用到的端子都存在且可接（ATS 盤的器具只顯示、不接線）', () => {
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
    // NFB 3P 2、D-F 5、X1～X4 4、TR1（斷電延遲）1、TR2～TR4（通電延遲）3、燈 4、TB5/TB6 2、TB1/TB2 2、TB3/TB4 2、ATS 1、G 2、E 2
    expect([count('NFB'), count('DF'), count('RY'), count('TRF'), count('TRN'), count('PL'), count('TB1'), count('TBL'), count('TB16'), count('ATS'), count('GBAR'), count('EBAR')])
      .toEqual([2, 5, 4, 1, 3, 4, 2, 2, 2, 1, 2, 2]);
    expect(q.devices.filter(d => !['TBM3', 'TBM4'].includes(d.kind) && !specOf(d)).map(d => d.id)).toEqual([]);
  });

  it('參考接線：6 條過門線、每端子 ≤ 2 條線、無結構缺點（兩箱各自接地）', () => {
    const door = new Set(ref.flatMap(w => [w.a, w.b]).filter(t => t.startsWith('TB3.')));
    expect(door.size).toBe(6);
    const { major, minor } = structuralChecks(q, ref);
    expect(major).toEqual([]);
    expect(minor).toEqual([]);
  });

  it('ATS 盤沒接接地線 → 重大缺點（控制箱那一條不能代替）', () => {
    const w = ref.filter(x => !(x.a === 'G2_BAR.G2' && x.b === 'E2.E1'));
    const m = structuralChecks(q, w).major.filter(f => f.text.includes('接地'));
    expect(m.length).toBe(1);
    expect(m[0].text).toContain('ATS 盤');
    const w2 = ref.filter(x => !(x.a === 'G_BAR.G2' && x.b === 'E.E1'));
    expect(structuralChecks(q, w2).major.some(f => f.text.includes('控制箱'))).toBe(true);
  });

  it('TB1（控制箱）與 TB2（ATS 盤）同編號相通；ATS 的 LSA／LSB／TM 引到 TB1', () => {
    const sim = new Simulator(q, ref);
    sim.run(100);
    // 發電機起動回路的 A 相接在 NFB2 電源側：沒投入任何 NFB 也有電
    expect(sim.terminalPhase('TB1.A')).toBe('A');
    expect(sim.terminalPhase('TB1.A1')).toBe(null);
    expect(sim.terminalPhase('TB1.A2')).toBe(null);
  });
});

describe('第二站第七題 功能劇本（參考接線）', () => {
  for (const s of q.scenarios) {
    it(s.name, () => {
      const r = runScenario(q, ref, s, q.timerDefaultSec);
      expect(r.failures).toEqual([]);
    });
  }

  it('兩只 NFB 各自獨立：NFB1 只送常用電源、NFB2 只送備用電源', () => {
    const sim = new Simulator(q, ref);
    sim.nfb(true, undefined, 'NFB1'); sim.run(200);
    expect([sim.nfbIs('NFB1'), sim.nfbIs('NFB2'), sim.nfbOn]).toEqual([true, false, true]);
    expect(sim.terminalPhase('TB1.A1')).toBe('A');
    expect(sim.terminalPhase('TB1.C1')).toBe('C');
    expect(sim.terminalPhase('TB1.A2')).toBe(null);
    expect(sim.snapshot()).toMatchObject({ X1: true, X4: false });
    sim.nfb(false, undefined, 'NFB1'); sim.nfb(true, undefined, 'NFB2'); sim.run(200);
    expect([sim.nfbIs('NFB1'), sim.nfbIs('NFB2'), sim.nfbOn]).toEqual([false, true, true]);
    expect(sim.snapshot()).toMatchObject({ X1: false, X4: true });
    // 不指定哪一只＝全部
    sim.nfb(true); sim.run(100);
    expect([sim.nfbIs('NFB1'), sim.nfbIs('NFB2')]).toEqual([true, true]);
    sim.nfb(false); sim.run(100);
    expect(sim.nfbOn).toBe(false);
  });

  it('ATS 切換機構：馬達得電才轉、約 1.5 秒到另一側、到位自己停；中途 LSA／LSB 都不動作', () => {
    const sim = new Simulator(q, ref);
    sim.run(200);
    expect(sim.ats).toBe(0);
    sim.nfb(true, undefined, 'NFB2'); sim.run(3400);   // TR4 3 秒 → X3 → TM
    sim.run(600);
    expect(sim.ats).toBeGreaterThan(.2);
    expect(sim.ats).toBeLessThan(.95);
    expect(sim.atsFrac).toBe(sim.ats);
    expect(sim.snapshot()).toMatchObject({ ATS: true, Y1: true, 'ATS.A': false, 'ATS.B': false, W: false, R: false });
    sim.run(1500);
    expect(sim.ats).toBe(1);
    expect(sim.snapshot()).toMatchObject({ ATS: false, Y1: false, 'ATS.B': true, R: true });
    // 停在備用側不會自己再動
    sim.run(3000);
    expect(sim.ats).toBe(1);
    // 市電復電 → 轉回常用側（位置由 1 繼續往前轉回 0）
    sim.nfb(true, undefined, 'NFB1'); sim.run(3400); sim.run(600);
    expect(sim.ats).toBeGreaterThan(1);
    expect(sim.atsFrac).toBeLessThan(1);
    sim.run(1500);
    expect(sim.ats).toBe(0);
    expect(sim.snapshot()).toMatchObject({ ATS: false, 'ATS.A': true, W: true });
  });

  it('切換馬達用「正在指揮切換的那一路」的電：切到備用側時常用電源可以完全沒電', () => {
    const sim = new Simulator(q, ref);
    sim.nfb(true, undefined, 'NFB2'); sim.run(6000);
    expect(sim.snapshot()).toMatchObject({ 'ATS.B': true, R: true, X1: false, X2: false });
    expect(sim.terminalPhase('TB1.A1')).toBe(null);
  });

  it('評審：參考接線通過', () => {
    expect(grade(q, ref, q.timerDefaultSec).pass).toBe(true);
  });

  it('評審：等效接法也通過（X2 兩組 a 接點對調、X1 改用另一組 b 接點）', () => {
    const w = swapWires({ 'X2.1': 'X2.8', 'X2.8': 'X2.1', 'X2.4': 'X2.5', 'X2.5': 'X2.4', 'X1.1': 'X1.8', 'X1.3': 'X1.6' });
    const r = grade(q, w, q.timerDefaultSec);
    expect(r.major).toEqual([]);
    expect(r.pass).toBe(true);
    const p = computeProgress(q, D, w);
    expect(p.done).toBe(p.total);
    expect(p.bad).toBe(0);
  });

  it('動作解說：兩只 NFB、限時電驛、ATS 的句子', () => {
    const stages = traceRun(q, ref, sim => {
      sim.run(300);
      sim.nfb(true, undefined, 'NFB2'); sim.run(5500);
      sim.nfb(true, undefined, 'NFB1'); sim.run(600);
    });
    const text = stages.flatMap(s => s.lines.map(l => l.text)).join('\n');
    expect(text).toContain('投入 NFB2：備用電源（發電機）送電');
    expect(text).toContain('投入 NFB1：常用電源（市電）送電');
    expect(text).toContain('TR4 得電，開始計時 3 秒');
    expect(text).toContain('ATS 切換馬達 TM 得電，開始切換');
    expect(text).toContain('ATS 切換機構轉到備用側');
    expect(text).toContain('TR1 得電 → 立即動作');
  });
});

describe('第二站第七題 劇本抓得到錯', () => {
  it('LSA 的 a、b 接反：在常用側反而叫馬達轉，一離開定位就停在半路（劇本失敗）', () => {
    const w = swapWires({ 'TB1.LSAa': 'TB1.LSAb', 'TB1.LSAb': 'TB1.LSAa' });
    expect(runScenario(q, w, sc('常用電源送電'), 5).pass).toBe(false);
  });
  it('TR2 用限時 b（8-5）：常用電源一來 X2 就動作，沒有延遲（劇本失敗）', () => {
    const w = swapWires({ 'TR2.6': 'TR2.5' });
    expect(runScenario(q, w, sc('常用電源送電'), 5).pass).toBe(false);
  });
  it('TR4 沒經過 X1 的 b 接點：市電復電後還想切到備用側（劇本失敗）', () => {
    const w = swapWires({ 'X1.3': 'X1.1' });
    expect(runScenario(q, w, sc('市電復電'), 5).pass).toBe(false);
  });
  it('發電機起動回路用 TR1 的延時 a（8-6）：停電時 Y2 不亮（劇本失敗）', () => {
    const w = swapWires({ 'TR1.5': 'TR1.6' });
    expect(runScenario(q, w, sc('兩路都還沒送電'), 5).pass).toBe(false);
  });
  it('發電機起動回路沒串 TR3 的限時 b：切回常用側後發電機不會停機（劇本失敗）', () => {
    const w = swapWires({ 'TR3.5': 'TR3.8' });
    expect(runScenario(q, w, sc('市電復電'), 5).pass).toBe(false);
  });
  it('馬達回路用到 X3 的 b 接點（8-6）：X3 動作時反而斷開，轉不到備用側（劇本失敗）', () => {
    const w = swapWires({ 'X3.5': 'X3.6' });
    expect(runScenario(q, w, sc('發電機送電'), 5).pass).toBe(false);
  });
  it('常用、備用的 C 相接反（C1 ↔ C2）：線圈兩端同一路電源才會動作（劇本失敗）', () => {
    const w = swapWires({ 'TB1.C1': 'TB1.C2', 'TB1.C2': 'TB1.C1' });
    expect(runScenario(q, w, sc('常用電源送電'), 5).pass).toBe(false);
  });
});

describe('第二站第七題 單線圖', () => {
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
  it('參考接線用到的元件都畫且只畫一次（含 ATS 的 LSA、LSB、TM）', () => {
    expect(coverage(q, D, ref)).toEqual({ missing: [], dup: [] });
    const ats = D.syms.filter(s => s.dev === 'ATS').map(s => s.kind).sort();
    expect(ats).toEqual(['coil', 'ls-nc', 'ls-nc', 'ls-no', 'ls-no']);
  });
  it('接線進度：空白全未接、參考接線全完成', () => {
    expect(computeProgress(q, D, []).done).toBe(0);
    const p = computeProgress(q, D, ref);
    expect(p.nets.filter(n => n.state !== 'done').map(n => `${n.state}:${n.terms.join(',')}`)).toEqual([]);
    expect(p.strays).toEqual([]);
  });
  it('主線路示意圖沒有懸空線端', () => {
    expect(connectivity(D.main!).dangling).toEqual([]);
    expect(pinClashes(D.main!)).toEqual([]);
  });
});
