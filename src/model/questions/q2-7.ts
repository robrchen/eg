import type { QuestionDef, TeacherStep, PassThrough, SourceDef } from '../types';
import { place } from '../../library';
import circuitImg from '../../assets/q2-7-circuit.png';
import layoutImg from '../../assets/q2-7-layout.png';
import { doorLinks, lampPreWired } from './common';
import { Q2_7_SCHEMATIC } from './q2-7.schematic';

/**
 * 第二站第七題：常用電源與備用電源供電自動切換控制電路（ATS）
 * 器具位置依官方器具位置圖：上面是控制箱（500×700mm，考生配線），下面是 ATS 盤（全部由考場配妥），兩箱以 PVC 導線管相連。
 * ATS 盤的引線都接到盤內 TB2，再拉到控制箱 TB1 並逐條編號；TB1 的編號順序依補習班講義實物圖。
 *
 * 兩路電源各經一只 NFB：NFB1＝常用電源（市電）、NFB2＝備用電源（發電機）。控制電源已由考場從兩只 NFB 的負載側引到 TB1
 * （A1／C1、A2／C2）。發電機沒有實際機組：Y2（發電機模擬指示燈）亮＝叫發電機起動，考場用 NFB2 模擬發電機送電。
 * Y2 那一路接在 NFB2 的電源側（TB6 → D-F → TB1 的 A；TB1 的 C → Y2 → TB6），所以 NFB2 沒投入也會亮。
 *
 * 動作要點（依控制電路圖）：
 * - 常用電源有電：X1、TR1、TR2 得電；TR2 計時到 → X2 動作。X2 的 a 接點把常用電源送到 LSA：
 *   ATS 不在常用側時經 LSA 的 b 接點讓切換馬達 TM 轉（Y1 亮），轉到常用側 LSA 動作 → 馬達停、W 亮、TR3 開始計時。
 * - 常用電源停電：X1、X2 復歸；TR1（斷電延遲）延時到 → b 接點閉合 → Y2 亮（發電機起動）。
 * - 備用電源有電（NFB2 投入）：X4 動作（a 接點保持 Y2）；X1 的 b 接點閉合時 TR4 得電，計時到 → X3 動作，
 *   經 LSB 的 b 接點讓 TM 轉到備用側 → LSB 動作 → 馬達停、R 亮。
 * - 常用電源復電：X1 動作切斷 TR4、X3；TR2 計時到 → X2 → 轉回常用側；TR3 計時到（發電機冷卻）→ 限時 b 打開 → Y2 滅（發電機停機）。
 * - TM、Y1 的另一端經 X2、X3 各一個 a 接點分別回到常用、備用電源的 C 相——哪一路在指揮切換，馬達就用哪一路的電。
 *
 * 為了好練習，限時電驛的秒數設得比考場短（考場參考值：TR1 1～10 秒、TR2／TR4 1～30 秒、TR3 1～3 分鐘）。
 */

/** TB1／TB2 上有編號的格子 */
const LEADS = ['A', 'C', 'A1', 'C1', 'LSAc', 'LSAa', 'LSAb', 'TM1', 'TM2', 'LSBc', 'LSBa', 'LSBb', 'A2', 'C2'];

const preWired: PassThrough[] = [
  ...lampPreWired(['W', 'R', 'Y1']),
  // TB2（ATS 盤）↔ TB1（控制箱）：經 PVC 導線管，同編號相通
  ...LEADS.map(t => ({ a: `TB2.${t}`, b: `TB1.${t}` })),
  // 控制電源：NFB1／NFB2 負載側的 A、C 相
  { a: 'NFB1.A', b: 'TB2.A1' }, { a: 'NFB1.C', b: 'TB2.C1' }, { a: 'NFB2.A', b: 'TB2.A2' }, { a: 'NFB2.C', b: 'TB2.C2' },
  // 發電機起動回路：TB6（NFB2 電源側）A 相 → D-F → A；C → Y2 → TB6 的 C 相
  { a: 'DF5.上', b: 'TB6.A' }, { a: 'DF5.下', b: 'TB2.A' }, { a: 'Y2.X1', b: 'TB2.C' }, { a: 'Y2.X2', b: 'TB6.C' },
  // ATS 的限制開關與切換馬達
  ...['LSAc', 'LSAa', 'LSAb', 'TM1', 'TM2', 'LSBc', 'LSBa', 'LSBb'].map(t => ({ a: `ATS.${t}`, b: `TB2.${t}` })),
];
const passThrough: PassThrough[] = [...doorLinks, ...preWired];

const abc = (dev: string, nfb?: string): SourceDef[] => (['A', 'B', 'C'] as const).map(p => ({ t: `${dev}.${p}`, phase: p, ...(nfb ? { nfb } : {}) }));

const teacherSteps: TeacherStep[] = [
  { n: 1, text: '常用電源 A 相：TB1/A1 → D-F', chain: 'TB1.A1 > DF1.上' },
  { n: 2, text: 'D-F → (X1) → (TR1) → (TR2) → TR2/8 → X2/1', chain: 'DF1.下 > X1.2 > TR1.2 > TR2.2 > TR2.8 > X2.1' },
  { n: 3, text: '常用電源 C 相：TB1/C1 → D-F', chain: 'TB1.C1 > DF2.上' },
  { n: 4, text: 'D-F → (X1) → (TR1) → (TR2) → (X2) → X2/8 → (TR3) → ⊘1 → W', chain: 'DF2.下 > X1.7 > TR1.7 > TR2.7 > X2.7 > X2.8 > TR3.7 > ⊘1 > W_TB.3' },
  { n: 5, text: 'TR2/6(限時 a) → (X2)', chain: 'TR2.6 > X2.2' },
  { n: 6, text: 'X2/4(a) → TB1/LSA-c', chain: 'X2.4 > TB1.LSAc' },
  { n: 7, text: 'TB1/LSA-a → (TR3) → ⊘2 → W', chain: 'TB1.LSAa > TR3.2 > ⊘2 > W_TB.1' },
  { n: 8, text: 'TB1/LSA-b → TB1/TM1 → TB1/LSB-b → ⊘3 → Y1', chain: 'TB1.LSAb > TB1.TM1 > TB1.LSBb > ⊘3 > Y1_TB.1' },
  { n: 9, text: 'X2/5(a) → TB1/TM2 → X3/5(a) → ⊘4 → Y1', chain: 'X2.5 > TB1.TM2 > X3.5 > ⊘4 > Y1_TB.3' },
  { n: 10, text: '備用電源 A 相：TB1/A2 → D-F', chain: 'TB1.A2 > DF3.上' },
  { n: 11, text: 'D-F → (X4) → X1/1', chain: 'DF3.下 > X4.2 > X1.1' },
  { n: 12, text: 'X1/3(b) → (TR4) → TR4/8 → X3/1', chain: 'X1.3 > TR4.2 > TR4.8 > X3.1' },
  { n: 13, text: 'TR4/6(限時 a) → (X3)', chain: 'TR4.6 > X3.2' },
  { n: 14, text: 'X3/4(a) → TB1/LSB-c', chain: 'X3.4 > TB1.LSBc' },
  { n: 15, text: 'TB1/LSB-a → ⊘5 → R', chain: 'TB1.LSBa > ⊘5 > R_TB.1' },
  { n: 16, text: '備用電源 C 相：TB1/C2 → D-F', chain: 'TB1.C2 > DF4.上' },
  { n: 17, text: 'D-F → (X4) → (TR4) → (X3) → X3/8 → ⊘6 → R', chain: 'DF4.下 > X4.7 > TR4.7 > X3.7 > X3.8 > ⊘6 > R_TB.3' },
  { n: 18, text: '發電機起動：TB1/A → TR1/8 → X4/1', chain: 'TB1.A > TR1.8 > X4.1' },
  { n: 19, text: 'TR1/5(延時 b) → X4/4(a，並聯) → TR3/8', chain: 'TR1.5 > X4.4 > TR3.8' },
  { n: 20, text: 'TR3/5(限時 b) → TB1/C', chain: 'TR3.5 > TB1.C' },
  { n: 21, text: '設備接地：控制箱 G 端子板 → E（3.5mm² 綠線）', chain: 'G_BAR.G2 > E.E1' },
  { n: 22, text: '設備接地：ATS 盤 G 端子板 → E（3.5mm² 綠線）', chain: 'G2_BAR.G2 > E2.E1' },
];

const TR_ON_SPEC = 'AC 220V, 0–30 sec, 限時接點 1c, ON Delay, 附底座';
const NFB_SPEC = '3P, 220V, 50AF, 30AT, IC 5kA';
/** ATS 盤在控制箱下方的起點 y（兩箱之間留 90mm 給導線管） */
const AY = 790;

export const Q2_7: QuestionDef = {
  id: 'q2-7',
  title: '第二站第七題：常用電源與備用電源供電自動切換控制電路',
  minutes: 90,
  panels: {
    device: { name: '器具板（控制箱）', w: 500, h: 700 },
    operator: { name: '操作面板（開門・背面）', w: 500, h: 700, mirror: true, note: '門板打開後由內側配線，左右與正視圖相反' },
  },
  extra: [
    { kind: 'pipe', panel: 'device', x: 70, y: 700, w: 12, h: AY - 700 },
    { kind: 'pipe', panel: 'device', x: 420, y: 700, w: 12, h: AY - 700, name: 'PVC 導線管' },
    { kind: 'board', panel: 'device', x: 0, y: AY, w: 500, h: 470, name: 'ATS 盤（器具接線都已配妥）' },
  ],
  devices: [
    // 控制箱 第一排：限時電驛 TR1～TR4
    place('TRF', 'TR1', 'device', 40, 100, { desc: '延遲發電機起動（常用電源停電後等多久）', timerSec: 2 }),
    place('TRN', 'TR2', 'device', 127, 100, { desc: '常用電源復電後，等多久才切回常用側', timerSec: 3, spec: TR_ON_SPEC }),
    place('TRN', 'TR3', 'device', 214, 100, { desc: '切回常用側後，發電機冷卻多久才停機', timerSec: 5, spec: 'AC 220V, 0–5 min, 限時接點 1c, ON Delay, 附底座' }),
    place('TRN', 'TR4', 'device', 301, 100, { desc: '備用電源有電後，等多久才切到備用側', timerSec: 3, spec: TR_ON_SPEC }),
    // 第二排：輔助電驛 X1～X4
    place('RY', 'X1', 'device', 40, 246, { desc: '常用電源有電' }),
    place('RY', 'X2', 'device', 127, 246, { desc: '常用電源穩定（TR2 計時到）→ 切到常用側' }),
    place('RY', 'X3', 'device', 214, 246, { desc: '備用電源穩定（TR4 計時到）→ 切到備用側' }),
    place('RY', 'X4', 'device', 301, 246, { desc: '備用電源有電' }),
    // 第三排：D-F×4
    place('DF', 'DF1', 'device', 54, 390, { label: 'D-F', desc: '常用電源 A 相（A1）' }),
    place('DF', 'DF2', 'device', 141, 390, { label: 'D-F', desc: '常用電源 C 相（C1）' }),
    place('DF', 'DF3', 'device', 228, 390, { label: 'D-F', desc: '備用電源 A 相（A2）' }),
    place('DF', 'DF4', 'device', 315, 390, { label: 'D-F', desc: '備用電源 C 相（C2）' }),
    place('TB16', 'TB3', 'device', 452, 60),
    // 底排：TB1（ATS 盤引線，已編號）、G
    place('TBL', 'TB1', 'device', 30, 560, { desc: 'ATS 盤引線（已編號）；考生接上排' }),
    place('GBAR', 'G_BAR', 'device', 385, 572, { label: 'G', desc: '控制箱' }),
    // 控制箱外：接地極 E
    place('EBAR', 'E', 'device', 200, 722, { label: 'E', desc: '檢定崗位接地極（控制箱外）' }),
    // ATS 盤（全部已配妥，僅顯示；NFB1／NFB2 的把手可操作）
    place('TB1', 'TB5', 'device', 8, AY + 34, { display: true, desc: '常用電源（市電）3φ3W 220V', spec: '3P, 600V, 30A' }),
    place('TB1', 'TB6', 'device', 106, AY + 34, { display: true, desc: '備用電源（發電機）3φ3W 220V', spec: '3P, 600V, 30A' }),
    place('TBL', 'TB2', 'device', 206, AY + 38, { display: true, flip: true, desc: 'ATS 盤引線集中到這裡，再拉到控制箱 TB1' }),
    place('NFB', 'NFB1', 'device', 30, AY + 140, { display: true, desc: '常用電源（市電）', spec: NFB_SPEC }),
    place('DF', 'DF5', 'device', 180, AY + 130, { display: true, label: 'D-F', desc: '發電機起動回路保險絲（接在 NFB2 電源側）' }),
    place('PL', 'Y2', 'device', 175, AY + 190, { display: true, color: '#f1c40f', desc: '發電機模擬指示燈：亮＝發電機運轉' }),
    place('NFB', 'NFB2', 'device', 300, AY + 140, { display: true, desc: '備用電源（發電機）', spec: NFB_SPEC }),
    place('ATS', 'ATS', 'device', 40, AY + 268, { display: true, desc: '自動切換開關（主線路不接負載）' }),
    place('GBAR', 'G2_BAR', 'device', 385, AY + 436, { label: 'G', desc: 'ATS 盤' }),
    place('EBAR', 'E2', 'device', 392, AY + 490, { label: 'E', desc: '檢定崗位接地極（ATS 盤外）' }),
    // 操作面板（正視圖座標）
    place('PL', 'W', 'operator', 117, 187, { color: '#f4f4f2', desc: '常用電源供電中' }),
    place('PL', 'R', 'operator', 196, 187, { color: '#e74c3c', desc: '備用電源供電中' }),
    place('PL', 'Y1', 'operator', 274, 187, { color: '#f1c40f', desc: 'ATS 切換中' }),
    place('TB16', 'TB4', 'operator', 431, 60),
    place('TBM3', 'W_TB', 'operator', 122, 246, { label: 'W 引接TB' }),
    place('TBM3', 'R_TB', 'operator', 201, 246, { label: 'R 引接TB' }),
    place('TBM3', 'Y1_TB', 'operator', 279, 246, { label: 'Y1 引接TB' }),
  ],
  ducts: [
    { panel: 'device', x: 24, y: 36, w: 400, h: 32 },
    { panel: 'device', x: 392, y: 36, w: 32, h: 490 },
    { panel: 'device', x: 24, y: 196, w: 368, h: 32 },
    { panel: 'device', x: 24, y: 334, w: 368, h: 32 },
    { panel: 'device', x: 24, y: 494, w: 400, h: 32 },
    // ATS 盤的線槽（考場已配線）
    { panel: 'device', x: 170, y: AY + 96, w: 300, h: 28 },
    { panel: 'device', x: 442, y: AY + 96, w: 28, h: 330 },
    { panel: 'operator', x: 85, y: 284, w: 300, h: 32 },
    { panel: 'operator', x: 385, y: 120, w: 34, h: 196 },
  ],
  passThrough,
  sources: [...abc('TB5'), ...abc('TB6'), ...abc('NFB1', 'NFB1'), ...abc('NFB2', 'NFB2')],
  timerDefaultSec: 5,
  teacherSteps,
  // 接地線線徑依官方材料表（應檢人檢定用材料的綠線與「設備接地線用」O 型壓接端子）
  groundMm2: { E: 3.5, E2: 3.5 },
  images: { circuit: circuitImg, layout: layoutImg },
  schematic: Q2_7_SCHEMATIC,
  scene: {
    kind: 'ats', ats: 'ATS', nfb: ['NFB1', 'NFB2'], lamps: { normal: 'W', standby: 'R', moving: 'Y1', gen: 'Y2' },
    timers: [{ id: 'TR1', name: '延遲起動發電機' }, { id: 'TR2', name: '切回常用延遲' }, { id: 'TR3', name: '發電機冷卻' }, { id: 'TR4', name: '切到備用延遲' }],
  },
  scenarios: [
    {
      name: '兩路都還沒送電：Y2 亮（叫發電機起動）',
      steps: [
        { do: 'wait', ms: 500 },
        { do: 'expect', note: 'NFB1、NFB2 都沒投入：常用電源沒電，TR1 的延時 b 接點閉合 → Y2（發電機模擬指示燈）亮；其他都不動作', state: { Y2: true, W: false, R: false, Y1: false, X1: false, X4: false } },
      ],
    },
    {
      name: '常用電源送電：TR2 延時後由常用側供電',
      steps: [
        { do: 'nfb', device: 'NFB1', on: true }, { do: 'wait', ms: 500 },
        { do: 'expect', note: '投入 NFB1：X1、TR1、TR2 得電；TR1 一得電延時 b 接點就打開 → Y2 滅', state: { X1: true, TR1: true, TR2: true, X2: false, W: false, Y2: false } },
        { do: 'wait', ms: 3000 },
        { do: 'expect', note: 'TR2 計時到：X2 動作；ATS 本來就在常用側（LSA 的 a 接點閉合）→ W 亮、TR3 開始計時，切換馬達不用轉', state: { X2: true, W: true, TR3: true, Y1: false, ATS: false, 'ATS.A': true } },
      ],
    },
    {
      name: '常用電源停電：TR1 延時後起動發電機',
      steps: [
        { do: 'nfb', device: 'NFB1', on: true }, { do: 'wait', ms: 4000 },
        { do: 'nfb', device: 'NFB1', on: false }, { do: 'wait', ms: 500 },
        { do: 'expect', note: '切離 NFB1（市電停電）：X1、X2 復歸、W 滅；TR1 是斷電延遲，接點還保持著，Y2 還沒亮', state: { X1: false, X2: false, W: false, TR1: true, Y2: false } },
        { do: 'wait', ms: 2000 },
        { do: 'expect', note: 'TR1 斷電延時到：延時 b 接點閉合 → Y2 亮（發電機起動）', state: { TR1: false, Y2: true } },
      ],
    },
    {
      name: '發電機送電：TR4 延時後切到備用側',
      steps: [
        { do: 'wait', ms: 500 },
        { do: 'nfb', device: 'NFB2', on: true }, { do: 'wait', ms: 500 },
        { do: 'expect', note: '投入 NFB2（發電機送電）：X4 動作（a 接點保持 Y2）；X1 沒動作，b 接點讓 TR4 得電開始計時', state: { X4: true, TR4: true, X3: false, Y2: true, R: false } },
        { do: 'wait', ms: 3000 },
        { do: 'expect', note: 'TR4 計時到：X3 動作，經 LSB 的 b 接點讓切換馬達 TM 轉動，Y1 亮（切換中）', state: { X3: true, Y1: true, ATS: true, R: false } },
        { do: 'wait', ms: 2000 },
        { do: 'expect', note: 'ATS 轉到備用側：LSB 動作 → 馬達停、Y1 滅、R 亮（備用電源供電中）', state: { R: true, Y1: false, ATS: false, 'ATS.B': true, W: false } },
      ],
    },
    {
      name: '市電復電：TR2 延時後切回常用側，TR3 冷卻後發電機停機',
      steps: [
        { do: 'nfb', device: 'NFB2', on: true }, { do: 'wait', ms: 5500 },
        { do: 'expect', note: '先讓 ATS 停在備用側：R 亮', state: { R: true, 'ATS.B': true } },
        { do: 'nfb', device: 'NFB1', on: true }, { do: 'wait', ms: 500 },
        { do: 'expect', note: '投入 NFB1（市電復電）：X1 動作，b 接點切斷 TR4、X3 → R 滅；TR2 開始計時（ATS 還停在備用側）', state: { X1: true, TR4: false, X3: false, R: false, TR2: true, 'ATS.B': true } },
        { do: 'wait', ms: 3000 },
        { do: 'expect', note: 'TR2 計時到：X2 動作，經 LSA 的 b 接點讓 TM 轉動，Y1 亮', state: { X2: true, Y1: true, ATS: true } },
        { do: 'wait', ms: 2000 },
        { do: 'expect', note: 'ATS 轉回常用側：W 亮、TR3 開始計時；發電機還在冷卻運轉，Y2 仍亮', state: { W: true, Y1: false, 'ATS.A': true, TR3: true, Y2: true } },
        { do: 'wait', ms: 5000 },
        { do: 'expect', note: 'TR3 計時到：限時 b 接點打開 → Y2 滅（發電機停機）', state: { Y2: false, W: true } },
        { do: 'nfb', device: 'NFB2', on: false }, { do: 'wait', ms: 500 },
        { do: 'expect', note: '切離 NFB2（發電機停止送電）：X4 復歸；常用電源繼續供電', state: { X4: false, W: true, Y2: false } },
      ],
    },
  ],
};
