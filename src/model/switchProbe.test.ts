import { describe, expect, it } from 'vitest';
import { defOf } from '../library';
import { bestProbe, conducts, consistent, groupsAt, positionCount, possible, sameLayout, shuffled, switchTerminals, type Fact } from './switchProbe';

const VS = defOf('VS'), AS = defOf('AS');
const sorted = (g: string[][]) => g.map(x => [...x].sort().join('-')).sort();

/** 照 secret 的排法量一次 */
const measure = (def: typeof VS, secret: string[], pos: number, a: number, b: number): Fact =>
  ({ pos, a, b, on: conducts(def, pos, secret[a], secret[b]) });

/** 一直照 bestProbe 的建議量到量完，回傳量了幾次 */
function solve(def: typeof VS, secret: string[]): { n: number; facts: Fact[] } {
  const facts: Fact[] = [];
  let pos = 0;
  for (let i = 0; i < 40; i++) {
    const p = bestProbe(def, facts, pos);
    if (!p) return { n: i, facts };
    pos = p.pos;
    facts.push(measure(def, secret, p.pos, p.a, p.b));
  }
  throw new Error('量不完');
}

describe('切換開關導通表（由器具庫的接點算出）', () => {
  it('端子與檔位數', () => {
    expect(switchTerminals(VS)).toEqual(['R', 'S', 'T', 'V1', 'V2']);
    expect(switchTerminals(AS)).toEqual(['R', 'T', 'A1', 'A2']);
    expect(positionCount(VS)).toBe(4);
    expect(positionCount(AS)).toBe(4);
  });

  it('VS：OFF 全斷；每一檔有兩對相通，剩下那一相跟誰都不通', () => {
    expect(groupsAt(VS, 0)).toEqual([]);
    expect(sorted(groupsAt(VS, 1))).toEqual(['R-V1', 'S-V2']);   // RS：T 不通
    expect(sorted(groupsAt(VS, 2))).toEqual(['S-V1', 'T-V2']);   // ST：R 不通
    expect(sorted(groupsAt(VS, 3))).toEqual(['R-V2', 'T-V1']);   // TR：S 不通
    expect(conducts(VS, 1, 'R', 'V1')).toBe(true);
    expect(conducts(VS, 1, 'R', 'S')).toBe(false);
    expect(conducts(VS, 1, 'T', 'V1')).toBe(false);
  });

  it('AS：OFF 檔 A1 落單、S 檔 A2 落單；R、T 任何一檔都不會懸空（比流器二次側不開路）', () => {
    expect(sorted(groupsAt(AS, 0))).toEqual(['A2-R-T']);
    expect(sorted(groupsAt(AS, 1))).toEqual(['A1-R', 'A2-T']);
    expect(sorted(groupsAt(AS, 2))).toEqual(['A1-R-T']);
    expect(sorted(groupsAt(AS, 3))).toEqual(['A1-T', 'A2-R']);
    for (let p = 0; p < 4; p++) for (const ph of ['R', 'T']) {
      expect(conducts(AS, p, ph, 'A1') || conducts(AS, p, ph, 'A2'), `${p} 檔 ${ph}`).toBe(true);
    }
  });
});

describe('由量測結果推論每一格是誰', () => {
  it('還沒量：每一格都可能是任何端子', () => {
    const r = possible(VS, []);
    expect(r.solved).toBe(false);
    expect(r.count).toBe(120);
    expect(r.options.every(o => o.length === 5)).toBe(true);
  });

  it('VS：RS 檔找到落單的那一格就是 T', () => {
    const secret = ['V2', 'T', 'R', 'S', 'V1'];
    // RS 檔：第 1 格（T）跟其他四格都不通
    const facts = [0, 2, 3, 4].map(b => measure(VS, secret, 1, 1, b));
    expect(facts.every(f => !f.on)).toBe(true);
    expect(possible(VS, facts).options[1]).toEqual(['T']);
  });

  it('VS：三檔各找出落單的一格 → R S T 確定，再量 RS 檔 R 跟誰通 → V1、V2 也確定', () => {
    const secret = ['V2', 'T', 'R', 'S', 'V1'];
    const iso = (pos: number, slot: number) => [0, 1, 2, 3, 4].filter(b => b !== slot).map(b => measure(VS, secret, pos, slot, b));
    const facts = [...iso(1, 1), ...iso(2, 2), ...iso(3, 3)];
    const p = possible(VS, facts);
    expect(p.options[1]).toEqual(['T']);
    expect(p.options[2]).toEqual(['R']);
    expect(p.options[3]).toEqual(['S']);
    // 只知道誰落單，還分不出剩下兩格哪個是 V1、哪個是 V2
    expect(p.solved).toBe(false);
    expect(p.options[0]).toEqual(['V1', 'V2']);
    facts.push(measure(VS, secret, 1, 2, 4));   // RS 檔：R 那一格跟第 4 格通 → 第 4 格是 V1
    expect(facts[facts.length - 1].on).toBe(true);
    expect(possible(VS, facts).solved).toBe(true);
    expect(consistent(VS, facts)).toEqual([secret]);
  });

  it('AS：OFF 檔落單的是 A1、S 檔落單的是 A2、R 檔跟 A1 通的是 R', () => {
    const secret = ['A2', 'R', 'A1', 'T'];
    const facts: Fact[] = [];
    for (const b of [0, 1, 3]) facts.push(measure(AS, secret, 0, 2, b));   // OFF：第 2 格（A1）都不通
    expect(possible(AS, facts).options[2]).toEqual(['A1']);
    for (const b of [1, 2, 3]) facts.push(measure(AS, secret, 2, 0, b));   // S：第 0 格（A2）都不通
    expect(possible(AS, facts).options[0]).toEqual(['A2']);
    expect(possible(AS, facts).solved).toBe(false);                        // R、T 還分不出來
    facts.push(measure(AS, secret, 1, 1, 2));                              // R 檔：第 1 格跟 A1 通 → R
    expect(facts[facts.length - 1].on).toBe(true);
    const p = possible(AS, facts);
    expect(p.solved).toBe(true);
    expect(p.options.map(o => o[0])).toEqual(secret);
  });

  it('量到的結果自相矛盾時沒有任何排法', () => {
    expect(consistent(VS, [{ pos: 0, a: 0, b: 1, on: true }])).toEqual([]);   // OFF 檔不可能有通的
  });
});

describe('提示：下一次量哪裡', () => {
  it('每一次建議的量測都會縮小範圍，任何排法都量得完', () => {
    let seed = 7;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (const def of [VS, AS]) {
      for (let k = 0; k < 20; k++) {
        const secret = shuffled(def, rnd);
        expect([...secret].sort()).toEqual([...switchTerminals(def)].sort());
        const { n, facts } = solve(def, secret);
        expect(consistent(def, facts)).toEqual([secret]);
        expect(n).toBeLessThanOrEqual(def === VS ? 10 : 6);
      }
    }
  });

  it('同分時不轉旋鈕：VS 不會建議在 OFF 檔量（什麼都量不出來）', () => {
    const p = bestProbe(VS, [], 0)!;
    expect(p.pos).not.toBe(0);
  });

  it('量完回 null', () => {
    const secret = ['R', 'S', 'T', 'V1', 'V2'];
    expect(bestProbe(VS, solve(VS, secret).facts)).toBeNull();
  });
});

describe('對答案', () => {
  it('VS 的 V1、V2 對調算對，其他對調算錯', () => {
    const secret = ['R', 'S', 'T', 'V1', 'V2'];
    expect(sameLayout(['R', 'S', 'T', 'V1', 'V2'], secret, ['V1', 'V2'])).toBe(true);
    expect(sameLayout(['R', 'S', 'T', 'V2', 'V1'], secret, ['V1', 'V2'])).toBe(true);
    expect(sameLayout(['S', 'R', 'T', 'V1', 'V2'], secret, ['V1', 'V2'])).toBe(false);
    expect(sameLayout(['R', 'S', 'T', 'V1', 'V1'], secret, ['V1', 'V2'])).toBe(false);   // 同一個端子填兩次
    expect(sameLayout(['R', 'S', 'T', 'V1', null], secret, ['V1', 'V2'])).toBe(false);
  });

  it('AS 的 A1、A2 不能對調', () => {
    const secret = ['R', 'T', 'A1', 'A2'];
    expect(sameLayout(['R', 'T', 'A2', 'A1'], secret)).toBe(false);
    expect(sameLayout(['R', 'T', 'A1', 'A2'], secret)).toBe(true);
  });
});
