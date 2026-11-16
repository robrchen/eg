import type { DeviceDef } from '../model/types';
import { F } from './_helpers';

/**
 * 計數器（AC 220V、30CPS、外部復歸、控制接點 1c；裝在操作面板，8 條引線引接至 8P 小 TB）：
 * AC1-AC2 電源（電路圖的 AC 0V／220V）；V+ 送出 +12V 給外部接點用；
 * CNT（COUNT IN）每接到 +12V 一次計數加一；RST（RESET IN）接到 +12V 就歸零並讓輸出接點復歸；
 * 計到設定值時輸出接點動作：c-a 閉合、c-b 打開，保持到復歸為止。斷電歸零。
 * ※ 8 條引線在小 TB 上的順序、是否斷電記憶，各廠牌不同，考場以崗位上的參考圖為準。
 */
export const CNT: DeviceDef = {
  kind: 'CNT', w: 76, h: 50,
  terminals: [
    { ...F('V+', 'dc', 9, 8, '+12V 輸出（50mA）'), short: '+12V' },
    { ...F('CNT', 'common', 19, 8, 'COUNT IN 計數輸入'), short: 'CNT' },
    { ...F('RST', 'common', 29, 8, 'RESET IN 復歸輸入'), short: 'RST' },
    { ...F('AC1', 'power', 39, 8, '電源 AC 0V'), short: 'AC' },
    { ...F('AC2', 'power', 49, 8, '電源 AC 220V'), short: 'AC' },
    F('c', 'common', 58, 8, '輸出接點 共用'), F('a', 'a', 65, 8, '計到設定值時閉'), F('b', 'b', 72, 8, '計到設定值時開'),
  ],
  elements: [
    { kind: 'coil', t: ['AC1', 'AC2'] },
    { kind: 'contact', t: ['c', 'a'], type: 'a', driver: 'latch', name: 'c-a' },
    { kind: 'contact', t: ['c', 'b'], type: 'b', driver: 'latch', name: 'c-b' },
  ],
  card: { w: 110, h: 44, pos: Object.fromEntries(['V+', 'CNT', 'RST', 'AC1', 'AC2', 'c', 'a', 'b'].map((n, i) => [n, [9 + i * 13, 22]])) as Record<string, [number, number]> },
};

/**
 * 限制開關 LS（1a1b、柱塞型）：沖頭每沖一次壓下柱塞一次。c 共用、a（壓下時閉）、b（壓下時開），引接至 3P 小 TB（c a b）。
 * 通電測試：按住＝壓下、放開＝彈回（和按鈕一樣）。
 */
export const LS: DeviceDef = {
  kind: 'LS', w: 56, h: 40,
  terminals: [F('c', 'common', 14, 30, '共用'), F('a', 'a', 28, 30, '壓下時閉'), F('b', 'b', 42, 30, '壓下時開')],
  elements: [
    { kind: 'contact', t: ['c', 'a'], type: 'a', driver: 'press', name: 'c-a' },
    { kind: 'contact', t: ['c', 'b'], type: 'b', driver: 'press', name: 'c-b' },
  ],
  card: { w: 80, h: 44, pos: { c: [16, 22], a: [40, 22], b: [64, 22] } },
};

/**
 * 光電開關 PH（紅外線透過型，AC 220V，接點 1c；投光器＋受光器固定在箱外的配線板上）：
 * V1-V2 電源；有電而且光被遮住（有人經過）時動作：c-a 閉合、c-b 打開。G 為配線板接地。
 * 兩組的電源已並聯，連同接點、接地全部引接到控制箱 TB5。通電測試點一下切換「有人遮住／沒人」。
 */
export const PH: DeviceDef = {
  kind: 'PH', w: 64, h: 54,
  terminals: [
    F('c', 'common', 10, 6, '接點 共用'), F('a', 'a', 20, 6, '遮光時閉'), F('b', 'b', 30, 6, '遮光時開'),
    { ...F('V1', 'power', 40, 6, '電源 220V'), short: '220V' }, { ...F('V2', 'power', 49, 6, '電源 0V'), short: '0V' },
    F('G', 'ground', 58, 6, '配線板接地'),
  ],
  elements: [
    { kind: 'coil', t: ['V1', 'V2'] },
    { kind: 'contact', t: ['c', 'a'], type: 'a', driver: 'coil', name: 'c-a' },
    { kind: 'contact', t: ['c', 'b'], type: 'b', driver: 'coil', name: 'c-b' },
  ],
  card: { w: 110, h: 44, pos: { c: [12, 22], a: [30, 22], b: [48, 22], V1: [68, 22], V2: [84, 22], G: [100, 22] } },
};
