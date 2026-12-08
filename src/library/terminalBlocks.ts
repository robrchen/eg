import type { DeviceDef } from '../model/types';
import { M, T } from './_helpers';

/** TB1 3P 電源端子台：上方引入電源、下方引到 NFB 電源側（都已配妥）；控制電路接到這裡會被評審扣 */
export const TB1: DeviceDef = {
  kind: 'TB1', w: 92, h: 48,
  terminals: [
    { ...T('A', 'source', 22, 22, '電源', 'R'), phase: 'R' },
    { ...T('B', 'source', 46, 22, '電源', 'S'), phase: 'S' },
    { ...T('C', 'source', 70, 22, '電源', 'T'), phase: 'T' },
  ],
  elements: [],
  card: { w: 100, h: 40, pos: { A: [22, 20], B: [50, 20], C: [78, 20] } },
};

/**
 * TB2 8P 雙排（主電路已配妥）：上排接盤內主電路，下排引出到電動機 U V W X Y Z（Y-Δ 六條），
 * 第 7 格空、第 8 格為電動機外殼接地 G（下排已引到電動機，上排由考生接到 G 端子板）。端子座標取上排，下排由 panel 繪製。
 */
export const TB2: DeviceDef = {
  kind: 'TB2', w: 216, h: 40,
  terminals: ['U', 'V', 'W', 'X', 'Y', 'Z', '7', 'G'].map((n, i) => n === 'G' ? T(n, 'ground', 14 + i * 27, 10, '電動機外殼接地') : M(n, 14 + i * 27, 10)),
  elements: [],
};

/** 16P 雙排端子台（TB3 器具板 / TB4 操作面板）：每腳位兩顆螺絲，考生接線側 x=10、過門線側 x=30（已配妥，由 panel 繪製） */
export const TB16: DeviceDef = {
  kind: 'TB16', w: 40, h: 408,
  terminals: Array.from({ length: 16 }, (_, i) => T(String(i + 1), 'tb', 10, 14 + i * 25)),
  elements: [],
};

/**
 * 操作面板小端子台 4P（無編號，考場已把按鈕本體引接至此）。
 * 雙排：上排螺絲壓考場的引接線（已配妥、僅顯示），下排留給考生，由 panel 繪製。
 * 端子座標取下排；TB.1-2 為 b 接點、TB.3-4 為 a 接點，鏡射後的背面圖由左到右即講義的 a a b b。
 */
export const TBM4: DeviceDef = {
  kind: 'TBM4', w: 50, h: 22,
  terminals: [1, 2, 3, 4].map((n, i) => T(String(n), 'tb', 7 + i * 12, 16, undefined, '')),
  elements: [],
  card: { w: 100, h: 40, pos: { '1': [14, 20], '2': [38, 20], '3': [62, 20], '4': [86, 20] } },
};

/** 小端子台 3P 雙排（無編號；燈／蜂鳴器只引接兩側 1、3，中間一格為空位不顯示；TH-RY 引接 c b a） */
export const TBM3: DeviceDef = {
  kind: 'TBM3', w: 40, h: 22,
  terminals: [1, 2, 3].map((n, i) => T(String(n), 'tb', 8 + i * 12, 16, undefined, '')),
  elements: [],
  card: { w: 100, h: 40, pos: { '1': [20, 20], '2': [50, 20], '3': [80, 20] } },
};

/** 接地線端子板 G（銅排 5P，固定於控制箱）：電動機（TB2 的 G）等設備的接地線接到這裡，再從這裡接到檢定崗位的 E；線徑各題不同（題目的 groundMm2） */
export const GBAR: DeviceDef = {
  kind: 'GBAR', w: 54, h: 18,
  terminals: Array.from({ length: 5 }, (_, i) => T('G' + (i + 1), 'ground', 7 + i * 10, 9, undefined, 'G')),
  elements: [],
  card: { w: 100, h: 40, pos: Object.fromEntries(Array.from({ length: 5 }, (_, i) => ['G' + (i + 1), [12 + i * 19, 20]])) },
};

/** 接地極端子板 E（銅質 4P，固定於檢定崗位、控制箱外）：控制箱的 G 必須接到這裡 */
export const EBAR: DeviceDef = {
  kind: 'EBAR', w: 44, h: 18,
  terminals: Array.from({ length: 4 }, (_, i) => T('E' + (i + 1), 'ground', 7 + i * 10, 9, undefined, 'E')),
  elements: [],
  card: { w: 100, h: 40, pos: Object.fromEntries(Array.from({ length: 4 }, (_, i) => ['E' + (i + 1), [14 + i * 24, 20]])) },
};

/**
 * 8P 引接端子台（TB6：浮球開關與電極棒；TB7：液面控制器）：一側考場引接（已配妥、僅顯示），另一側考生接線。
 * 無編號，每格引接自哪個端子由引接線決定，滑鼠停留可看到（同 TBM）。
 */
export const TB8: DeviceDef = {
  kind: 'TB8', w: 98, h: 22,
  terminals: Array.from({ length: 8 }, (_, i) => T(String(i + 1), 'tb', 7 + i * 12, 16, undefined, '')),
  elements: [],
  card: { w: 100, h: 40, pos: Object.fromEntries(Array.from({ length: 8 }, (_, i) => [String(i + 1), [8 + i * 12, 20]])) },
};

/** 12P 引接端子台（第四題 TB5：61F-G2 的 11 條引線；腳距 10mm，其餘同 TB8） */
export const TB12: DeviceDef = {
  kind: 'TB12', w: 124, h: 22,
  terminals: Array.from({ length: 12 }, (_, i) => T(String(i + 1), 'tb', 7 + i * 10, 16, undefined, '')),
  elements: [],
  card: { w: 124, h: 40, pos: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [String(i + 1), [7 + i * 10, 20]])) },
};

/** 4P 主電路端子台（TB2／TB5：U V W 已配妥並引出到電動機）；G 為電動機外殼接地，上排由考生接到 G 端子板 */
export const TB4M: DeviceDef = {
  kind: 'TB4M', w: 100, h: 40,
  terminals: ['U', 'V', 'W', 'G'].map((n, i) => n === 'G' ? T(n, 'ground', 14 + i * 24, 10, '電動機外殼接地') : M(n, 14 + i * 24, 10)),
  elements: [],
};

/**
 * 4P 主電路端子台，上排 U V W 可由考生接線（第五題 TB2：直流煞車從這裡接進電動機），G 為電動機外殼接地（考生接到 G 端子板）。
 * U-W 之間掛一個「煞車繞組」元件：兩端接到直流 +／− 就算煞車中（主電路其餘部分不模擬）。
 */
export const TB4W: DeviceDef = {
  kind: 'TB4W', w: 100, h: 40,
  terminals: ['U', 'V', 'W', 'G'].map((n, i) => n === 'G'
    ? T(n, 'ground', 14 + i * 24, 10, '電動機外殼接地')
    : T(n, 'mainw', 14 + i * 24, 10, '電動機 ' + n)),
  elements: [{ kind: 'coil', t: ['U', 'W'], name: 'brake' }],
  card: { w: 100, h: 40, pos: { U: [14, 20], V: [38, 20], W: [62, 20], G: [86, 20] } },
};

/** 6P 引接端子台（第八題操作面板 TB9／TB10／TB12：切換開關與儀表的引線；其餘同 TBM4） */
export const TBM6: DeviceDef = {
  kind: 'TBM6', w: 74, h: 22,
  terminals: Array.from({ length: 6 }, (_, i) => T(String(i + 1), 'tb', 7 + i * 12, 16, undefined, '')),
  elements: [],
  card: { w: 100, h: 40, pos: Object.fromEntries(Array.from({ length: 6 }, (_, i) => [String(i + 1), [10 + i * 16, 20]])) },
};

/** 20P 引接端子台（第八題 TB5：瓦時計、乏時計的引線；TB7：D-F 與比壓器的引線） */
export const TB20: DeviceDef = {
  kind: 'TB20', w: 242, h: 22,
  terminals: Array.from({ length: 20 }, (_, i) => T(String(i + 1), 'tb', 7 + i * 12, 16, undefined, '')),
  elements: [],
  card: { w: 242, h: 40, pos: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [String(i + 1), [7 + i * 12, 20]])) },
};

/** 直立引接端子台的腳距與第一格 y */
export const TBV_PITCH = 14;
export const TBV_Y0 = 9;
/**
 * 10P 直立引接端子台（第八題 TB6：NFB 負載側 R S T、比流器二次側與外殼接地的引線）：
 * 左欄壓考場的引接線（僅顯示）、右欄朝線槽給考生。端子座標取右欄。
 */
export const TB10V: DeviceDef = {
  kind: 'TB10V', w: 22, h: TBV_Y0 * 2 + TBV_PITCH * 9,
  terminals: Array.from({ length: 10 }, (_, i) => T(String(i + 1), 'tb', 16, TBV_Y0 + i * TBV_PITCH, undefined, '')),
  elements: [],
  card: { w: 60, h: 160, pos: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [String(i + 1), [30, 12 + i * 15]])) },
};

/** 10P 過門線端子台（第八題 TB3／TB4；其餘同 TB16） */
export const TB10D: DeviceDef = {
  kind: 'TB10D', w: 40, h: 14 * 2 + 25 * 9,
  terminals: Array.from({ length: 10 }, (_, i) => T(String(i + 1), 'tb', 10, 14 + i * 25)),
  elements: [],
};

/**
 * 3P 主電路端子台，由考生配線（第八題 TB1：電源 → TB11 → NFB → TB1 都已配妥，主線路 8mm² 從這裡的下排接出去）。
 * 端子座標取下排；上排壓 NFB 負載側引過來的線（僅顯示，由外觀層畫）。
 */
export const TB3P: DeviceDef = {
  kind: 'TB3P', w: 92, h: 46,
  terminals: [
    { ...T('A', 'mainw', 22, 33, 'NFB 負載側', 'R'), phase: 'R' },
    { ...T('B', 'mainw', 46, 33, 'NFB 負載側', 'S'), phase: 'S' },
    { ...T('C', 'mainw', 70, 33, 'NFB 負載側', 'T'), phase: 'T' },
  ],
  elements: [],
  card: { w: 100, h: 40, pos: { A: [22, 20], B: [50, 20], C: [78, 20] } },
};

/**
 * 負載端子台 A B C G（第八題 TB2）：下排已引到模擬負載（10kVA，三相平衡），上排由考生接主線路；
 * G 為負載外殼接地，本題要由考生接到 G 端子板。負載本身由 engine/metering.ts 模擬。
 */
export const TBLD: DeviceDef = {
  kind: 'TBLD', w: 100, h: 40,
  terminals: [
    { ...T('A', 'mainw', 14, 10, '負載 A 相', 'A'), phase: 'R' },
    { ...T('B', 'mainw', 38, 10, '負載 B 相', 'B'), phase: 'S' },
    { ...T('C', 'mainw', 62, 10, '負載 C 相', 'C'), phase: 'T' },
    T('G', 'ground', 86, 10, '負載外殼接地'),
  ],
  elements: [],
  card: { w: 100, h: 40, pos: { A: [14, 20], B: [38, 20], C: [62, 20], G: [86, 20] } },
};
