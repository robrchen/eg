import type { DeviceDef, TerminalDef } from '../model/types';
import { T } from './_helpers';

/**
 * 16P 引接端子台（有編號）：第七題控制箱的 TB1、ATS 盤的 TB2。
 * ATS 盤的器具都由考場配妥、引到盤內 TB2，再經 PVC 導線管拉到控制箱 TB1，並由檢定場逐條編號；
 * 考生只在 TB1 上排接線。編號順序依補習班講義實物圖（由左到右）；16 格裡哪兩格空著以考場為準。
 */
const SLOTS: ([string, string, string] | null)[] = [
  ['A', 'A', '發電機起動回路：來自備用電源 A 相（經 ATS 盤的 D-F）'],
  ['C', 'C', '發電機起動回路：經發電機模擬指示燈 Y2 回到備用電源 C 相'],
  null,
  ['A1', 'A1', '常用電源 A 相（NFB1 負載側）'],
  ['C1', 'C1', '常用電源 C 相（NFB1 負載側）'],
  ['LSAc', 'LSA-c', 'ATS 常用側限制開關 LSA 共用點'],
  ['LSAa', 'LSA-a', 'LSA a 接點：ATS 切到常用側時閉合'],
  ['LSAb', 'LSA-b', 'LSA b 接點：ATS 不在常用側時閉合'],
  ['TM1', 'TM1', 'ATS 切換馬達 TM'],
  ['TM2', 'TM2', 'ATS 切換馬達 TM'],
  ['LSBc', 'LSB-c', 'ATS 備用側限制開關 LSB 共用點'],
  ['LSBa', 'LSB-a', 'LSB a 接點：ATS 切到備用側時閉合'],
  ['LSBb', 'LSB-b', 'LSB b 接點：ATS 不在備用側時閉合'],
  null,
  ['A2', 'A2', '備用電源 A 相（NFB2 負載側）'],
  ['C2', 'C2', '備用電源 C 相（NFB2 負載側）'],
];
export const TBL_PITCH = 16;
/** 第 i 格（0 起算）的 x */
export const tblX = (i: number) => 13 + i * TBL_PITCH;
/** 16 格裡空著的那幾格（畫圖用） */
export const TBL_BLANKS = SLOTS.map((s, i) => (s ? -1 : i)).filter(i => i >= 0);

export const TBL: DeviceDef = {
  kind: 'TBL', w: 13 * 2 + TBL_PITCH * 15, h: 40,
  terminals: SLOTS.flatMap((s, i) => (s ? [T(s[0], 'tb', tblX(i), 10, s[2], s[1])] : [])),
  elements: [],
  card: { w: 266, h: 40, pos: Object.fromEntries(SLOTS.flatMap((s, i) => (s ? [[s[0], [tblX(i), 20]]] : []))) },
};

const F = (id: string, label: string, role: TerminalDef['role'], x: number, sub: string): TerminalDef =>
  ({ id, label, sub, role, x, y: 125, wireable: false });

/**
 * 自動切換開關 ATS（3P 600V 100A，附電氣及機械連鎖、手動操作桿）：
 * 切換馬達 TM（TM1-TM2）得電就帶動機構往另一側轉；兩只限制開關 LSA／LSB 各 1c，
 * 機構停在常用側（A）時 LSA 動作、停在備用側（B）時 LSB 動作——控制電路拿 b 接點讓馬達轉、拿 a 接點點指示燈。
 * 主接點（常用側／備用側 → 負載）不接負載，只在場景裡示意。引線都已配到 ATS 盤的 TB2。
 */
export const ATS: DeviceDef = {
  kind: 'ATS', w: 350, h: 150,
  terminals: [
    F('LSAc', 'LSA-c', 'common', 40, '常用側限制開關 共用'), F('LSAb', 'LSA-b', 'b', 58, '不在常用側時閉合'), F('LSAa', 'LSA-a', 'a', 76, '在常用側時閉合'),
    F('TM1', 'TM1', 'coil', 157, '切換馬達'), F('TM2', 'TM2', 'coil', 193, '切換馬達'),
    F('LSBb', 'LSB-b', 'b', 274, '不在備用側時閉合'), F('LSBa', 'LSB-a', 'a', 292, '在備用側時閉合'), F('LSBc', 'LSB-c', 'common', 310, '備用側限制開關 共用'),
  ],
  elements: [
    { kind: 'coil', t: ['TM1', 'TM2'] },
    { kind: 'contact', t: ['LSAc', 'LSAa'], type: 'a', driver: 'atsA', name: 'LSA a' },
    { kind: 'contact', t: ['LSAc', 'LSAb'], type: 'b', driver: 'atsA', name: 'LSA b' },
    { kind: 'contact', t: ['LSBc', 'LSBa'], type: 'a', driver: 'atsB', name: 'LSB a' },
    { kind: 'contact', t: ['LSBc', 'LSBb'], type: 'b', driver: 'atsB', name: 'LSB b' },
  ],
  card: { w: 180, h: 60, pos: { LSAc: [14, 30], LSAb: [34, 30], LSAa: [54, 30], TM1: [80, 30], TM2: [100, 30], LSBb: [126, 30], LSBa: [146, 30], LSBc: [166, 30] } },
};
