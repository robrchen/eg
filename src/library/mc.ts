import type { DeviceDef, TerminalDef } from '../model/types';
import { M, T } from './_helpers';

/**
 * 輔助接點。圖面上只寫 a / b：是哪一塊（左／右）、哪一端（上／下）看位置就知道，
 * 端子 id 與老師步驟仍用完整名稱，滑鼠停留時也顯示完整名稱與 IEC 編號。
 */
const AUX = (id: string, role: 'a' | 'b', x: number, y: number, sub: string): TerminalDef =>
  ({ ...T(id, role, x, y, sub), short: role });

/**
 * 電磁接觸器 2a2b（OMRON J7KN 為基礎）
 * - 主接點：上 1 3 5（R S T）、下 2 4 6（U V W），已配妥。
 * - 線圈：A1 在右上（a右上之上，高於 R S T）、A2 在左下（a左下之下）。
 * - 左右各一側掛輔助接點塊（1a1b）。每塊由上到下端子為 a、b、b、a：
 *     a上 / b上 / b下 / a下 → a 接點兩端在最外側，b 接點在中間兩個。
 *   對應老師筆記的 a左 / b左 / a右 / b右。
 * 幾何：本體 76mm + 左右接點塊各 16mm = 108 × 96 mm。
 */
export const MC: DeviceDef = {
  kind: 'MC', w: 108, h: 96,
  terminals: [
    M('R', 38, 15, '1/L1'), M('S', 54, 15, '3/L2'), M('T', 70, 15, '5/L3'),
    M('U', 38, 81, '2/T1'), M('V', 54, 81, '4/T2'), M('W', 70, 81, '6/T3'),
    // 線圈：A1 在右上（a右上之上，高於 R S T）、A2 在左下（a左下之下）
    T('A1', 'coil', 100, 5), T('A2', 'coil', 8, 91),
    // 左側接點塊（由上到下 a b b a）
    AUX('a左上', 'a', 8, 24, '13'), AUX('b左上', 'b', 8, 38, '21'),
    AUX('b左下', 'b', 8, 58, '22'), AUX('a左下', 'a', 8, 72, '14'),
    // 右側接點塊（由上到下 a b b a）
    AUX('a右上', 'a', 100, 24, '43'), AUX('b右上', 'b', 100, 38, '31'),
    AUX('b右下', 'b', 100, 58, '32'), AUX('a右下', 'a', 100, 72, '44'),
  ],
  elements: [
    { kind: 'coil', t: ['A1', 'A2'] },
    { kind: 'contact', t: ['a左上', 'a左下'], type: 'a', driver: 'coil', name: 'a左' },
    { kind: 'contact', t: ['b左上', 'b左下'], type: 'b', driver: 'coil', name: 'b左' },
    { kind: 'contact', t: ['a右上', 'a右下'], type: 'a', driver: 'coil', name: 'a右' },
    { kind: 'contact', t: ['b右上', 'b右下'], type: 'b', driver: 'coil', name: 'b右' },
  ],
  card: { w: 120, h: 120, pos: {
    R: [50, 20], S: [66, 20], T: [82, 20], U: [50, 100], V: [66, 100], W: [82, 100],
    A1: [108, 8], A2: [12, 112],
    'a左上': [12, 30], 'b左上': [12, 50], 'b左下': [12, 70], 'a左下': [12, 90],
    'a右上': [108, 30], 'b右上': [108, 50], 'b右下': [108, 70], 'a右下': [108, 90],
  } },
};

/**
 * 電磁接觸器，主接點由考生配線（第五題 MCB：直流煞車）：外觀、線圈、輔助接點同 MC，
 * 三個主接點（R-U、S-V、T-W）可接線並參與模擬——一個接變壓器電源側、兩個接整流器直流輸出到電動機。
 * 三個主接點彼此等效，用哪一個接哪一段都可以。
 */
const POLE = (id: string, x: number, y: number, sub: string): TerminalDef => ({ ...T(id, 'mainw', x, y, sub) });
export const MCP: DeviceDef = {
  ...MC,
  kind: 'MCP',
  terminals: [
    POLE('R', 38, 15, '1/L1'), POLE('S', 54, 15, '3/L2'), POLE('T', 70, 15, '5/L3'),
    POLE('U', 38, 81, '2/T1'), POLE('V', 54, 81, '4/T2'), POLE('W', 70, 81, '6/T3'),
    ...MC.terminals.filter(t => t.role !== 'main'),
  ],
  elements: [
    ...MC.elements,
    { kind: 'contact', t: ['R', 'U'], type: 'a', driver: 'coil', name: '主接點 1-2' },
    { kind: 'contact', t: ['S', 'V'], type: 'a', driver: 'coil', name: '主接點 3-4' },
    { kind: 'contact', t: ['T', 'W'], type: 'a', driver: 'coil', name: '主接點 5-6' },
  ],
};
