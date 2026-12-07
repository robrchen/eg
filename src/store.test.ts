import { describe, expect, it } from 'vitest';
import { Store } from './store';
import { Q2_1 } from './model/questions/q2-1';
import { Q2_5 } from './model/questions/q2-5';
import { mainWiresOf, teacherWiresOf } from './model/questions/common';

/** 測試環境沒有 localStorage：Store 的存讀檔都吞掉例外，等於每次全新開始 */
describe('看動作（盤面換成參考接線，不動自己的線）', () => {
  it('還沒接線的題目一開始就是看動作：整盤參考接線、全部鎖住', () => {
    const s = new Store(Q2_1);
    expect(s.state.mode).toBe('demo');
    expect(s.demo).toBe(true);
    expect(s.state.wires).toHaveLength(teacherWiresOf(Q2_1).length);
    expect(s.ownCount).toBe(0);
    expect(s.isLocked(s.state.wires[0].id)).toBe(true);
  });

  it('切到自由配線是空白盤面；接了線再回去看動作，自己的線還在', () => {
    const s = new Store(Q2_1);
    s.setMode('wire');
    expect(s.demo).toBe(false);
    expect(s.state.wires).toEqual([]);
    const w = s.addWire('NFB.A', 'DF1.上', 'device');
    s.setMode('demo');
    expect(s.state.wires).toHaveLength(teacherWiresOf(Q2_1).length);
    expect(s.ownCount).toBe(1);
    s.setMode('sim');
    expect(s.state.wires).toEqual([w]);
    expect(s.isLocked(w.id)).toBe(false);
  });

  it('看動作中的改線、匯出都作用在自己的線，盤面的參考接線不變', () => {
    const s = new Store(Q2_1);
    const n = s.state.wires.length;
    s.removeWire(s.state.wires[0].id);
    expect(s.state.wires).toHaveLength(n);
    expect(JSON.parse(s.exportJSON()).wires).toEqual([]);
    s.setWires([{ id: 'x1', a: 'NFB.A', b: 'DF1.上', panel: 'device' }]);
    expect(s.state.wires).toHaveLength(n);
    expect(s.ownCount).toBe(1);
    s.resetAll();
    expect(s.ownCount).toBe(0);
    s.setMode('wire');
    expect(s.state.wires).toEqual([]);
  });

  it('第五題：看動作中切「主線路已接好」，回到配線時只多那幾條主線路', () => {
    const s = new Store(Q2_5);
    expect(s.state.wires).toHaveLength(teacherWiresOf(Q2_5).length);
    s.setMainDone(true);
    s.setMode('wire');
    expect(s.state.wires.map(w => w.id)).toEqual(mainWiresOf(Q2_5).map(w => w.id));
  });
});
