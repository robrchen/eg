import { describe, it, expect } from 'vitest';
import { Q2_6 } from './questions/q2-6';
import { teacherWiresOf } from './questions/common';
import { connectivity, mainPhases } from './schematic';
import { elementError, netMismatches, coverage, pinClashes } from './schematicCheck';
import { structuralChecks, runScenario, grade } from '../engine/grader';
import { Simulator } from '../engine/simulator';
import { defOf, overlaps, specOf, isGroundTerm } from '../library';
import { automorphisms, computeProgress } from './schemProgress';
import { spareTerminals } from './preWired';
import { traceRun } from '../engine/trace';

const q = Q2_6;
const ref = teacherWiresOf(q);
const D = q.schematic!;
const swapWires = (map: Record<string, string>) => ref.map(w => ({ ...w, a: map[w.a] ?? w.a, b: map[w.b] ?? w.b }));
const sc = (name: string) => q.scenarios.find(s => s.name.startsWith(name))!;

describe('第二站第六題 題目資料', () => {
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
    // NFB 2P 1、D-F 2、MCF/MCR 2、PH 2、LS 2、EMS 1、TH-RY 1、X1/X2 2、X3/X4 2、TR 5、燈 4、TB1 1、TB2 1、TB5 1、TB3/TB4 2、G、E
    expect([count('NFB2'), count('DF'), count('MC'), count('PH'), count('LS'), count('PB'), count('THRY'), count('RY'), count('RY3'), count('TRI'), count('PL'), count('TB1'), count('TB4M'), count('TB12'), count('TB16'), count('GBAR'), count('EBAR')])
      .toEqual([1, 2, 2, 2, 2, 1, 1, 2, 2, 5, 4, 1, 1, 1, 2, 1, 1]);
    expect(q.devices.filter(d => !['TBM3', 'TBM4'].includes(d.kind) && !specOf(d)).map(d => d.id)).toEqual([]);
  });

  it('參考接線：10 條過門線、每端子 ≤ 2 條線、無結構缺點（含光電配線板接地）', () => {
    const door = new Set(ref.flatMap(w => [w.a, w.b]).filter(t => t.startsWith('TB3.')));
    expect(door.size).toBe(10);
    const { major, minor } = structuralChecks(q, ref);
    expect(major).toEqual([]);
    expect(minor).toEqual([]);
  });

  it('TB5：空位是 4、8、11；第 12 格（配線板接地）算接地端子', () => {
    expect([...spareTerminals(q)].filter(t => t.startsWith('TB5.')).sort()).toEqual(['TB5.11', 'TB5.4', 'TB5.8']);
    expect(isGroundTerm(q, 'TB5.12')).toBe(true);
    expect(isGroundTerm(q, 'TB5.9')).toBe(false);
  });

  it('沒接光電配線板的接地線 → 重大缺點', () => {
    const w = ref.filter(x => !(x.a === 'TB5.12' && x.b === 'G_BAR.G1'));
    expect(w.length).toBe(ref.length - 1);
    expect(structuralChecks(q, w).major.some(f => f.text.includes('接地'))).toBe(true);
  });

  it('等效對應：3c 電驛三組接點可互換；限時電驛的瞬時 a 兩端可對調', () => {
    expect(automorphisms(defOf('RY3')).length).toBe(6 * 2);     // 三組 1c 互換 × 線圈兩端對調
    expect(automorphisms(defOf('TRI')).length).toBe(2 * 2);     // 電源對調 × 瞬時 a 對調（限時 1c 不能動）
  });
});

describe('第二站第六題 功能劇本（參考接線）', () => {
  for (const s of q.scenarios) {
    it(s.name, () => {
      const r = runScenario(q, ref, s, q.timerDefaultSec);
      expect(r.failures).toEqual([]);
    });
  }

  it('門的位置：開門 3 秒到底、等 TR5、關門 3 秒到底；LS1／LS2 跟著門動作', () => {
    const sim = new Simulator(q, ref);
    sim.nfb(true); sim.run(200);
    expect(sim.door).toBe(0);
    expect(sim.snapshot().LS2).toBe(true);
    sim.setSwitch('PH1', true); sim.run(300); sim.setSwitch('PH1', false);
    sim.run(1500);
    expect(sim.door).toBeGreaterThan(.4);
    expect(sim.door).toBeLessThan(.8);
    expect(sim.snapshot()).toMatchObject({ LS1: false, LS2: false, MCF: true });
    sim.run(2000);
    expect(sim.door).toBe(1);
    expect(sim.snapshot()).toMatchObject({ LS1: true, MCF: false });
    sim.run(6500);
    expect(sim.door).toBe(0);
    expect(sim.snapshot()).toMatchObject({ LS2: true, MCR: false, MCF: false });
  });

  it('關掉「門自動帶動」：LS 由使用者自己點（點一下鎖住）', () => {
    const sim = new Simulator(q, ref);
    sim.doorAuto = false;
    sim.nfb(true); sim.run(200);
    expect(sim.snapshot().LS2).toBe(false);
    // LS2 沒壓、LS1 沒壓：TR5 不會動；手動壓 LS1 → TR5 計時 → MCR 動作，直到手動壓 LS2
    sim.press('LS1', true); sim.press('LS1', false); sim.run(3000);
    expect(sim.snapshot()).toMatchObject({ LS1: true, TR5: true, MCR: true });
    sim.press('LS2', true); sim.press('LS2', false); sim.run(300);
    expect(sim.snapshot()).toMatchObject({ LS2: true, MCR: false });
  });

  it('光電開關的電源在 EMS 之前、TH-RY 之後', () => {
    const sim = new Simulator(q, ref);
    sim.nfb(true); sim.run(200);
    expect(sim.energized.has('PH1.coil')).toBe(true);
    sim.press('EMS', true); sim.press('EMS', false); sim.run(200);
    expect(sim.energized.has('PH1.coil')).toBe(true);
    expect(sim.terminalPhase('X3.1')).toBe(null);          // EMS 之後的母線沒電
    sim.trip('THRY', true); sim.run(200);
    expect(sim.energized.has('PH1.coil')).toBe(false);
  });

  it('評審：參考接線通過', () => {
    expect(grade(q, ref, q.timerDefaultSec).pass).toBe(true);
  });

  it('評審：等效接法也通過（X3 換用另外兩組接點、TR1 瞬時接點兩端對調、MCF 自保改 a右）', () => {
    const w = swapWires({ 'X3.1': 'X3.6', 'X3.3': 'X3.7', 'X3.6': 'X3.1', 'X3.7': 'X3.3', 'TR1.1': 'TR1.3', 'TR1.3': 'TR1.1', 'MCF.a左上': 'MCF.a右上', 'MCF.a左下': 'MCF.a右下' });
    const r = grade(q, w, q.timerDefaultSec);
    expect(r.major).toEqual([]);
    expect(r.pass).toBe(true);
    const p = computeProgress(q, D, w);
    expect(p.done).toBe(p.total);
    expect(p.bad).toBe(0);
  });

  it('動作解說：光電開關、限時電驛、限制開關的句子', () => {
    const stages = traceRun(q, ref, sim => {
      sim.nfb(true); sim.run(200);
      sim.setSwitch('PH1', true); sim.run(600); sim.setSwitch('PH1', false);
      sim.run(4000);
    });
    const text = stages.flatMap(s => s.lines.map(l => l.text)).join('\n');
    expect(text).toContain('PH1 光被遮住（有人經過）');
    expect(text).toContain('PH1 偵測到有人');
    expect(text).toContain('TR1 得電，開始計時 1.5 秒');
    expect(text).toContain('LS1 被壓下');
  });
});

describe('第二站第六題 劇本抓得到錯', () => {
  it('TR1 自保沒經過 TR3 限時 b（直接接上母線）：歡迎光臨這一段永遠不解除（劇本失敗）', () => {
    const w = swapWires({ 'TR3.5': 'TR3.8' });
    expect(runScenario(q, w, sc('客人進門'), 5).pass).toBe(false);
  });
  it('Y1 沒串 X2 的 b 接點：出門的人走到門外也亮歡迎光臨（劇本失敗）', () => {
    const w = ref.filter(x => !(x.a === 'TR1.5' && x.b === 'X2.8') && !(x.a === 'X2.6' && x.b === 'TB3.4')).concat([{ id: 'x', a: 'TR1.5', b: 'TB3.4', panel: 'device' }]);
    expect(runScenario(q, w, sc('客人出門'), 5).pass).toBe(false);
  });
  it('LS1 的 a、b 接反：門開到底不會停、也不會關（劇本失敗）', () => {
    const w = swapWires({ 'LS1_TB.1': 'LS1_TB.2', 'LS1_TB.2': 'LS1_TB.1' });
    expect(runScenario(q, w, sc('客人進門'), 5).pass).toBe(false);
  });
  it('MCR 回路沒串 X4 的 b 接點：關門途中門內有人不會停（劇本失敗）', () => {
    const w = ref.filter(x => !(x.a === 'X3.8' && x.b === 'X4.11') && !(x.a === 'X4.8' && x.b === 'MCF.b左上')).concat([{ id: 'x', a: 'X3.8', b: 'MCF.b左上', panel: 'device' }]);
    expect(runScenario(q, w, sc('關門途中有人'), 5).pass).toBe(false);
  });
  it('光電電源接在 EMS 之後：按 EMS 時光電開關也斷電（劇本失敗）', () => {
    const w = ref.filter(x => !(x.a === 'TB5.9' && x.b === 'DF1.下')).concat([{ id: 'x', a: 'TB5.9', b: 'TB5.5', panel: 'device' }]);
    expect(runScenario(q, w, sc('EMS 緊急停止'), 5).pass).toBe(false);
  });
  it('TR5 用限時 b（8-5）：門一離開全關位置就自己關（劇本失敗）', () => {
    const w = swapWires({ 'TR5.6': 'TR5.5' });
    expect(runScenario(q, w, sc('客人進門'), 5).pass).toBe(false);
  });
});

describe('第二站第六題 單線圖', () => {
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
  it('接線進度：空白全未接、參考接線全完成', () => {
    expect(computeProgress(q, D, []).done).toBe(0);
    const p = computeProgress(q, D, ref);
    expect(p.nets.filter(n => n.state !== 'done').map(n => `${n.state}:${n.terms.join(',')}`)).toEqual([]);
    expect(p.strays).toEqual([]);
  });
  it('主電路（簡化）：MCF 閉合 → U=R、V=S；MCR 閉合 → 對調；都不閉合 → 不帶電', () => {
    const main = D.main!;
    const phaseOf = (tid: string) => ({ 'TB1.A': 'R', 'TB1.B': 'S' } as Record<string, string>)[tid] ?? null;
    const f = mainPhases(main, new Set(['MCF']), phaseOf);
    expect(['M.U', 'M.V'].map(t => [...f.phase.get(t)!][0])).toEqual(['R', 'S']);
    const r = mainPhases(main, new Set(['MCR']), phaseOf);
    expect(['M.U', 'M.V'].map(t => [...r.phase.get(t)!][0])).toEqual(['S', 'R']);
    const none = mainPhases(main, new Set(), phaseOf);
    expect(none.phase.get('M.U')!.size).toBe(0);
    expect(connectivity(main).dangling).toEqual([]);
  });
});
