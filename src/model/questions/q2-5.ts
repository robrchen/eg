import type { QuestionDef, TeacherStep, PassThrough } from '../types';
import { place } from '../../library';
import circuitImg from '../../assets/q2-5-circuit.png';
import layoutImg from '../../assets/q2-5-layout.png';
import { doorLinks, pbPreWired, lampPreWired, bzPreWired } from './common';
import { Q2_5_SCHEMATIC } from './q2-5.schematic';

/**
 * 第二站第五題：沖床機自動計數直流煞車控制電路
 * 器具位置依官方器具位置圖（500×700mm）的相對位置排列；第三排四只 8 腳底座＋TH-RY 比官方圖寬，
 * 所以直立線槽與 TB3 往右移了一些。引接方式依補習班講義實物圖：TH-RY 的 c b a 小 TB、計數器 8 條引線到 8P 小 TB、
 * LS 的 c a b 到 3P 小 TB、變壓器整流器（Tr＆REC）上接 TB6、下接 TB5。
 *
 * 這一題考生除了控制電路，還要配「直流煞車主電路」（3.5mm² 藍）與「變壓器電源側」（3.5mm² 黑），都走線槽：
 *   NFB/R → D-F1 → TB6 → 變壓器一次側 → TB6 → MCB 主接點 → NFB/T
 *   TB5(+) → MCB 主接點 → 電動機 U；電動機 W → D-F2 → MCB 主接點 → TB5(−)
 *
 * 動作要點（依控制電路圖）：
 * - 按 ON：MC 動作並自保（回路上串 X2 的 b、MCB 的 b），R 亮；MC 的 a 讓 X1 動作並自保（經 TR1 的限時 b 接點）。
 * - 沖頭每沖一次壓一下 LS：計數器 +12V 經 LS 接到 COUNT IN，計數加一。
 * - 計到設定值：計數器輸出接點閉合 → X2、TR2 得電；X2 的 b 切斷 MC → 停機。
 * - MC 一停，它的 b 接點閉合：X1 還自保著，所以 MCB、TR1 得電 → 變壓器整流器送直流進電動機 U-W（直流煞車），Y 亮。
 *   TR1 計時到（煞車時間）→ 限時 b 打開 → X1 復歸 → MCB、TR1 斷電，煞車結束。按 OFF 停機也一樣會煞車。
 * - TR2 計時到 → 限時 a 閉合，+12V 接到 RESET IN → 計數器歸零、輸出接點復歸 → X2、TR2 斷電，可以再按 ON。
 * - TH-RY 動作：切斷 MC（一樣會煞車）、BZ 響。
 */

const preWired: PassThrough[] = [
  ...pbPreWired(['ON', 'OFF']),
  ...lampPreWired(['R', 'Y']),
  ...bzPreWired(['BZ']),
  // TH-RY 輔助接點 c b a → 本體下方 3P 小 TB
  { a: 'THRY.c', b: 'THRY_TB.1' }, { a: 'THRY.b', b: 'THRY_TB.2' }, { a: 'THRY.a', b: 'THRY_TB.3' },
  // 變壓器整流器：一次側 → TB6（上方），直流輸出 → TB5（下方）；各用兩側兩格
  { a: 'REC.P1', b: 'TB6.1' }, { a: 'REC.P2', b: 'TB6.3' }, { a: 'REC.DC-', b: 'TB5.1' }, { a: 'REC.DC+', b: 'TB5.3' },
  // 計數器 8 條引線 → 8P 小 TB（+12V、COUNT IN、RESET IN、AC、AC、c、a、b）
  ...['V+', 'CNT', 'RST', 'AC1', 'AC2', 'c', 'a', 'b'].map((t, i) => ({ a: `CNT.${t}`, b: `CNT_TB.${i + 1}` })),
  // 限制開關 c a b → 3P 小 TB；操作面板是鏡射的背面，TB.3 放 c，畫出來由左到右就是講義的 c a b
  { a: 'LS.c', b: 'LS_TB.3' }, { a: 'LS.a', b: 'LS_TB.2' }, { a: 'LS.b', b: 'LS_TB.1' },
];
const passThrough: PassThrough[] = [...doorLinks, ...preWired];

/**
 * 參考接線（依控制電路圖編排；⊘n = 過門線 TB3.n ↔ TB4.n）。
 * 計數器引接 TB 格位：1 +12V　2 COUNT IN　3 RESET IN　4 AC　5 AC　6 c　7 a　8 b
 * 過門線分配：1 R相母線→OFF、BZ、計數器　2 T相母線→Y、計數器　3 Y　4 ON上　5 ON下　6 R　7 R回線　8 BZ→TH-RY a
 *            9 +12V　10 RESET　11 計數器輸出→X2、TR2
 */
const teacherSteps: TeacherStep[] = [
  { n: 1, text: 'NFB/R → D-F3', chain: 'NFB.A > DF3.上' },
  { n: 2, text: 'NFB/T → D-F4', chain: 'NFB.C > DF4.上' },
  { n: 3, text: 'D-F3 → MCB/a左 → MC/a右 → X1/1 → ⊘1 → OFF/b → BZ → 計數器 AC → 計數器 c', chain: 'DF3.下 > MCB.a左上 > MC.a右上 > X1.1 > ⊘1 > OFF_TB.1 > BZ_TB.1 > CNT_TB.4 > CNT_TB.6' },
  { n: 4, text: 'D-F4 → TH-RY/c → X1/7 → X2/7 → TR1/7 → TR2/7 → (MCB) → ⊘2 → Y → 計數器 AC', chain: 'DF4.下 > THRY_TB.1 > X1.7 > X2.7 > TR1.7 > TR2.7 > MCB.A2 > ⊘2 > Y_TB.3 > CNT_TB.5' },
  { n: 5, text: 'MCB/a左 → ⊘3 → Y', chain: 'MCB.a左下 > ⊘3 > Y_TB.1' },
  { n: 6, text: 'OFF/b → ON/a → ⊘4 → MC/a左（自保）', chain: 'OFF_TB.2 > ON_TB.3 > ⊘4 > MC.a左上' },
  { n: 7, text: 'ON/a → ⊘5 → MC/a左 → X2/1', chain: 'ON_TB.4 > ⊘5 > MC.a左下 > X2.1' },
  { n: 8, text: 'X2/3(b) → MCB/b左（互鎖）', chain: 'X2.3 > MCB.b左上' },
  { n: 9, text: 'MCB/b左 → (MC) → ⊘6 → R', chain: 'MCB.b左下 > MC.A1 > ⊘6 > R_TB.1' },
  { n: 10, text: '(MC) → TH-RY/b → ⊘7 → R', chain: 'MC.A2 > THRY_TB.2 > ⊘7 > R_TB.3' },
  { n: 11, text: 'BZ → ⊘8 → TH-RY/a', chain: 'BZ_TB.3 > ⊘8 > THRY_TB.3' },
  { n: 12, text: 'MC/a右 → X1/4(a) → TR1/8 → MC/b右', chain: 'MC.a右下 > X1.4 > TR1.8 > MC.b右上' },
  { n: 13, text: 'TR1/5(限時 b) → (X1)', chain: 'TR1.5 > X1.2' },
  { n: 14, text: 'MC/b右 → (MCB) → (TR1)', chain: 'MC.b右下 > MCB.A1 > TR1.2' },
  { n: 15, text: '直流控制：TR2/8 → ⊘9 → 計數器 +12V → LS/c', chain: 'TR2.8 > ⊘9 > CNT_TB.1 > LS_TB.3' },
  { n: 16, text: '直流控制：LS/a → 計數器 COUNT IN', chain: 'LS_TB.2 > CNT_TB.2' },
  { n: 17, text: '直流控制：TR2/6(限時 a) → ⊘10 → 計數器 RESET IN', chain: 'TR2.6 > ⊘10 > CNT_TB.3' },
  { n: 18, text: '計數器 a → ⊘11 → (X2) → (TR2)', chain: 'CNT_TB.7 > ⊘11 > X2.2 > TR2.2' },
  { n: 19, text: '變壓器電源側（3.5mm² 黑）：NFB/R → D-F1', chain: 'NFB.A > DF1.上' },
  { n: 20, text: '變壓器電源側（黑）：D-F1 → TB6', chain: 'DF1.下 > TB6.1' },
  { n: 21, text: '變壓器電源側（黑）：NFB/T → MCB 主接點', chain: 'NFB.C > MCB.R' },
  { n: 22, text: '變壓器電源側（黑）：MCB 主接點 → TB6', chain: 'MCB.U > TB6.3' },
  { n: 23, text: '直流煞車（3.5mm² 藍）：TB5(+) → MCB 主接點', chain: 'TB5.3 > MCB.S' },
  { n: 24, text: '直流煞車（藍）：MCB 主接點 → TB2/U', chain: 'MCB.V > TB2.U' },
  { n: 25, text: '直流煞車（藍）：TB5(−) → MCB 主接點', chain: 'TB5.1 > MCB.T' },
  { n: 26, text: '直流煞車（藍）：MCB 主接點 → D-F2', chain: 'MCB.W > DF2.上' },
  { n: 27, text: '直流煞車（藍）：D-F2 → TB2/W', chain: 'DF2.下 > TB2.W' },
  { n: 28, text: '電動機設備接地：TB2/G → G 端子板（2mm² 綠線）', chain: 'TB2.G > G_BAR.G1' },
  { n: 29, text: '控制箱設備接地：G 端子板 → E（2mm² 綠線）', chain: 'G_BAR.G2 > E.E1' },
];

const MC_SPEC = 'AC 220V 2.2kW (3HP), coil 220V, 3P, 輔助接點 2a2b';
const TR_SPEC = 'AC 220V, 0–30 sec, ON DELAY, 限時接點 1c, 附底座';

export const Q2_5: QuestionDef = {
  id: 'q2-5',
  title: '第二站第五題：沖床機自動計數直流煞車控制電路',
  minutes: 90,
  panels: {
    device: { name: '器具板', w: 500, h: 700 },
    operator: { name: '操作面板（開門・背面）', w: 500, h: 700, mirror: true, note: '門板打開後由內側配線，左右與正視圖相反' },
  },
  devices: [
    // 器具板 第一排：TB1、NFB、D-F1～D-F4
    place('TB1', 'TB1', 'device', 30, 33, { spec: '3P, 600V, 20A' }),
    place('NFB', 'NFB', 'device', 30, 105, { spec: '3P, 220V, 50AF, 20AT, IC 5kA' }),
    place('DF', 'DF1', 'device', 137, 113, { label: 'D-F1', desc: '變壓器電源側保險絲', wireClass: 'ac' }),
    place('DF', 'DF2', 'device', 195, 113, { label: 'D-F2', desc: '直流煞車主電路保險絲', spec: '500V, 10A, 含腳座', wireClass: 'dc' }),
    place('DF', 'DF3', 'device', 253, 113, { label: 'D-F3', desc: 'R 相控制電源保險絲' }),
    place('DF', 'DF4', 'device', 311, 113, { label: 'D-F4', desc: 'T 相控制電源保險絲' }),
    // 第二排：MC、MCB、TB6／Tr＆REC／TB5
    place('MC', 'MC', 'device', 27, 262, { desc: '運轉用（主電路已配妥）', spec: MC_SPEC }),
    place('MCP', 'MCB', 'device', 141, 262, { desc: '直流煞車用：三個主接點由考生配線', spec: MC_SPEC }),
    place('TBM3', 'TB6', 'device', 302, 254, { label: 'TB6（變壓器電源側）', wireClass: 'ac', flip: true }),
    place('TRREC', 'REC', 'device', 290, 288, { label: 'Tr＆REC', desc: '變壓器 220V/24V＋橋式整流器：煞車用直流電源' }),
    place('TBM3', 'TB5', 'device', 302, 350, { label: 'TB5（直流輸出）', wireClass: 'dc' }),
    // 第三排：TH-RY（下方引接小 TB）、X1、X2、TR1、TR2
    place('THRY', 'THRY', 'device', 27, 428, { label: 'TH-RY', desc: '過載時停機、BZ 響', spec: '10A, 可調型, 二加熱子' }),
    place('TBM3', 'THRY_TB', 'device', 65, 496, { label: 'TH-RY 引接TB' }),
    place('RY', 'X1', 'device', 126, 440, { desc: '記住「剛才在運轉」：MC 一停就讓 MCB 煞車' }),
    place('RY', 'X2', 'device', 197, 440, { desc: '計數到設定值時動作，b 接點切斷 MC' }),
    place('TR', 'TR1', 'device', 268, 440, { desc: '煞車時間：計時到就結束煞車', timerSec: 3, spec: TR_SPEC }),
    place('TR', 'TR2', 'device', 339, 440, { desc: '計數到之後延遲一下再把計數器歸零', timerSec: 2, spec: TR_SPEC }),
    place('TB16', 'TB3', 'device', 452, 145),
    // 底排：TB2（電動機，上排接直流煞車）、G
    place('TB4W', 'TB2', 'device', 27, 630, { desc: '3HP', wireClass: 'dc' }),
    place('GBAR', 'G_BAR', 'device', 400, 620, { label: 'G' }),
    place('EBAR', 'E', 'device', 410, 724, { label: 'E', desc: '檢定崗位接地極（控制箱外）' }),
    // 操作面板（正視圖座標）
    place('PL', 'R', 'operator', 60, 190, { color: '#e74c3c', desc: '運轉中' }),
    place('PL', 'Y', 'operator', 124, 190, { color: '#f1c40f', desc: '直流煞車中' }),
    place('BZ', 'BZ', 'operator', 188, 190, { color: '#95a5a6', desc: '過載時鳴響' }),
    place('CNT', 'CNT', 'operator', 258, 190, { label: 'COUNTER', desc: '每沖一次加一；計到設定值輸出接點閉合', preset: 3 }),
    place('PB', 'ON', 'operator', 86, 340, { color: '#2ecc71', desc: '起動' }),
    place('PB', 'OFF', 'operator', 174, 340, { color: '#e74c3c', desc: '停止（會煞車）' }),
    place('LS', 'LS', 'operator', 262, 345, { desc: '沖頭每沖一次壓一下' }),
    place('TB16', 'TB4', 'operator', 431, 125),
    // 考場引接小 TB（無編號）
    place('TBM3', 'R_TB', 'operator', 65, 246, { label: 'R 引接TB' }),
    place('TBM3', 'Y_TB', 'operator', 129, 246, { label: 'Y 引接TB' }),
    place('TBM3', 'BZ_TB', 'operator', 193, 246, { label: 'BZ 引接TB' }),
    place('TB8', 'CNT_TB', 'operator', 247, 246, { label: '計數器引接TB' }),
    place('TBM4', 'ON_TB', 'operator', 86, 396, { label: 'ON 引接TB' }),
    place('TBM4', 'OFF_TB', 'operator', 174, 396, { label: 'OFF 引接TB' }),
    place('TBM3', 'LS_TB', 'operator', 270, 396, { label: 'LS 引接TB' }),
  ],
  ducts: [
    { panel: 'device', x: 188, y: 26, w: 260, h: 36 },
    { panel: 'device', x: 412, y: 26, w: 36, h: 586 },
    { panel: 'device', x: 27, y: 206, w: 385, h: 36 },
    { panel: 'device', x: 27, y: 381, w: 385, h: 36 },
    { panel: 'device', x: 27, y: 576, w: 421, h: 36 },
    { panel: 'operator', x: 60, y: 282, w: 367, h: 34 },
    { panel: 'operator', x: 60, y: 432, w: 367, h: 36 },
    { panel: 'operator', x: 390, y: 150, w: 37, h: 318 },
  ],
  passThrough,
  timerDefaultSec: 5,
  teacherSteps,
  // 接地線線徑依官方材料表（應檢人檢定用材料的綠線與「設備接地線用」O 型壓接端子）
  groundMm2: { E: 2, TB2: 2 },
  mainSteps: [19, 20, 21, 22, 23, 24, 25, 26, 27],
  images: { circuit: circuitImg, layout: layoutImg },
  schematic: Q2_5_SCHEMATIC,
  scene: { kind: 'press', mc: 'MC', brake: 'MCB', motor: 'TB2', rec: 'REC', counter: 'CNT', ls: 'LS', thry: 'THRY' },
  scenarios: [
    {
      name: '投入 NFB：全部不動作',
      steps: [
        { do: 'nfb', on: true }, { do: 'wait', ms: 500 },
        { do: 'expect', note: '投入電源後燈都不亮、接觸器都不動作', state: { R: false, Y: false, BZ: false, MC: false, MCB: false, X1: false, X2: false, CNT: false, 'TB2.brake': false } },
      ],
    },
    {
      name: '按 ON 運轉；按 OFF 停機 → 直流煞車 → TR1 計時到煞車結束',
      steps: [
        { do: 'nfb', on: true }, { do: 'wait', ms: 300 },
        { do: 'press', device: 'ON', ms: 300 }, { do: 'wait', ms: 500 },
        { do: 'expect', note: '按 ON：MC 動作並自保、R 亮、X1 動作；還沒煞車', state: { MC: true, R: true, X1: true, MCB: false, Y: false, 'TB2.brake': false } },
        { do: 'press', device: 'OFF', ms: 300 }, { do: 'wait', ms: 500 },
        { do: 'expect', note: '按 OFF：MC 復歸，MCB、TR1 得電 → 整流器送直流進電動機（煞車中）、Y 亮', state: { MC: false, R: false, MCB: true, TR1: true, Y: true, X1: true, REC: true, 'TB2.brake': true } },
        { do: 'wait', ms: 3000 },
        { do: 'expect', note: 'TR1 計時到：X1 復歸 → MCB 斷電，煞車結束、Y 滅', state: { MCB: false, TR1: false, Y: false, X1: false, REC: false, 'TB2.brake': false } },
      ],
    },
    {
      name: '計數到設定值（3 次）→ 自動停機並煞車 → TR2 計時到計數器歸零',
      steps: [
        { do: 'nfb', on: true }, { do: 'wait', ms: 300 },
        { do: 'press', device: 'ON', ms: 300 }, { do: 'wait', ms: 300 },
        { do: 'press', device: 'LS', ms: 200 }, { do: 'wait', ms: 300 },
        { do: 'press', device: 'LS', ms: 200 }, { do: 'wait', ms: 300 },
        { do: 'expect', note: '沖了 2 次：還沒到設定值，繼續運轉', state: { MC: true, CNT: false, X2: false, MCB: false } },
        { do: 'press', device: 'LS', ms: 200 }, { do: 'wait', ms: 300 },
        { do: 'expect', note: '第 3 次：計數器輸出動作 → X2、TR2 得電 → MC 停、MCB 煞車、Y 亮', state: { CNT: true, X2: true, TR2: true, MC: false, R: false, MCB: true, Y: true, 'TB2.brake': true } },
        { do: 'wait', ms: 2300 },
        { do: 'expect', note: 'TR2 計時到：計數器歸零、輸出復歸 → X2、TR2 斷電（煞車還沒結束）', state: { CNT: false, X2: false, TR2: false, MCB: true } },
        { do: 'wait', ms: 1200 },
        { do: 'expect', note: 'TR1 計時到：煞車結束', state: { MCB: false, Y: false, X1: false, 'TB2.brake': false } },
        { do: 'press', device: 'ON', ms: 300 }, { do: 'wait', ms: 300 },
        { do: 'expect', note: '可以再按 ON 起動下一輪', state: { MC: true, R: true } },
      ],
    },
    {
      name: '煞車中按 ON 無效（MCB b 接點互鎖）',
      steps: [
        { do: 'nfb', on: true }, { do: 'wait', ms: 300 },
        { do: 'press', device: 'ON', ms: 300 }, { do: 'wait', ms: 300 },
        { do: 'press', device: 'OFF', ms: 300 }, { do: 'wait', ms: 300 },
        { do: 'press', device: 'ON', ms: 300 }, { do: 'wait', ms: 300 },
        { do: 'expect', note: '煞車中按 ON：MC 不會動作，繼續煞車', state: { MC: false, MCB: true, Y: true } },
      ],
    },
    {
      name: 'TH-RY 過載跳脫：停機並煞車、BZ 響；復歸後 BZ 停',
      steps: [
        { do: 'nfb', on: true }, { do: 'wait', ms: 300 },
        { do: 'press', device: 'ON', ms: 300 }, { do: 'wait', ms: 300 },
        { do: 'trip', device: 'THRY', on: true }, { do: 'wait', ms: 500 },
        { do: 'expect', note: 'TH-RY 跳脫：MC 復歸、R 滅、BZ 響，MCB 煞車', state: { MC: false, R: false, BZ: true, MCB: true, Y: true } },
        { do: 'trip', device: 'THRY', on: false }, { do: 'wait', ms: 500 },
        { do: 'expect', note: '復歸：BZ 停，不自行再起動', state: { BZ: false, MC: false } },
      ],
    },
  ],
};
