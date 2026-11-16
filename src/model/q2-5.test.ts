import { describe, it, expect } from 'vitest';
import { Q2_5 } from './questions/q2-5';
import { teacherWiresOf, mainWiresOf, withMainWires, withoutMainWires } from './questions/common';
import { connectivity, mainPhases } from './schematic';
import { elementError, netMismatches, coverage, pinClashes } from './schematicCheck';
import { structuralChecks, runScenario, grade } from '../engine/grader';
import { Simulator } from '../engine/simulator';
import { defOf, overlaps, specOf, powerWireClass } from '../library';
import { automorphisms, computeProgress } from './schemProgress';
import { traceRun } from '../engine/trace';

const q = Q2_5;
const ref = teacherWiresOf(q);
const D = q.schematic!;
const swapWires = (map: Record<string, string>) => ref.map(w => ({ ...w, a: map[w.a] ?? w.a, b: map[w.b] ?? w.b }));
const sc = (name: string) => q.scenarios.find(s => s.name.startsWith(name))!;

describe('第二站第五題 題目資料', () => {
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
    // NFB 1、D-F 4、MC 1＋MCB 1、TR 2、X 2、TH-RY 1、按鈕 2、LS 1、Tr＆REC 1、計數器 1、燈 2、BZ 1、TB1 1、TB2 1、TB5/TB6、TB3/TB4 2、G、E
    expect([count('NFB'), count('DF'), count('MC'), count('MCP'), count('TR'), count('RY'), count('THRY'), count('PB'), count('LS'), count('TRREC'), count('CNT'), count('PL'), count('BZ'), count('TB1'), count('TB4W'), count('TB16'), count('GBAR'), count('EBAR')])
      .toEqual([1, 4, 1, 1, 2, 2, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1]);
    expect(q.devices.filter(d => !['TBM3', 'TBM4'].includes(d.kind) && !specOf(d)).map(d => d.id)).toEqual([]);
  });

  it('參考接線：11 條過門線、每端子 ≤ 2 條線、無結構缺點', () => {
    const door = new Set(ref.flatMap(w => [w.a, w.b]).filter(t => t.startsWith('TB3.')));
    expect(door.size).toBe(11);
    const { major, minor } = structuralChecks(q, ref);
    expect(major).toEqual([]);
    expect(minor).toEqual([]);
  });

  it('主電路線分色：變壓器電源側 4 條（黑）、直流煞車 5 條（藍），其餘是控制線', () => {
    const cls = ref.map(w => powerWireClass(q.devices, w));
    expect(cls.filter(c => c === 'ac').length).toBe(4);
    expect(cls.filter(c => c === 'dc').length).toBe(5);
    expect(powerWireClass(q.devices, { a: 'NFB.C', b: 'MCB.R' })).toBe('ac');
    expect(powerWireClass(q.devices, { a: 'TB5.3', b: 'MCB.S' })).toBe('dc');
    expect(powerWireClass(q.devices, { a: 'NFB.A', b: 'DF3.上' })).toBe(null);
  });

  it('MCB 的三個主接點彼此等效（可互換、兩端可對調）', () => {
    // 輔助接點 2a2b 與線圈 128 種 × 三個主接點互換 3! × 各自兩端對調 2³
    expect(automorphisms(defOf('MCP')).length).toBe(128 * 6 * 8);
    // 主接點不會和輔助 a 接點互換
    expect(automorphisms(defOf('MCP')).every(m => ['R', 'S', 'T', 'U', 'V', 'W'].includes(m.get('R') ?? 'R'))).toBe(true);
  });
});

describe('第二站第五題 功能劇本（參考接線）', () => {
  for (const s of q.scenarios) {
    it(s.name, () => {
      const r = runScenario(q, ref, s, q.timerDefaultSec);
      expect(r.failures).toEqual([]);
    });
  }

  it('直流：沒有煞車時整流器沒電；煞車時 TB5 帶直流 +／−、電動機 U／W 也是', () => {
    const sim = new Simulator(q, ref);
    sim.nfb(true); sim.run(200);
    expect(sim.terminalPhase('TB5.3')).toBe(null);
    sim.press('ON', true); sim.run(200); sim.press('ON', false); sim.run(200);
    sim.press('OFF', true); sim.run(200); sim.press('OFF', false); sim.run(300);
    expect(sim.terminalPhase('TB5.3')).toBe('P');
    expect(sim.terminalPhase('TB5.1')).toBe('N');
    expect(sim.terminalPhase('TB2.U')).toBe('P');
    expect(sim.terminalPhase('TB2.W')).toBe('N');
    expect(sim.shortCircuit).toBe(false);
  });

  it('計數器：+12V 經 LS 計數；設定值可改；斷電歸零', () => {
    const sim = new Simulator(q, ref);
    sim.setPreset('CNT', 5);
    sim.nfb(true); sim.run(200);
    expect(sim.terminalPhase('CNT_TB.1')).toBe('D');
    for (let i = 0; i < 4; i++) { sim.press('LS', true); sim.run(150); sim.press('LS', false); sim.run(150); }
    expect(sim.state.get('CNT')!.count).toBe(4);
    expect(sim.snapshot().CNT).toBe(false);
    sim.press('LS', true); sim.run(150); sim.press('LS', false); sim.run(150);
    expect(sim.snapshot().CNT).toBe(true);
    sim.nfb(false); sim.run(200);
    expect(sim.state.get('CNT')!.count).toBe(0);
  });

  it('自動沖壓：運轉中每秒壓一次 LS，沖滿 3 次自動停機、煞車、歸零', () => {
    const sim = new Simulator(q, ref);
    sim.autoStroke = true;
    sim.nfb(true); sim.run(100);
    sim.press('ON', true); sim.run(200); sim.press('ON', false);
    let braked = false, maxCount = 0;
    for (let i = 0; i < 200; i++) {   // 10 秒
      sim.run(50);
      maxCount = Math.max(maxCount, sim.state.get('CNT')!.count);
      if (sim.snapshot()['TB2.brake']) braked = true;
    }
    expect(maxCount).toBe(3);
    expect(braked).toBe(true);
    expect(sim.snapshot()).toMatchObject({ MC: false, MCB: false, CNT: false, X2: false, 'TB2.brake': false });
    expect(sim.state.get('CNT')!.count).toBe(0);
  });

  it('評審：參考接線通過', () => {
    expect(grade(q, ref, q.timerDefaultSec).pass).toBe(true);
  });

  it('評審：等效接法也通過（主接點換用、直流 +／− 對調接到電動機、X1 改第二組接點）', () => {
    // 變壓器電源側改用 5-6、直流改用 1-2 與 3-4；TB2 的 U、W 對調；X1 自保改 8-5
    const w = swapWires({ 'MCB.R': 'MCB.T', 'MCB.U': 'MCB.W', 'MCB.T': 'MCB.R', 'MCB.W': 'MCB.U', 'TB2.U': 'TB2.W', 'TB2.W': 'TB2.U', 'X1.1': 'X1.8', 'X1.4': 'X1.5' });
    const r = grade(q, w, q.timerDefaultSec);
    expect(r.major).toEqual([]);
    expect(r.pass).toBe(true);
    const p = computeProgress(q, D, w);
    expect(p.done).toBe(p.total);
    expect(p.bad).toBe(0);
  });

  it('動作解說：煞車與計數的句子', () => {
    const stages = traceRun(q, ref, sim => {
      sim.nfb(true); sim.run(200);
      sim.press('ON', true); sim.run(200); sim.press('ON', false); sim.run(200);
      for (let i = 0; i < 3; i++) { sim.press('LS', true); sim.run(150); sim.press('LS', false); sim.run(150); }
      sim.run(3500);
    });
    const text = stages.flatMap(s => s.lines.map(l => l.text)).join('\n');
    expect(text).toContain('被壓下（沖壓一次）');
    expect(text).toContain('計到設定值 3');
    expect(text).toContain('整流器送出直流 24V');
    expect(text).toContain('直流煞車中');
    expect(text).toContain('RESET 輸入');
    expect(text).toContain('直流煞車結束');
  });
});

describe('第二站第五題 主線路已接好／自己接', () => {
  const main = mainWiresOf(q);
  it('主線路是那 9 條黑／藍線（步驟 19～27）', () => {
    expect(main.length).toBe(9);
    expect(main.every(w => powerWireClass(q.devices, w) !== null)).toBe(true);
    expect(ref.filter(w => powerWireClass(q.devices, w) !== null).length).toBe(9);
  });
  it('空白 → 已接好：只有主線路；直流煞車主電路單獨就會動（手動讓 MCB 吸合不了，所以只驗接線結構）', () => {
    const w = withMainWires(q, []);
    expect(w.map(x => x.id)).toEqual(main.map(x => x.id));
    const p = computeProgress(q, D, w);
    expect(p.bad).toBe(0);
    expect(p.done).toBeGreaterThan(0);
  });
  it('已接好時，使用者自己接的主線路線被換掉、控制線保留；再接上其餘控制線就及格', () => {
    const mine = [{ id: 'u1', a: 'NFB.C', b: 'MCB.T', panel: 'device' as const }, { id: 'u2', a: 'NFB.A', b: 'DF3.上', panel: 'device' as const }];
    const w = withMainWires(q, mine);
    expect(w.some(x => x.id === 'u1')).toBe(false);
    expect(w.some(x => x.id === 'u2')).toBe(true);
    expect(w.length).toBe(10);
    const ctl = ref.filter(x => powerWireClass(q.devices, x) === null);
    expect(grade(q, withMainWires(q, ctl), q.timerDefaultSec).pass).toBe(true);
  });
  it('切回自己接：預先接好的 9 條拿掉，其餘不動', () => {
    const w = withoutMainWires(q, withMainWires(q, ref));
    expect(w.length).toBe(ref.length - 9);
    expect(w.every(x => powerWireClass(q.devices, x) === null)).toBe(true);
  });
  it('沒有 mainSteps 的題目不受影響', () => {
    const q0 = { devices: q.devices, teacherSteps: q.teacherSteps };
    expect(mainWiresOf(q0)).toEqual([]);
    expect(withMainWires(q0, ref)).toBe(ref);
  });
});

describe('第二站第五題 劇本抓得到錯', () => {
  it('TR1 用限時 a（8-6）而非限時 b（8-5）：X1 不會動作，停機後不煞車（劇本失敗）', () => {
    const w = swapWires({ 'TR1.5': 'TR1.6' });
    expect(runScenario(q, w, sc('按 ON 運轉'), 5).pass).toBe(false);
  });
  it('X1 沒有自保（1-4 沒接）：MC 一停 X1 就掉，不煞車（劇本失敗）', () => {
    const w = ref.filter(x => !(x.a === 'MC.a右下' && x.b === 'X1.4')).concat([{ id: 'x', a: 'MC.a右下', b: 'TR1.8', panel: 'device' }]).filter(x => !(x.a === 'X1.4' && x.b === 'TR1.8'));
    expect(runScenario(q, w, sc('按 ON 運轉'), 5).pass).toBe(false);
  });
  it('直流煞車少接一條（D-F2 → TB2/W 沒接）：MCB 吸合但電動機沒有直流（劇本失敗）', () => {
    const w = ref.filter(x => !(x.a === 'DF2.下' && x.b === 'TB2.W'));
    expect(runScenario(q, w, sc('按 ON 運轉'), 5).pass).toBe(false);
  });
  it('變壓器電源側沒經過 MCB 主接點（NFB/T 直接接 TB6）：一送電整流器就有電（劇本失敗）', () => {
    const w = ref.filter(x => !(x.a === 'NFB.C' && x.b === 'MCB.R') && !(x.a === 'MCB.U' && x.b === 'TB6.3')).concat([{ id: 'x', a: 'NFB.C', b: 'TB6.3', panel: 'device' }]);
    const sim = new Simulator(q, w);
    sim.nfb(true); sim.run(300);
    expect(sim.snapshot().REC).toBe(true);
  });
  it('LS 接到 b 接點：不壓就一直是計數輸入，壓了才放開——計數時機錯（劇本失敗）', () => {
    const w = swapWires({ 'LS_TB.2': 'LS_TB.1' });
    expect(runScenario(q, w, sc('計數到設定值'), 5).pass).toBe(false);
  });
  it('TR2 用限時 b（8-5）：計數器一直被復歸，永遠數不到（劇本失敗）', () => {
    const w = swapWires({ 'TR2.6': 'TR2.5' });
    expect(runScenario(q, w, sc('計數到設定值'), 5).pass).toBe(false);
  });
  it('MC 回路沒串 MCB b 接點：煞車中按 ON 會起動（劇本失敗）', () => {
    const w = ref.filter(x => !(x.a === 'X2.3' && x.b === 'MCB.b左上') && !(x.a === 'MCB.b左下' && x.b === 'MC.A1')).concat([{ id: 'x', a: 'X2.3', b: 'MC.A1', panel: 'device' }]);
    expect(runScenario(q, w, sc('煞車中按 ON'), 5).pass).toBe(false);
  });
});

describe('第二站第五題 單線圖', () => {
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
  it('參考接線用到的元件都畫且只畫一次（含三個主接點、變壓器一次側、電動機煞車繞組）', () => {
    expect(coverage(q, D, ref)).toEqual({ missing: [], dup: [] });
  });
  it('接線進度：空白全未接、參考接線全完成', () => {
    expect(computeProgress(q, D, []).done).toBe(0);
    const p = computeProgress(q, D, ref);
    expect(p.nets.filter(n => n.state !== 'done').map(n => `${n.state}:${n.terms.join(',')}`)).toEqual([]);
    expect(p.strays).toEqual([]);
  });
  it('主電路（已配妥）：MC 閉合 → 電動機三相各不同；不閉合 → 不帶電', () => {
    const main = D.main!;
    const phaseOf = (tid: string) => ({ 'TB1.A': 'R', 'TB1.B': 'S', 'TB1.C': 'T' } as Record<string, string>)[tid] ?? null;
    const m1 = mainPhases(main, new Set(['MC']), phaseOf);
    expect(['M.U', 'M.V', 'M.W'].map(t => [...m1.phase.get(t)!][0])).toEqual(['R', 'S', 'T']);
    const none = mainPhases(main, new Set(), phaseOf);
    expect(none.phase.get('M.U')!.size).toBe(0);
    expect(connectivity(main).dangling).toEqual([]);
  });
});
