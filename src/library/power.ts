import type { DeviceDef } from '../model/types';
import { F, M, T } from './_helpers';

/** 栓型保險絲 D-F 500V 2A（座上下各一端子；短路時燒斷） */
export const DF: DeviceDef = {
  kind: 'DF', w: 40, h: 50, shape: 'circle',
  terminals: [T('上', 'fuse', 20, 8), T('下', 'fuse', 20, 42)],
  elements: [{ kind: 'link', t: ['上', '下'], fuse: true }],
  card: { w: 60, h: 70, pos: { '上': [30, 14], '下': [30, 56] } },
};

/**
 * 無熔線開關 3P（講義外觀：三極並排、共用把手）：上方電源側由 TB1 引入（已配妥），
 * 下方負載側 R S T 為控制電源取用點。端子 id 維持 A/B/C（題目與存檔用），圖面標 R/S/T。
 */
export const NFB: DeviceDef = {
  kind: 'NFB', w: 92, h: 76,
  terminals: [
    { ...M('電源A', 22, 9, '電源側'), label: 'R', phase: 'R' }, { ...M('電源B', 46, 9, '電源側'), label: 'S', phase: 'S' }, { ...M('電源C', 70, 9, '電源側'), label: 'T', phase: 'T' },
    { ...T('A', 'source', 22, 67, '負載側', 'R'), phase: 'R' }, { ...T('B', 'source', 46, 67, '負載側', 'S'), phase: 'S' }, { ...T('C', 'source', 70, 67, '負載側', 'T'), phase: 'T' },
  ],
  elements: [],
  card: { w: 100, h: 60, pos: { '電源A': [22, 10], '電源B': [50, 10], '電源C': [78, 10], A: [22, 48], B: [50, 48], C: [78, 48] } },
};

/**
 * 變壓器 AC 220V/24V 300VA ＋ 橋式整流器 10A（考場做成一組，固定在底板上＝已接地）：
 * 一次側 P1 P2 引接至上方 TB6（AC 0V／AC 220V），整流後直流 DC−／DC+ 引接至下方 TB5（0V／24V）。
 * 模擬：一次側跨接兩相就得電，DC+／DC− 送出直流（模擬器用假想相 P／N 表示）。
 */
export const TRREC: DeviceDef = {
  kind: 'TRREC', w: 64, h: 50,
  terminals: [
    F('P1', 'mainw', 20, 6, '一次側 AC 0V'), F('P2', 'mainw', 44, 6, '一次側 AC 220V'),
    F('DC-', 'dc', 20, 44, '直流 0V（−）'), F('DC+', 'dc', 44, 44, '直流 24V（+）'),
  ],
  elements: [{ kind: 'coil', t: ['P1', 'P2'] }],
  card: { w: 80, h: 60, pos: { P1: [24, 14], P2: [56, 14], 'DC-': [24, 46], 'DC+': [56, 46] } },
};

/** 無熔線開關 2P（單相 220V，第六題）：兩極並排，端子 id 同 3P 的 A、B（圖面標 R、S） */
export const NFB2: DeviceDef = {
  kind: 'NFB2', w: 68, h: 76,
  terminals: [
    { ...M('電源A', 22, 9, '電源側'), label: 'R', phase: 'R' }, { ...M('電源B', 46, 9, '電源側'), label: 'S', phase: 'S' },
    { ...T('A', 'source', 22, 67, '負載側', 'R'), phase: 'R' }, { ...T('B', 'source', 46, 67, '負載側', 'S'), phase: 'S' },
  ],
  elements: [],
  card: { w: 80, h: 60, pos: { '電源A': [24, 10], '電源B': [56, 10], A: [24, 48], B: [56, 48] } },
};
