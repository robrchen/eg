import type { QuestionDef, TeacherStep, PassThrough } from '../types';
import { place } from '../../library';
import circuitImg from '../../assets/q2-6-circuit.png';
import layoutImg from '../../assets/q2-6-layout.png';
import { doorLinks, pbPreWired, lampPreWired } from './common';
import { Q2_6_SCHEMATIC } from './q2-6.schematic';

/**
 * 第二站第六題：大門控制電路（自動門）
 * 器具位置依官方器具位置圖（500×700mm）的相對位置排列；器具照實物大小，所以兩只 D-F 改成上下排、
 * 直立線槽與 TB3 往右移了一些。引接方式依補習班講義實物圖：TH-RY 的 c b a 小 TB、LS1／LS2 的 c a b 小 TB、
 * EMS 的 4P 小 TB、光電開關的接點／電源／接地到 TB5。
 *
 * 電源是單相 220V（NFB 2P），主電路（MCF／MCR 可逆 → TH-RY → 電動機）已配妥。
 *
 * 動作要點（依控制電路圖）：
 * - 控制電源 R 相經 D-F、EMS（b 接點）；S 相經 D-F、TH-RY（b 接點）。光電開關的電源接在 EMS 之前，按 EMS 不會斷光電開關。
 * - PH1（門外）遮光 → X3 動作；PH2（門內）遮光 → X4 動作。
 * - 開門：X3 或 X4 的 a 接點 → MCF 動作並自保（串 LS1 的 b、MCR 的 b），R1 亮；門開到底壓到 LS1 → MCF 停。
 * - LS1 壓下（門全開）→ TR5 開始計時；計時到 → MCR 動作並自保（串 LS2 的 b、X3 的 b、X4 的 b、MCF 的 b），R2 亮，門關到底壓到 LS2 → MCR 停。
 *   關門途中有人（X3 或 X4 動作）→ b 接點切斷 MCR，a 接點讓 MCF 再把門打開。
 * - 歡迎光臨 Y1：X3 動作 → TR1 得電並由自己的瞬時接點自保（經 TR3 的限時 b）；TR1 計時中 Y1 亮（經 X2 的 b）；
 *   TR1 計時到 → Y1 滅、X1 動作 → TR3 開始計時；TR3 計時到 → 解除 TR1 自保，X1 復歸。
 *   X1 動作期間它的 b 接點擋住 Y2，所以進門的人走到門內擋到 PH2 時不會亮「謝謝光臨」。
 * - 謝謝光臨 Y2：對稱——X4 → TR2（自保經 TR4 限時 b）→ Y2 亮（經 X1 的 b）→ X2 → TR4。
 */

const preWired: PassThrough[] = [
  ...pbPreWired(['EMS']),
  ...lampPreWired(['Y1', 'R1', 'R2', 'Y2']),
  // TH-RY 輔助接點 c b a → 本體下方 3P 小 TB
  { a: 'THRY.c', b: 'THRY_TB.1' }, { a: 'THRY.b', b: 'THRY_TB.2' }, { a: 'THRY.a', b: 'THRY_TB.3' },
  // 限制開關 c a b → 3P 小 TB（鏡射後由左到右為 c a b）
  ...['LS1', 'LS2'].flatMap(id => [{ a: `${id}.c`, b: `${id}_TB.3` }, { a: `${id}.a`, b: `${id}_TB.2` }, { a: `${id}.b`, b: `${id}_TB.1` }]),
  // 光電開關 → TB5：PH1 c a b（1～3）、PH2 c a b（5～7）、電源 220V／0V（9、10，兩組並聯）、配線板接地（12）
  { a: 'PH1.c', b: 'TB5.1' }, { a: 'PH1.a', b: 'TB5.2' }, { a: 'PH1.b', b: 'TB5.3' },
  { a: 'PH2.c', b: 'TB5.5' }, { a: 'PH2.a', b: 'TB5.6' }, { a: 'PH2.b', b: 'TB5.7' },
  { a: 'PH1.V1', b: 'TB5.9' }, { a: 'PH2.V1', b: 'TB5.9' }, { a: 'PH1.V2', b: 'TB5.10' }, { a: 'PH2.V2', b: 'TB5.10' },
  { a: 'PH1.G', b: 'TB5.12' }, { a: 'PH2.G', b: 'TB5.12' },
];
const passThrough: PassThrough[] = [...doorLinks, ...preWired];

/**
 * 參考接線（依控制電路圖編排；⊘n = 過門線 TB3.n ↔ TB4.n）。
 * 輔助電驛 X1／X2（8 腳）：2-7 線圈、1-4 a、8-6 b；X3／X4（11 腳）：2-10 線圈、1-3 a、6-7 a、11-8 b。
 * 限時電驛：2-7 電源、8-5 限時 b、8-6 限時 a、1-3 瞬時 a。
 * 過門線分配：1 D-F→EMS　2 EMS 後母線　3 S 相母線→燈　4 Y1　5 Y2　6 LS1 b　7 R1　8 LS1 a　9 LS2 b　10 R2
 */
const teacherSteps: TeacherStep[] = [
  { n: 1, text: 'NFB/R → D-F', chain: 'NFB.A > DF1.上' },
  { n: 2, text: 'NFB/S → D-F', chain: 'NFB.B > DF2.上' },
  { n: 3, text: 'TB5/光電電源 220V → D-F(R) → ⊘1 → EMS/b', chain: 'TB5.9 > DF1.下 > ⊘1 > EMS_TB.1' },
  { n: 4, text: 'LS2/c → LS1/c → EMS/b → ⊘2 → X1/1 → TR3/8 → X2/1 → TR4/8 → X3/1 → X4/1 → TB5/PH1 c → TB5/PH2 c', chain: 'LS2_TB.3 > LS1_TB.3 > EMS_TB.2 > ⊘2 > X1.1 > TR3.8 > X2.1 > TR4.8 > X3.1 > X4.1 > TB5.1 > TB5.5' },
  { n: 5, text: 'D-F(S) → TH-RY/c', chain: 'DF2.下 > THRY_TB.1' },
  { n: 6, text: 'TH-RY/b → TR4/7 → X3/10 → X4/10 → TR5/7 → TB5/光電電源 0V', chain: 'THRY_TB.2 > TR4.7 > X3.10 > X4.10 > TR5.7 > TB5.10' },
  { n: 7, text: 'TH-RY/b → (MCF) → (MCR) → X2/7 → TR2/7 → X1/7 → TR1/7 → TR3/7 → ⊘3 → Y1 → R1 → R2 → Y2', chain: 'THRY_TB.2 > MCF.A2 > MCR.A2 > X2.7 > TR2.7 > X1.7 > TR1.7 > TR3.7 > ⊘3 > Y1_TB.3 > R1_TB.3 > R2_TB.3 > Y2_TB.3' },
  { n: 8, text: 'X3/3(a) → TR1/3(瞬時) → TR1/8 → (TR1)', chain: 'X3.3 > TR1.3 > TR1.8 > TR1.2' },
  { n: 9, text: 'TR3/5(限時 b) → TR1/1(瞬時，自保)', chain: 'TR3.5 > TR1.1' },
  { n: 10, text: 'TR1/6(限時 a) → (X1)', chain: 'TR1.6 > X1.2' },
  { n: 11, text: 'TR1/5(限時 b) → X2/8', chain: 'TR1.5 > X2.8' },
  { n: 12, text: 'X2/6(b) → ⊘4 → Y1', chain: 'X2.6 > ⊘4 > Y1_TB.1' },
  { n: 13, text: 'X1/4(a) → (TR3)', chain: 'X1.4 > TR3.2' },
  { n: 14, text: 'X4/3(a) → TR2/3(瞬時) → TR2/8 → (TR2)', chain: 'X4.3 > TR2.3 > TR2.8 > TR2.2' },
  { n: 15, text: 'TR4/5(限時 b) → TR2/1(瞬時，自保)', chain: 'TR4.5 > TR2.1' },
  { n: 16, text: 'TR2/6(限時 a) → (X2)', chain: 'TR2.6 > X2.2' },
  { n: 17, text: 'TR2/5(限時 b) → X1/8', chain: 'TR2.5 > X1.8' },
  { n: 18, text: 'X1/6(b) → ⊘5 → Y2', chain: 'X1.6 > ⊘5 > Y2_TB.1' },
  { n: 19, text: 'X2/4(a) → (TR4)', chain: 'X2.4 > TR4.2' },
  { n: 20, text: 'TB5/PH1 a → (X3)', chain: 'TB5.2 > X3.2' },
  { n: 21, text: 'TB5/PH2 a → (X4)', chain: 'TB5.6 > X4.2' },
  { n: 22, text: 'LS1/b → ⊘6 → MCF/a左 → X3/6 → X4/6', chain: 'LS1_TB.1 > ⊘6 > MCF.a左上 > X3.6 > X4.6' },
  { n: 23, text: 'X4/7(a) → X3/7(a) → MCF/a左（自保）→ MCR/b左（互鎖）', chain: 'X4.7 > X3.7 > MCF.a左下 > MCR.b左上' },
  { n: 24, text: 'MCR/b左 → (MCF) → ⊘7 → R1', chain: 'MCR.b左下 > MCF.A1 > ⊘7 > R1_TB.1' },
  { n: 25, text: 'LS1/a → ⊘8 → (TR5)', chain: 'LS1_TB.2 > ⊘8 > TR5.2' },
  { n: 26, text: 'LS2/b → ⊘9 → MCR/a左 → TR5/8', chain: 'LS2_TB.1 > ⊘9 > MCR.a左上 > TR5.8' },
  { n: 27, text: 'TR5/6(限時 a) → MCR/a左（自保）→ X3/11', chain: 'TR5.6 > MCR.a左下 > X3.11' },
  { n: 28, text: 'X3/8(b) → X4/11', chain: 'X3.8 > X4.11' },
  { n: 29, text: 'X4/8(b) → MCF/b左（互鎖）', chain: 'X4.8 > MCF.b左上' },
  { n: 30, text: 'MCF/b左 → (MCR) → ⊘10 → R2', chain: 'MCF.b左下 > MCR.A1 > ⊘10 > R2_TB.1' },
  { n: 31, text: '光電開關配線板接地：TB5/G → G 端子板（2mm² 綠線）', chain: 'TB5.12 > G_BAR.G1' },
  { n: 32, text: '電動機設備接地：TB2/G → G 端子板（2mm² 綠線）', chain: 'TB2.G > G_BAR.G2' },
  { n: 33, text: '控制箱設備接地：G 端子板 → E（2mm² 綠線）', chain: 'G_BAR.G3 > E.E2' },
];

const MC_SPEC = 'AC 1φ 220V 2.2kW (3HP), coil 220V, 3P, 輔助接點 2a2b；可逆式、機械互鎖';

export const Q2_6: QuestionDef = {
  id: 'q2-6',
  title: '第二站第六題：大門控制電路',
  minutes: 90,
  panels: {
    device: { name: '器具板', w: 500, h: 700 },
    operator: { name: '操作面板（開門・背面）', w: 500, h: 700, mirror: true, note: '門板打開後由內側配線，左右與正視圖相反' },
  },
  devices: [
    // 器具板 第一排：TB1、NFB（2P）、D-F×2（上下排）、X1、TR1、TR3
    place('TB1', 'TB1', 'device', 30, 33, { desc: '單相 220V，只用 R、S 兩格', spec: '3P, 600V, 20A' }),
    place('NFB2', 'NFB', 'device', 30, 105),
    place('DF', 'DF1', 'device', 126, 66, { label: 'D-F', desc: 'R 相控制電源保險絲' }),
    place('DF', 'DF2', 'device', 126, 122, { label: 'D-F', desc: 'S 相控制電源保險絲' }),
    place('RY', 'X1', 'device', 176, 113, { desc: '進門：擋住「謝謝光臨」，並起動 TR3' }),
    place('TRI', 'TR1', 'device', 249, 113, { desc: '歡迎光臨亮多久', timerSec: 1.5 }),
    place('TRI', 'TR3', 'device', 322, 113, { desc: '進門這一段保持多久後解除', timerSec: 2.5 }),
    // 第二排：MCF、MCR、X2、TR2
    place('MC', 'MCF', 'device', 27, 262, { desc: '開門（主電路已配妥）', spec: MC_SPEC }),
    place('MC', 'MCR', 'device', 141, 262, { desc: '關門（主電路已配妥）', spec: MC_SPEC }),
    place('RY', 'X2', 'device', 256, 276, { desc: '出門：擋住「歡迎光臨」，並起動 TR4' }),
    place('TRI', 'TR2', 'device', 330, 276, { desc: '謝謝光臨亮多久', timerSec: 1.5 }),
    // 第三排：TH-RY（下方引接小 TB）、TR4、X3、X4、TR5
    place('THRY', 'THRY', 'device', 27, 428, { label: 'TH-RY', desc: '過載時切斷整個控制電源', spec: '6.8A, 可調式, 二加熱子' }),
    place('TBM3', 'THRY_TB', 'device', 65, 496, { label: 'TH-RY 引接TB' }),
    place('TRI', 'TR4', 'device', 128, 440, { desc: '出門這一段保持多久後解除', timerSec: 2.5 }),
    place('RY3', 'X3', 'device', 200, 438, { desc: '門外有人（PH1）' }),
    place('RY3', 'X4', 'device', 268, 438, { desc: '門內有人（PH2）' }),
    place('TRI', 'TR5', 'device', 337, 440, { desc: '門全開後等多久才關門', timerSec: 2.5 }),
    place('TB16', 'TB3', 'device', 452, 145),
    // 底排：TB2（電動機，主電路已配妥，G 格的外殼接地由考生接）、TB5（光電開關引接）、G
    place('TB4M', 'TB2', 'device', 27, 630, { desc: '1φ 3/4HP', spec: '4P, 600V, 20A' }),
    place('TB12', 'TB5', 'device', 200, 636, { label: 'TB5（光電開關引接）', spec: '10P, 600V, 20A' }),
    place('GBAR', 'G_BAR', 'device', 400, 620, { label: 'G' }),
    // 控制箱外：接地極 E、光電開關（固定在另一塊配線板上）
    place('EBAR', 'E', 'device', 410, 728, { label: 'E', desc: '檢定崗位接地極（控制箱外）' }),
    place('PH', 'PH1', 'device', 196, 716, { desc: '門外側：有人要進門' }),
    place('PH', 'PH2', 'device', 268, 716, { desc: '門內側：有人要出門' }),
    // 操作面板（正視圖座標）
    place('PL', 'Y1', 'operator', 60, 190, { color: '#f1c40f', desc: '歡迎光臨' }),
    place('PL', 'R1', 'operator', 140, 190, { color: '#e74c3c', desc: '開門中' }),
    place('PL', 'R2', 'operator', 220, 190, { color: '#e74c3c', desc: '關門中' }),
    place('PL', 'Y2', 'operator', 300, 190, { color: '#f1c40f', desc: '謝謝光臨' }),
    place('LS', 'LS1', 'operator', 62, 345, { desc: '門全開時被壓下', latch: true }),
    place('PB', 'EMS', 'operator', 174, 340, { color: '#e74c3c', desc: '緊急停止（按一下鎖住、再按解除）', latch: true, spec: '30mmφ, 600V, 1a1b, 押扣式, 紅色, 非復歸式' }),
    place('LS', 'LS2', 'operator', 280, 345, { desc: '門全關時被壓下', latch: true }),
    place('TB16', 'TB4', 'operator', 431, 125),
    // 考場引接小 TB（無編號）
    place('TBM3', 'Y1_TB', 'operator', 65, 246, { label: 'Y1 引接TB' }),
    place('TBM3', 'R1_TB', 'operator', 145, 246, { label: 'R1 引接TB' }),
    place('TBM3', 'R2_TB', 'operator', 225, 246, { label: 'R2 引接TB' }),
    place('TBM3', 'Y2_TB', 'operator', 305, 246, { label: 'Y2 引接TB' }),
    place('TBM3', 'LS1_TB', 'operator', 70, 396, { label: 'LS1 引接TB' }),
    place('TBM4', 'EMS_TB', 'operator', 174, 396, { label: 'EMS 引接TB' }),
    place('TBM3', 'LS2_TB', 'operator', 288, 396, { label: 'LS2 引接TB' }),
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
  groundMm2: { E: 2, TB2: 2, default: 2 },
  images: { circuit: circuitImg, layout: layoutImg },
  schematic: Q2_6_SCHEMATIC,
  scene: { kind: 'door', open: 'MCF', close: 'MCR', lsOpen: 'LS1', lsClose: 'LS2', ph: ['PH1', 'PH2'], lamps: ['Y1', 'Y2'], thry: 'THRY', ems: 'EMS' },
  scenarios: [
    {
      name: '投入 NFB：門關著，全部不動作',
      steps: [
        { do: 'nfb', on: true }, { do: 'wait', ms: 500 },
        { do: 'expect', note: '送電後燈都不亮、接觸器都不動作；門在全關位置（LS2 壓著）', state: { Y1: false, Y2: false, R1: false, R2: false, MCF: false, MCR: false, X1: false, X2: false, X3: false, X4: false, LS2: true } },
      ],
    },
    {
      name: '客人進門：歡迎光臨、開門 → 全開後等 TR5 → 關門；經過門內不亮謝謝光臨',
      steps: [
        { do: 'nfb', on: true }, { do: 'wait', ms: 300 },
        { do: 'set', device: 'PH1', on: true }, { do: 'wait', ms: 500 },
        { do: 'expect', note: '門外有人：X3 動作 → Y1（歡迎光臨）亮、TR1 計時、MCF 開門、R1 亮', state: { X3: true, Y1: true, TR1: true, MCF: true, R1: true, Y2: false, MCR: false } },
        { do: 'wait', ms: 500 }, { do: 'set', device: 'PH1', on: false }, { do: 'wait', ms: 1000 },
        { do: 'expect', note: 'TR1 計時到：Y1 滅、X1 動作（TR3 開始計時）；人離開光束後 MCF 仍自保繼續開門', state: { X3: false, Y1: false, X1: true, TR3: true, MCF: true } },
        { do: 'set', device: 'PH2', on: true }, { do: 'wait', ms: 500 },
        { do: 'expect', note: '走到門內擋到 PH2：X4 動作，但 X1 的 b 接點擋住，Y2（謝謝光臨）不亮', state: { X4: true, X1: true, Y2: false, TR2: true } },
        { do: 'wait', ms: 500 }, { do: 'set', device: 'PH2', on: false }, { do: 'wait', ms: 1000 },
        { do: 'expect', note: '門開到底：LS1 壓下 → MCF 停、R1 滅，TR5 開始計時', state: { LS1: true, MCF: false, R1: false, TR5: true, MCR: false, Y2: false } },
        { do: 'wait', ms: 2500 },
        { do: 'expect', note: 'TR5 計時到：MCR 關門、R2 亮', state: { MCR: true, R2: true, MCF: false } },
        { do: 'wait', ms: 3500 },
        { do: 'expect', note: '門關到底：LS2 壓下 → MCR 停；全部復歸', state: { LS2: true, MCR: false, R2: false, X1: false, X2: false, TR1: false, TR2: false, Y1: false, Y2: false } },
      ],
    },
    {
      name: '客人出門：謝謝光臨、開門；經過門外不亮歡迎光臨',
      steps: [
        { do: 'nfb', on: true }, { do: 'wait', ms: 300 },
        { do: 'set', device: 'PH2', on: true }, { do: 'wait', ms: 500 },
        { do: 'expect', note: '門內有人：X4 動作 → Y2（謝謝光臨）亮、TR2 計時、MCF 開門', state: { X4: true, Y2: true, TR2: true, MCF: true, R1: true, Y1: false } },
        { do: 'wait', ms: 500 }, { do: 'set', device: 'PH2', on: false }, { do: 'wait', ms: 1000 },
        { do: 'expect', note: 'TR2 計時到：Y2 滅、X2 動作', state: { Y2: false, X2: true, TR4: true } },
        { do: 'set', device: 'PH1', on: true }, { do: 'wait', ms: 500 },
        { do: 'expect', note: '走到門外擋到 PH1：X3 動作，但 X2 的 b 接點擋住，Y1 不亮', state: { X3: true, Y1: false } },
      ],
    },
    {
      name: '關門途中有人：停止關門並重新開門',
      steps: [
        { do: 'nfb', on: true }, { do: 'wait', ms: 300 },
        { do: 'set', device: 'PH1', on: true }, { do: 'wait', ms: 300 }, { do: 'set', device: 'PH1', on: false },
        { do: 'wait', ms: 6500 },
        { do: 'expect', note: '門全開、等 TR5 之後開始關門', state: { MCR: true, R2: true } },
        { do: 'set', device: 'PH2', on: true }, { do: 'wait', ms: 500 },
        { do: 'expect', note: '關門途中門內有人：X4 的 b 切斷 MCR，a 讓 MCF 再開門', state: { MCR: false, R2: false, MCF: true, R1: true } },
      ],
    },
    {
      name: 'EMS 緊急停止：開門中按下全部停止；光電開關仍有電',
      steps: [
        { do: 'nfb', on: true }, { do: 'wait', ms: 300 },
        { do: 'set', device: 'PH1', on: true }, { do: 'wait', ms: 500 },
        { do: 'press', device: 'EMS', ms: 300 }, { do: 'wait', ms: 300 },
        { do: 'expect', note: '按下 EMS：MCF、R1、Y1、X3 都斷電；PH1 的電源在 EMS 之前，仍在偵測', state: { MCF: false, R1: false, Y1: false, X3: false, PH1: true } },
        { do: 'press', device: 'EMS', ms: 300 }, { do: 'wait', ms: 500 },
        { do: 'expect', note: '解除 EMS：門外還有人，重新開門', state: { X3: true, MCF: true } },
      ],
    },
    {
      name: 'TH-RY 過載跳脫：控制電源切斷，全部停止',
      steps: [
        { do: 'nfb', on: true }, { do: 'wait', ms: 300 },
        { do: 'set', device: 'PH1', on: true }, { do: 'wait', ms: 500 },
        { do: 'trip', device: 'THRY', on: true }, { do: 'wait', ms: 500 },
        { do: 'expect', note: 'TH-RY 跳脫：b 接點切斷 S 相，MCF 與光電開關都斷電', state: { MCF: false, R1: false, X3: false, PH1: false, Y1: false } },
        { do: 'trip', device: 'THRY', on: false }, { do: 'wait', ms: 500 },
        { do: 'expect', note: '復歸：門外還有人，重新開門', state: { PH1: true, X3: true, MCF: true } },
      ],
    },
  ],
};
