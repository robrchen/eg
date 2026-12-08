import type { DeviceDef, TerminalDef } from '../model/types';
import { T } from './_helpers';

/**
 * 第八題（瓦時、乏時、功因、電壓、電流監視盤）的器具：比壓器、比流器、各種電表與切換開關。
 * 本體端子都由考場引接到端子台（TB5～TB12），考生在端子台上接線；讀值由 engine/metering.ts 依實際接線算出。
 * 有極性的線圈（polar）兩端不能對調：接反了瓦時計會逆轉、功因計會指錯邊。
 */

/** 器具本體端子（已引接到端子台，考生不直接接）：id 與顯示標示分開 */
const L = (id: string, label: string, role: TerminalDef['role'], x: number, y: number, sub: string, extra: Partial<TerminalDef> = {}): TerminalDef =>
  ({ id, label, sub, role, x, y, wireable: false, ...extra });

/**
 * 比壓器 PT 1φ 220/110V 100VA：一次側 U（220V，＋）、V（0V，−），二次側 u（110V，＋）、v（0V，−），同名端同極性。
 * 兩只接成 V-V：PT1 一次側跨 R-S、PT2 跨 S-T；二次側 P1＝PT1 的 u、P2＝PT1 的 v＋PT2 的 u（要接地）、P3＝PT2 的 v。
 */
export const PT: DeviceDef = {
  kind: 'PT', w: 64, h: 62,
  terminals: [
    L('U', '220V', 'pt', 9, 7, '一次側 220V（＋）'), L('V', '0V', 'pt', 21, 7, '一次側 0V（−）'),
    L('u', '110V', 'pt', 43, 7, '二次側 110V（＋）', { groundable: true }), L('v', '0V', 'pt', 55, 7, '二次側 0V（−）', { groundable: true }),
    L('G', 'G', 'ground', 32, 56, '外殼接地'),
  ],
  elements: [
    { kind: 'coil', t: ['U', 'V'], polar: true },
    { kind: 'coil', t: ['u', 'v'], name: 'sec', polar: true },
  ],
  card: { w: 120, h: 70, pos: { U: [16, 16], V: [44, 16], u: [76, 16], v: [104, 16], G: [60, 54] } },
};

/**
 * 比流器 CT 50/5A 15VA（貫穿式）：主線路由 K（電源側）穿進、L（負載側）穿出；二次側 k、ℓ 與外殼接地引接到 TB6。
 * 一次電流由 K 流向 L 時，二次電流由 k 流出、經儀表回到 ℓ。二次側不可開路，ℓ 側要接地。
 */
export const CT: DeviceDef = {
  kind: 'CT', w: 76, h: 50,
  terminals: [
    T('K', 'mainw', 38, 7, '一次側（電源側）：主線路由這裡穿入'), T('L', 'mainw', 38, 43, '一次側（負載側）：主線路由這裡穿出'),
    L('k', 'k', 'ct', 69, 13, '二次側 k', { groundable: true }), L('l', 'ℓ', 'ct', 69, 25, '二次側 ℓ', { groundable: true }),
    L('G', 'G', 'ground', 69, 37, '外殼接地'),
  ],
  elements: [
    { kind: 'link', t: ['K', 'L'], polar: true },
    { kind: 'coil', t: ['k', 'l'], name: 'sec', polar: true },
  ],
  card: { w: 120, h: 70, pos: { K: [30, 14], L: [30, 56], k: [96, 14], l: [96, 35], G: [96, 56] } },
};

/** 瓦時計／乏時計的端子：電壓 P1 P2 P3，電流 1S 1L（R 相）、3S 3L（T 相） */
const WH_TERMS = (): TerminalDef[] => [
  L('P1', 'P1', 'pt', 12, 74, '電壓 P1（R 相）'), L('P2', 'P2', 'pt', 24, 74, '電壓 P2（S 相，接地）'), L('P3', 'P3', 'pt', 36, 74, '電壓 P3（T 相）'),
  L('1S', '1S', 'ct', 48, 74, 'R 相電流進（CT 的 k 側）'), L('1L', '1L', 'ct', 60, 74, 'R 相電流出'),
  L('3S', '3S', 'ct', 72, 74, 'T 相電流進（CT 的 k 側）'), L('3L', '3L', 'ct', 84, 74, 'T 相電流出'),
];
const WH_ELEMS = (): DeviceDef['elements'] => [
  { kind: 'coil', t: ['P1', 'P2'], name: 'V12', polar: true },
  { kind: 'coil', t: ['P3', 'P2'], name: 'V32', polar: true },
  { kind: 'coil', t: ['1S', '1L'], name: 'I1', polar: true },
  { kind: 'coil', t: ['3S', '3L'], name: 'I3', polar: true },
];
const WH_CARD = { w: 150, h: 60, pos: { P1: [12, 30], P2: [33, 30], P3: [54, 30], '1S': [75, 30], '1L': [96, 30], '3S': [117, 30], '3L': [138, 30] } as Record<string, [number, number]> };

/** 瓦時計 3φ3W 110V 5A（二元件）：P1-P2 配 1S-1L、P3-P2 配 3S-3L */
export const WH: DeviceDef = { kind: 'WH', w: 96, h: 80, terminals: WH_TERMS(), elements: WH_ELEMS(), card: WH_CARD };
/** 乏時計 3φ3W 110V 5A：外部接法與瓦時計相同，內部移相 90° 量無效電力 */
export const VARH: DeviceDef = { kind: 'VARH', w: 96, h: 80, terminals: WH_TERMS(), elements: WH_ELEMS(), card: WH_CARD };

/** 功因計 3φ3W 110V 5A（平衡式）：電流取 R 相（1S-1L），電壓取 P2-P3（S-T 線電壓，與 R 相電壓差 90°） */
export const PFM: DeviceDef = {
  kind: 'PFM', w: 70, h: 70,
  terminals: [
    L('1S', '1S', 'ct', 14, 64, 'R 相電流進'), L('1L', '1L', 'ct', 28, 64, 'R 相電流出'),
    L('P2', 'P2', 'pt', 42, 64, '電壓 P2（S 相）'), L('P3', 'P3', 'pt', 56, 64, '電壓 P3（T 相）'),
  ],
  elements: [
    { kind: 'coil', t: ['P2', 'P3'], name: 'V23', polar: true },
    { kind: 'coil', t: ['1S', '1L'], name: 'I1', polar: true },
  ],
  card: { w: 120, h: 60, pos: { '1S': [18, 30], '1L': [46, 30], P2: [74, 30], P3: [102, 30] } },
};

/** 伏特計（線圈 150V、刻度 0–300V：配 220/110V 比壓器直接讀一次側電壓）；兩端無極性 */
export const VM: DeviceDef = {
  kind: 'VM', w: 70, h: 70,
  terminals: [L('V1', 'V1', 'pt', 26, 64, '伏特計'), L('V2', 'V2', 'pt', 44, 64, '伏特計')],
  elements: [{ kind: 'coil', t: ['V1', 'V2'] }],
  card: { w: 100, h: 60, pos: { V1: [30, 30], V2: [70, 30] } },
};

/** 安培計（AC 0–5A、刻度 0–50A：配 50/5A 比流器直接讀一次側電流）；兩端無極性 */
export const AM: DeviceDef = {
  kind: 'AM', w: 70, h: 70,
  terminals: [L('A1', 'A1', 'ct', 26, 64, '安培計'), L('A2', 'A2', 'ct', 44, 64, '安培計')],
  elements: [{ kind: 'coil', t: ['A1', 'A2'] }],
  card: { w: 100, h: 60, pos: { A1: [30, 30], A2: [70, 30] } },
};

/** 切換開關檔位名稱（0＝OFF） */
export const SEL_POS: Record<'VS' | 'AS', string[]> = { VS: ['OFF', 'RS', 'ST', 'TR'], AS: ['OFF', 'R', 'S', 'T'] };

/**
 * 伏特計用切換開關 VS（3φ3W）：R S T 接 P1 P2 P3，V1 V2 接伏特計。
 * RS：R→V1、S→V2；ST：S→V1、T→V2；TR：T→V1、R→V2；OFF 全斷。考場的接點以實物為準，要自己用三用電表量。
 */
export const VS: DeviceDef = {
  kind: 'VS', w: 76, h: 76,
  terminals: [
    L('R', 'R', 'pt', 14, 70, '電壓 R（P1）'), L('S', 'S', 'pt', 26, 70, '電壓 S（P2）'), L('T', 'T', 'pt', 38, 70, '電壓 T（P3）'),
    L('V1', 'V1', 'pt', 50, 70, '往伏特計'), L('V2', 'V2', 'pt', 62, 70, '往伏特計'),
  ],
  elements: [
    { kind: 'contact', t: ['R', 'V1'], type: 'a', driver: 'sel', name: 'R-V1', pos: [1] },
    { kind: 'contact', t: ['S', 'V2'], type: 'a', driver: 'sel', name: 'S-V2', pos: [1] },
    { kind: 'contact', t: ['S', 'V1'], type: 'a', driver: 'sel', name: 'S-V1', pos: [2] },
    { kind: 'contact', t: ['T', 'V2'], type: 'a', driver: 'sel', name: 'T-V2', pos: [2] },
    { kind: 'contact', t: ['T', 'V1'], type: 'a', driver: 'sel', name: 'T-V1', pos: [3] },
    { kind: 'contact', t: ['R', 'V2'], type: 'a', driver: 'sel', name: 'R-V2', pos: [3] },
  ],
  card: { w: 130, h: 60, pos: { R: [15, 30], S: [40, 30], T: [65, 30], V1: [90, 30], V2: [115, 30] } },
};

/**
 * 安培計用切換開關 AS（3φ3W，短路型）：R、T 接兩只比流器的電流（經各電表後），A1 接安培計、A2 為共同回線。
 * 沒被選到的那一相直接短接到共同回線，比流器二次側永遠不會開路：
 * R：R→A1、T→A2；S：R、T 都→A1（兩相電流相加＝S 相）；T：T→A1、R→A2；OFF：R、T 都→A2。
 */
export const AS: DeviceDef = {
  kind: 'AS', w: 76, h: 76,
  terminals: [
    L('R', 'R', 'ct', 17, 70, 'R 相電流（來自功因計 1L）'), L('T', 'T', 'ct', 31, 70, 'T 相電流（來自乏時計 3L）'),
    L('A1', 'A1', 'ct', 45, 70, '往安培計'), L('A2', 'A2', 'ct', 59, 70, '共同回線（安培計另一端、CT 的 ℓ）'),
  ],
  elements: [
    { kind: 'contact', t: ['R', 'A1'], type: 'a', driver: 'sel', name: 'R-A1', pos: [1, 2] },
    { kind: 'contact', t: ['T', 'A1'], type: 'a', driver: 'sel', name: 'T-A1', pos: [2, 3] },
    { kind: 'contact', t: ['R', 'A2'], type: 'a', driver: 'sel', name: 'R-A2', pos: [0, 3] },
    { kind: 'contact', t: ['T', 'A2'], type: 'a', driver: 'sel', name: 'T-A2', pos: [0, 1] },
  ],
  card: { w: 120, h: 60, pos: { R: [18, 30], T: [46, 30], A1: [74, 30], A2: [102, 30] } },
};

/** 栓型保險絲 D-F，上下端子已由考場引接到端子台（第八題 PT 一次側，引接至 TB7） */
export const DFL: DeviceDef = {
  kind: 'DFL', w: 40, h: 50, shape: 'circle',
  terminals: [L('上', '上', 'fuse', 20, 8, 'D-F 電源側'), L('下', '下', 'fuse', 20, 42, 'D-F 負載側')],
  elements: [{ kind: 'link', t: ['上', '下'], fuse: true }],
  card: { w: 60, h: 70, pos: { '上': [30, 14], '下': [30, 56] } },
};
