import type { QuestionDef, TeacherStep, PassThrough, SourceDef } from '../types';
import { place } from '../../library';
import circuitImg from '../../assets/q2-8-circuit.png';
import layoutImg from '../../assets/q2-8-layout.png';
import { doorLinks } from './common';
import { Q2_8_SCHEMATIC } from './q2-8.schematic';

/**
 * 第二站第八題：三相三線式負載之瓦時、乏時、功因、電壓、電流監視盤之裝配（模擬高壓負載附比壓器及比流器）
 * 器具位置依官方器具位置圖（器具板 800×700mm）；各引接端子台每一格引接自哪裡，依補習班講義的實物圖。
 *
 * 這一題沒有電驛，是儀表配線：
 * - 主線路（8mm² 黑）：TB1 → CT（R、T 兩相各穿一只，K 電源側、L 負載側）→ TB2 → 負載 10kVA。
 * - 電壓回路（2mm² 紅）：TB6 的 R S T（考場已從 NFB 負載側引過來）→ D-F×3 → 兩只比壓器接成 V-V（PT1 跨 R-S、PT2 跨 S-T）
 *   → 二次側 P1 P2 P3 → 瓦時計、乏時計、功因計（P2、P3）、伏特計切換開關 → 伏特計。P2 要接地。
 * - 電流回路（2mm² 黑）：CT1 的 k → 瓦時計 1S-1L → 乏時計 1S-1L → 功因計 1S-1L → 安培計切換開關 R；
 *   CT2 的 k → 瓦時計 3S-3L → 乏時計 3S-3L → 安培計切換開關 T；切換開關 → 安培計 → 共同回線回到兩只 CT 的 ℓ，共同回線要接地。
 * - 接地（綠）：G → E、負載外殼、PT 與 CT 的外殼、PT 與 CT 的二次側。
 *
 * 與考場不同的地方：
 * - 本題考場要求自己做 U 形過門線並整線束線（沒做是重大缺點）；模擬器不能跨板拉線，所以 TB3 ↔ TB4 同號先幫你配好。
 * - 比流器貫穿匝數（依銘牌）不模擬，主線路穿過 CT 就以「接到 K、從 L 接出」表示。
 * - 伏特計、安培計切換開關的接點，考場要自己用三用電表量；這裡直接標在引接端子台上。
 */

const R = (n: number, from: number) => Array.from({ length: n }, (_, i) => from + i);

const preWired: PassThrough[] = [
  // 電源 → TB11 → NFB → TB1（已配妥）；PT 一次側的電源另外從 TB1 引到 TB6 的 R S T
  ...['A', 'B', 'C'].map(p => ({ a: `NFB.${p}`, b: `TB1.${p}` })),
  { a: 'TB1.A', b: 'TB6.1' }, { a: 'TB1.B', b: 'TB6.2' }, { a: 'TB1.C', b: 'TB6.3' },
  // 比流器二次側與外殼接地 → TB6
  { a: 'CT1.k', b: 'TB6.5' }, { a: 'CT1.l', b: 'TB6.6' }, { a: 'CT2.k', b: 'TB6.8' }, { a: 'CT2.l', b: 'TB6.9' },
  { a: 'CT1.G', b: 'TB6.10' }, { a: 'CT2.G', b: 'TB6.10' },
  // 瓦時計、乏時計 → TB5
  ...['P1', 'P2', 'P3', '1S', '1L', '3S', '3L'].flatMap((t, i) => [{ a: `WH.${t}`, b: `TB5.${i + 1}` }, { a: `VARH.${t}`, b: `TB5.${i + 9}` }]),
  // D-F×3、比壓器×2 → TB7（比壓器兩只的外殼接地併在同一格）
  ...[1, 2, 3].flatMap(n => [{ a: `DF${n}.上`, b: `TB7.${n * 3 - 2}` }, { a: `DF${n}.下`, b: `TB7.${n * 3 - 1}` }]),
  ...['U', 'V', 'u', 'v'].flatMap((t, i) => [{ a: `PT1.${t}`, b: `TB7.${10 + i}` }, { a: `PT2.${t}`, b: `TB7.${15 + i}` }]),
  { a: 'PT1.G', b: 'TB7.14' }, { a: 'PT2.G', b: 'TB7.14' },
  // 操作面板：伏特計 → TB8；安培計、功因計 → TB12；VS → TB9；AS → TB10
  { a: 'VM.V1', b: 'TB8.1' }, { a: 'VM.V2', b: 'TB8.3' },
  { a: 'AM.A1', b: 'TB12.1' }, { a: 'AM.A2', b: 'TB12.2' },
  { a: 'PF.1S', b: 'TB12.3' }, { a: 'PF.1L', b: 'TB12.4' }, { a: 'PF.P2', b: 'TB12.5' }, { a: 'PF.P3', b: 'TB12.6' },
  { a: 'VS.R', b: 'TB9.1' }, { a: 'VS.S', b: 'TB9.2' }, { a: 'VS.T', b: 'TB9.3' }, { a: 'VS.V1', b: 'TB9.5' }, { a: 'VS.V2', b: 'TB9.6' },
  { a: 'AS.R', b: 'TB10.1' }, { a: 'AS.T', b: 'TB10.2' }, { a: 'AS.A1', b: 'TB10.4' }, { a: 'AS.A2', b: 'TB10.5' },
];
const passThrough: PassThrough[] = [...doorLinks.slice(0, 10), ...preWired];

const abc = (dev: string, nfb?: string): SourceDef[] => (['A', 'B', 'C'] as const).map(p => ({ t: `${dev}.${p}`, phase: p, ...(nfb ? { nfb } : {}) }));

const teacherSteps: TeacherStep[] = [
  { n: 1, text: '主線路 R 相（8mm² 黑）：TB1/R → CT1 的 K（電源側穿入）', chain: 'TB1.A > CT1.K' },
  { n: 2, text: '主線路 R 相：CT1 的 L（負載側穿出）→ TB2/A', chain: 'CT1.L > TB2.A' },
  { n: 3, text: '主線路 S 相：TB1/S → TB2/B（不經比流器）', chain: 'TB1.B > TB2.B' },
  { n: 4, text: '主線路 T 相：TB1/T → CT2 的 K', chain: 'TB1.C > CT2.K' },
  { n: 5, text: '主線路 T 相：CT2 的 L → TB2/C', chain: 'CT2.L > TB2.C' },
  { n: 6, text: 'PT 一次側 R 相（2mm² 紅）：TB6/R → D-F1', chain: 'TB6.1 > TB7.1' },
  { n: 7, text: 'D-F1 → PT1 一次側 220V（＋）', chain: 'TB7.2 > TB7.10' },
  { n: 8, text: 'PT 一次側 S 相：TB6/S → D-F2', chain: 'TB6.2 > TB7.4' },
  { n: 9, text: 'D-F2 → PT1 一次側 0V（−）→ PT2 一次側 220V（＋）', chain: 'TB7.5 > TB7.11 > TB7.15' },
  { n: 10, text: 'PT 一次側 T 相：TB6/T → D-F3', chain: 'TB6.3 > TB7.7' },
  { n: 11, text: 'D-F3 → PT2 一次側 0V（−）', chain: 'TB7.8 > TB7.16' },
  { n: 12, text: 'P1：PT1 二次側 110V（＋）→ WH/P1 → VARH/P1 → ⊘1 → VS/R', chain: 'TB7.12 > TB5.1 > TB5.9 > ⊘1 > TB9.1' },
  { n: 13, text: 'P2：PT1 二次側 0V（−）與 PT2 二次側 110V（＋）跨接', chain: 'TB7.13 > TB7.17' },
  { n: 14, text: 'P2：PT1 二次側 0V → WH/P2 → VARH/P2 → ⊘2 → PF/P2 → VS/S', chain: 'TB7.13 > TB5.2 > TB5.10 > ⊘2 > TB12.5 > TB9.2' },
  { n: 15, text: 'P3：PT2 二次側 0V（−）→ WH/P3 → VARH/P3 → ⊘3 → PF/P3 → VS/T', chain: 'TB7.18 > TB5.3 > TB5.11 > ⊘3 > TB12.6 > TB9.3' },
  { n: 16, text: 'VS/V1 → 伏特計', chain: 'TB9.5 > TB8.1' },
  { n: 17, text: 'VS/V2 → 伏特計', chain: 'TB9.6 > TB8.3' },
  { n: 18, text: 'R 相電流（2mm² 黑）：CT1 的 k → WH/1S', chain: 'TB6.5 > TB5.4' },
  { n: 19, text: 'WH/1L → VARH/1S', chain: 'TB5.5 > TB5.12' },
  { n: 20, text: 'VARH/1L → ⊘4 → PF/1S', chain: 'TB5.13 > ⊘4 > TB12.3' },
  { n: 21, text: 'PF/1L → AS/R', chain: 'TB12.4 > TB10.1' },
  { n: 22, text: 'T 相電流：CT2 的 k → WH/3S', chain: 'TB6.8 > TB5.6' },
  { n: 23, text: 'WH/3L → VARH/3S', chain: 'TB5.7 > TB5.14' },
  { n: 24, text: 'VARH/3L → ⊘5 → AS/T', chain: 'TB5.15 > ⊘5 > TB10.2' },
  { n: 25, text: 'AS/A1 → 安培計', chain: 'TB10.4 > TB12.1' },
  { n: 26, text: '共同回線：安培計 → AS/A2 → ⊘6 → CT2 的 ℓ → CT1 的 ℓ', chain: 'TB12.2 > TB10.5 > ⊘6 > TB6.9 > TB6.6' },
  { n: 27, text: '設備接地：控制箱 G 端子板 → E（5.5mm² 綠線）', chain: 'G_BAR.G1 > E.E1' },
  { n: 28, text: '負載外殼接地：TB2/G → G 端子板（5.5mm² 綠線）', chain: 'TB2.G > G_BAR.G2' },
  { n: 29, text: '比流器外殼接地：TB6/G → G 端子板（5.5mm² 綠線）', chain: 'TB6.10 > G_BAR.G3' },
  { n: 30, text: '比壓器外殼接地：TB7/G → G 端子板（5.5mm² 綠線）', chain: 'TB7.14 > G_BAR.G4' },
  { n: 31, text: '比壓器二次側接地（2mm² 綠線）：P2（PT2 的 110V 那一格）→ G 端子板', chain: 'TB7.17 > G_BAR.G5' },
  { n: 32, text: '比流器二次側接地（2mm² 綠線）：共同回線（CT1 的 ℓ）→ G 端子板', chain: 'TB6.6 > G_BAR.G3' },
];

const V_OK: [number, number] = [215, 225], A_OK: [number, number] = [25.2, 27.2];
const KW_OK: [number, number] = [7.6, 8.4], KVAR_OK: [number, number] = [5.7, 6.3], PF_OK: [number, number] = [.77, .83];

export const Q2_8: QuestionDef = {
  id: 'q2-8',
  title: '第二站第八題：三相三線式負載之瓦時、乏時、功因、電壓、電流監視盤之裝配',
  minutes: 90,
  panels: {
    device: { name: '器具板', w: 800, h: 700 },
    operator: { name: '操作面板（開門・背面）', w: 800, h: 700, mirror: true, note: '門板打開後由內側配線，左右與正視圖相反；考場要自己做 U 形過門線並束線，這裡 TB3 ↔ TB4 先配好' },
  },
  extra: [
    { kind: 'window', panel: 'operator', x: 322, y: 84, w: 236, h: 104, name: '視窗（關門後看得到器具板上的 WH、VARH）' },
  ],
  devices: [
    // 器具板 左側：電源 → TB11 → NFB → TB1（已配妥）→ 主線路穿過 CT → TB2 → 負載
    place('TB1', 'TB11', 'device', 52, 20, { display: true, desc: '電源 3φ3W 220V', spec: '3P, 600V, 50A' }),
    place('NFB', 'NFB', 'device', 52, 92, { display: true, spec: '3P, 220V, 50AF, 50AT, IC 5kA' }),
    place('TB3P', 'TB1', 'device', 52, 196, { desc: 'NFB 負載側；主線路從下排接出去' }),
    place('CT', 'CT1', 'device', 12, 300, { label: 'CT1', desc: 'R 相比流器' }),
    place('CT', 'CT2', 'device', 108, 400, { label: 'CT2', desc: 'T 相比流器' }),
    place('TBLD', 'TB2', 'device', 60, 560, { desc: '負載 10kVA（模擬）' }),
    place('TB10V', 'TB6', 'device', 252, 310, { desc: 'R S T（PT 一次側電源）、比流器二次側與外殼接地的引線' }),
    // 上方：瓦時計、乏時計（墊高 20～30mm，關門後從門上的視窗看）
    place('WH', 'WH', 'device', 334, 96, { desc: '瓦時計（有效電力）' }),
    place('VARH', 'VARH', 'device', 450, 96, { desc: '乏時計（無效電力）' }),
    place('TB20', 'TB5', 'device', 340, 232, { desc: '瓦時計、乏時計的引線' }),
    // U 形線槽內：TB7、D-F×3、PT×2
    place('TB20', 'TB7', 'device', 336, 352, { flip: true, desc: 'D-F 與比壓器的引線' }),
    place('DFL', 'DF1', 'device', 330, 424, { label: 'D-F1', desc: 'PT 一次側 R 相保險絲' }),
    place('DFL', 'DF2', 'device', 372, 424, { label: 'D-F2', desc: 'PT 一次側 S 相保險絲' }),
    place('DFL', 'DF3', 'device', 414, 424, { label: 'D-F3', desc: 'PT 一次側 T 相保險絲' }),
    place('PT', 'PT1', 'device', 466, 418, { label: 'PT1', desc: '比壓器：一次側跨 R-S' }),
    place('PT', 'PT2', 'device', 540, 418, { label: 'PT2', desc: '比壓器：一次側跨 S-T' }),
    place('TB10D', 'TB3', 'device', 744, 300),
    place('GBAR', 'G_BAR', 'device', 640, 652, { label: 'G' }),
    // 控制箱外：接地極 E
    place('EBAR', 'E', 'device', 640, 722, { label: 'E', desc: '檢定崗位接地極（控制箱外）' }),
    // 操作面板（正視圖座標）
    place('VM', 'VM', 'operator', 250, 108, { label: 'V', desc: '伏特計（讀一次側線電壓）' }),
    place('PFM', 'PF', 'operator', 598, 108, { label: 'PF', desc: '功因計' }),
    place('AM', 'AM', 'operator', 676, 108, { label: 'A', desc: '安培計（讀一次側線電流）' }),
    place('TBM4', 'TB8', 'operator', 260, 262, { label: 'TB8（伏特計引接）', spec: '4P, 600V, 20A' }),
    place('TBM6', 'TB12', 'operator', 634, 262, { label: 'TB12（安培計、功因計引接）' }),
    place('TBM6', 'TB9', 'operator', 248, 356, { flip: true, label: 'TB9（VS 引接）' }),
    place('TBM6', 'TB10', 'operator', 552, 356, { flip: true, label: 'TB10（AS 引接）' }),
    place('VS', 'VS', 'operator', 247, 430, { desc: '伏特計用切換開關' }),
    place('AS', 'AS', 'operator', 551, 430, { desc: '安培計用切換開關' }),
    place('TB10D', 'TB4', 'operator', 704, 300),
  ],
  ducts: [
    // 器具板 U 形線槽
    { panel: 'device', x: 290, y: 296, w: 404, h: 32 },
    { panel: 'device', x: 290, y: 296, w: 32, h: 330 },
    { panel: 'device', x: 662, y: 296, w: 32, h: 330 },
    { panel: 'operator', x: 222, y: 304, w: 464, h: 32 },
    { panel: 'operator', x: 654, y: 304, w: 32, h: 326 },
  ],
  passThrough,
  sources: [...abc('TB11'), ...abc('NFB', 'NFB')],
  mustGround: [
    { t: 'PT1.v', text: '比壓器二次側（P2）' },
    { t: 'CT1.l', text: 'CT1 二次側（ℓ）' },
    { t: 'CT2.l', text: 'CT2 二次側（ℓ）' },
  ],
  timerDefaultSec: 5,
  teacherSteps,
  // 接地線線徑依官方材料表（應檢人檢定用材料的綠線與「設備接地線用」O 型壓接端子）
  groundMm2: { E: 5.5, TB2: 5.5, 'TB6.10': 5.5, 'TB7.14': 5.5, default: 2 },
  mainSteps: R(5, 1),
  images: { circuit: circuitImg, layout: layoutImg },
  schematic: Q2_8_SCHEMATIC,
  scene: { kind: 'meter', nfb: 'NFB', load: 'TB2', wh: 'WH', varh: 'VARH', pf: 'PF', vm: 'VM', am: 'AM', vs: 'VS', as: 'AS', pt: ['PT1', 'PT2'], ct: ['CT1', 'CT2'] },
  scenarios: [
    {
      name: 'NFB 未投入：所有儀表都沒有指示',
      steps: [
        { do: 'sel', device: 'VS', pos: 1 }, { do: 'sel', device: 'AS', pos: 1 }, { do: 'wait', ms: 300 },
        { do: 'expect', note: 'NFB 還沒投入：比壓器沒有激磁，伏特計、安培計歸零，瓦時計、乏時計不轉', state: { PT1: false, PT2: false }, meters: { VM: [0, 1], AM: [0, .5], WH: [-.05, .05], VARH: [-.05, .05] } },
      ],
    },
    {
      name: '伏特計：RS、ST、TR 三檔都是 220V',
      steps: [
        { do: 'nfb', on: true }, { do: 'wait', ms: 300 },
        { do: 'expect', note: '投入 NFB：兩只比壓器的一次側各跨兩相而激磁；VS 在 OFF，伏特計沒有指示', state: { PT1: true, PT2: true }, meters: { VM: [0, 1] } },
        { do: 'sel', device: 'VS', pos: 1 }, { do: 'wait', ms: 200 },
        { do: 'expect', note: 'VS 切到 RS：伏特計接 P1-P2（110V），刻度已乘 PT 比，讀 220V', state: {}, meters: { VM: V_OK } },
        { do: 'sel', device: 'VS', pos: 2 }, { do: 'wait', ms: 200 },
        { do: 'expect', note: 'VS 切到 ST：伏特計接 P2-P3，讀 220V', state: {}, meters: { VM: V_OK } },
        { do: 'sel', device: 'VS', pos: 3 }, { do: 'wait', ms: 200 },
        { do: 'expect', note: 'VS 切到 TR：伏特計接 P3-P1，讀 220V（比壓器極性接反會變成 √3 倍或 110V）', state: {}, meters: { VM: V_OK } },
      ],
    },
    {
      name: '安培計：R、S、T 三檔都是負載電流',
      steps: [
        { do: 'nfb', on: true }, { do: 'wait', ms: 300 },
        { do: 'expect', note: 'AS 在 OFF：兩只比流器的二次側都短接到共同回線，安培計沒有指示', state: {}, meters: { AM: [0, .5] } },
        { do: 'sel', device: 'AS', pos: 1 }, { do: 'wait', ms: 200 },
        { do: 'expect', note: 'AS 切到 R：安培計量 R 相，10kVA 負載約 26A（刻度已乘 CT 比）', state: {}, meters: { AM: A_OK } },
        { do: 'sel', device: 'AS', pos: 2 }, { do: 'wait', ms: 200 },
        { do: 'expect', note: 'AS 切到 S：R、T 兩相電流相加就是 S 相，一樣約 26A（有一只比流器極性接反會變成 √3 倍）', state: {}, meters: { AM: A_OK } },
        { do: 'sel', device: 'AS', pos: 3 }, { do: 'wait', ms: 200 },
        { do: 'expect', note: 'AS 切到 T：安培計量 T 相，約 26A', state: {}, meters: { AM: A_OK } },
      ],
    },
    {
      name: '瓦時計、乏時計正轉，功因計指滯後 0.8',
      steps: [
        { do: 'nfb', on: true }, { do: 'wait', ms: 300 },
        { do: 'expect', note: '負載 10kVA、功因 0.8 滯後：瓦時計正轉（8kW）、乏時計正轉（6kvar）、功因計指 LAG 0.8', state: {}, meters: { WH: KW_OK, VARH: KVAR_OK, PF: PF_OK } },
        { do: 'sel', device: 'AS', pos: 2 }, { do: 'sel', device: 'VS', pos: 2 }, { do: 'wait', ms: 200 },
        { do: 'expect', note: '切換 AS、VS 的檔位：電表的讀值不受影響（電流回路沒有被切斷）', state: {}, meters: { WH: KW_OK, VARH: KVAR_OK, PF: PF_OK, VM: V_OK, AM: A_OK } },
        { do: 'nfb', on: false }, { do: 'wait', ms: 300 },
        { do: 'expect', note: '切離 NFB：全部歸零', state: { PT1: false, PT2: false }, meters: { VM: [0, 1], AM: [0, .5], WH: [-.05, .05], VARH: [-.05, .05] } },
      ],
    },
  ],
};
