import type { DeviceDef } from './types';

/**
 * 用三用電表 Ω 檔量切換開關（VS／AS）的接點，判斷引接端子台上每一格是哪個端子。
 * 純函式：導通表直接由器具庫的 elements（driver 'sel' 的接點與它的 pos 檔位表）算出，
 * 所以器具庫的接點排列改了，這裡的量測結果與推論也跟著改。
 *
 * 名詞：slot＝端子台上的第幾格（0 起算）；label＝那一格實際引接自哪個端子（R、S、T、V1…）。
 */

/** 一次量測：旋鈕在 pos 檔、兩支測試棒放在 a、b 兩格，on＝導通 */
export interface Fact { pos: number; a: number; b: number; on: boolean }

const selContacts = (def: DeviceDef) => def.elements.filter(e => e.kind === 'contact' && e.driver === 'sel') as
  Extract<DeviceDef['elements'][number], { kind: 'contact' }>[];

/** 切換開關上會引接出來的端子（依器具庫順序） */
export const switchTerminals = (def: DeviceDef): string[] => def.terminals.map(t => t.id);

/** 檔位數（0＝OFF） */
export const positionCount = (def: DeviceDef): number => Math.max(0, ...selContacts(def).flatMap(c => c.pos ?? [])) + 1;

/** pos 檔時互相導通的端子分組（只列兩個以上相通的） */
export function groupsAt(def: DeviceDef, pos: number): string[][] {
  const ids = switchTerminals(def);
  const root = new Map(ids.map(t => [t, t]));
  const find = (t: string): string => { let r = t; while (root.get(r) !== r) r = root.get(r)!; return r; };
  for (const c of selContacts(def)) if (c.pos?.includes(pos)) root.set(find(c.t[0]), find(c.t[1]));
  const groups = new Map<string, string[]>();
  for (const t of ids) { const r = find(t); groups.set(r, [...(groups.get(r) ?? []), t]); }
  return [...groups.values()].filter(g => g.length > 1);
}

/** pos 檔時 a、b 兩個端子是否導通 */
export const conducts = (def: DeviceDef, pos: number, a: string, b: string): boolean =>
  a !== b && groupsAt(def, pos).some(g => g.includes(a) && g.includes(b));

/** 導通表 table[pos][i][j]（i、j 是 switchTerminals 的索引），量測與推論都查它 */
function table(def: DeviceDef): boolean[][][] {
  const ids = switchTerminals(def), n = positionCount(def);
  return Array.from({ length: n }, (_, p) => {
    const g = groupsAt(def, p);
    return ids.map(a => ids.map(b => a !== b && g.some(x => x.includes(a) && x.includes(b))));
  });
}

function permutations(n: number): number[][] {
  const out: number[][] = [];
  const go = (cur: number[], rest: number[]) => {
    if (!rest.length) { out.push(cur); return; }
    rest.forEach((x, i) => go([...cur, x], [...rest.slice(0, i), ...rest.slice(i + 1)]));
  };
  go([], Array.from({ length: n }, (_, i) => i));
  return out;
}

/** 與目前所有量測結果不矛盾的排法：每一種是「第 i 格 → 端子」 */
export function consistent(def: DeviceDef, facts: Fact[]): string[][] {
  const ids = switchTerminals(def), tb = table(def);
  return permutations(ids.length)
    .filter(p => facts.every(f => tb[f.pos][p[f.a]][p[f.b]] === f.on))
    .map(p => p.map(i => ids[i]));
}

/** 每一格還可能是哪些端子（依器具庫順序）；全部只剩一種就是量完了 */
export function possible(def: DeviceDef, facts: Fact[]): { options: string[][]; solved: boolean; count: number } {
  const ids = switchTerminals(def), all = consistent(def, facts);
  const options = ids.map((_, slot) => ids.filter(t => all.some(p => p[slot] === t)));
  return { options, solved: all.length === 1, count: all.length };
}

/**
 * 下一次量哪裡最有用：挑「不管量出來通不通，剩下的可能排法都最少」的那一次。
 * 同分時優先不用轉旋鈕（cur 檔），再來是檔位、格數小的。已經量完回 null。
 */
export function bestProbe(def: DeviceDef, facts: Fact[], cur = 0): { pos: number; a: number; b: number } | null {
  const ids = switchTerminals(def), tb = table(def), n = positionCount(def);
  const all = permutations(ids.length).filter(p => facts.every(f => tb[f.pos][p[f.a]][p[f.b]] === f.on));
  if (all.length <= 1) return null;
  let best: { pos: number; a: number; b: number } | null = null, score = Infinity;
  for (const pos of [cur, ...Array.from({ length: n }, (_, i) => i).filter(i => i !== cur)]) {
    for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) {
      const on = all.filter(p => tb[pos][p[a]][p[b]]).length, off = all.length - on;
      if (!on || !off) continue;   // 量了也不會多知道什麼
      const worst = Math.max(on, off);
      if (worst < score) { score = worst; best = { pos, a, b }; }
    }
  }
  return best;
}

/** 把端子隨機排到各格（rnd 回傳 [0,1)） */
export function shuffled(def: DeviceDef, rnd: () => number = Math.random): string[] {
  const a = [...switchTerminals(def)];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/**
 * 作答是否正確。free 是「對調也算對」的端子（VS 的 V1、V2：伏特計沒有極性，兩條對調量到的還是同一組線電壓）。
 */
export function sameLayout(answer: (string | null)[], secret: string[], free: string[] = []): boolean {
  const norm = (t: string | null) => (t && free.includes(t) ? free[0] : t);
  return answer.length === secret.length && answer.every((t, i) => norm(t) === norm(secret[i]))
    && new Set(answer).size === secret.length;
}
