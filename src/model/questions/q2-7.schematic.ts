/**
 * 第二站第七題 單線圖（依官方控制電路圖重繪，改用本模擬器的器具與端子名稱）。
 * 控制電路：每個符號的腳位綁實體端子，由 q2-7.test.ts 驗證與參考接線電氣一致。
 *   LSA／LSB／TM 是 ATS 盤內元件，經 TB2 → PVC 管 → 控制箱 TB1 引過來，考生接的是 TB1 上同名的端子。
 *   電源符號同理綁在來源本體（A1／C1＝NFB1 負載側、A2／C2＝NFB2 負載側、A＝D-F 之後、C＝Y2），實際都在 TB1 上接。
 * 主電路（ATS 盤，考場已配妥）：TB5 → NFB1 → ATS 常用側、TB6 → NFB2 → ATS 備用側 → 負載，畫成示意。
 */
import type { SchDiagram } from '../schematic';

const P = 110, F = 70;      // 上母線（常用側 L1／備用側經 X1 b 接點之後）、備用側 D-F 之後那一小段
const N0 = 780, CB = 690;   // 下母線（左：常用 C1 相；右：備用 C2 相）、TM／Y1 的共同回路
const K = 620;              // 線圈、指示燈那一排
const M = 360;              // TM／Y1 上端的共同節點（LSA b、LSB b 之後）

export const Q2_7_SCHEMATIC: SchDiagram = {
  w: 2000, h: 840,
  syms: [
    // 常用電源：A1 → D-F → 上母線；C1 → D-F → 下母線
    { id: 'srcA1', dev: 'NFB1', kind: 'src', x: 430, y: P, t: ['NFB1.A'], label: 'A1' },
    { id: 'df1', dev: 'DF1', kind: 'fuse', x: 480, y: P, t: ['DF1.上', 'DF1.下'], label: 'D-F' },
    { id: 'srcC1', dev: 'NFB1', kind: 'src', x: 430, y: N0, t: ['NFB1.C'], label: 'C1' },
    { id: 'df2', dev: 'DF2', kind: 'fuse', x: 480, y: N0, t: ['DF2.上', 'DF2.下'], label: 'D-F' },
    { id: 'x1Coil', dev: 'X1', kind: 'coil', x: 560, y: K, t: ['X1.2', 'X1.7'], note: '2-7' },
    { id: 'tr1Coil', dev: 'TR1', kind: 'coil', x: 630, y: K, t: ['TR1.2', 'TR1.7'], note: '2-7' },
    { id: 'tr2Coil', dev: 'TR2', kind: 'coil', x: 700, y: K, t: ['TR2.2', 'TR2.7'], note: '2-7' },
    { id: 'tr2A', dev: 'TR2', kind: 'td-no', x: 770, y: 210, t: ['TR2.8', 'TR2.6'], note: '8-6' },
    { id: 'x2Coil', dev: 'X2', kind: 'coil', x: 770, y: K, t: ['X2.2', 'X2.7'], note: '2-7' },
    // 切回常用側：X2 a → LSA（b：還沒到常用側 → TM；a：已在常用側 → W、TR3）
    { id: 'x2A', dev: 'X2', kind: 'no', x: 870, y: 160, t: ['X2.1', 'X2.4'], note: '1-4' },
    { id: 'lsaA', dev: 'ATS', kind: 'ls-no', x: 870, y: 290, t: ['ATS.LSAc', 'ATS.LSAa'], label: 'LSA', note: 'c-a' },
    { id: 'tr3Coil', dev: 'TR3', kind: 'coil', x: 870, y: K, t: ['TR3.2', 'TR3.7'], note: '2-7' },
    { id: 'lampW', dev: 'W', kind: 'lamp', x: 940, y: K, t: ['W.X1', 'W.X2'] },
    { id: 'lsaB', dev: 'ATS', kind: 'ls-nc', x: 980, y: 290, t: ['ATS.LSAc', 'ATS.LSAb'], label: 'LSA', note: 'c-b' },
    // 切換馬達 TM ∥ Y1（切換中），回路由 X2 a（接常用 C1）或 X3 a（接備用 C2）接通
    { id: 'tm', dev: 'ATS', kind: 'coil', x: 1050, y: K, t: ['ATS.TM1', 'ATS.TM2'], label: 'TM' },
    { id: 'lampY1', dev: 'Y1', kind: 'lamp', x: 1120, y: K, t: ['Y1.X1', 'Y1.X2'] },
    { id: 'x2R', dev: 'X2', kind: 'no', x: 1010, y: 735, t: ['X2.5', 'X2.8'], note: '8-5', left: true },
    { id: 'x3R', dev: 'X3', kind: 'no', x: 1160, y: 735, t: ['X3.5', 'X3.8'], note: '8-5' },
    // 切到備用側：X3 a → LSB（b：還沒到備用側 → TM；a：已在備用側 → R）
    { id: 'lsbB', dev: 'ATS', kind: 'ls-nc', x: 1180, y: 290, t: ['ATS.LSBc', 'ATS.LSBb'], label: 'LSB', note: 'c-b', left: true },
    { id: 'x3A', dev: 'X3', kind: 'no', x: 1290, y: 160, t: ['X3.1', 'X3.4'], note: '1-4' },
    { id: 'lsbA', dev: 'ATS', kind: 'ls-no', x: 1290, y: 290, t: ['ATS.LSBc', 'ATS.LSBa'], label: 'LSB', note: 'c-a' },
    { id: 'lampR', dev: 'R', kind: 'lamp', x: 1290, y: K, t: ['R.X1', 'R.X2'] },
    { id: 'tr4A', dev: 'TR4', kind: 'td-no', x: 1390, y: 210, t: ['TR4.8', 'TR4.6'], note: '8-6' },
    { id: 'x3Coil', dev: 'X3', kind: 'coil', x: 1390, y: K, t: ['X3.2', 'X3.7'], note: '2-7' },
    { id: 'tr4Coil', dev: 'TR4', kind: 'coil', x: 1460, y: K, t: ['TR4.2', 'TR4.7'], note: '2-7' },
    // 備用電源：A2 → D-F → X4；再經 X1 b（常用電源有電時切斷）→ 備用側母線
    { id: 'x1B', dev: 'X1', kind: 'nc', x: 1530, y: 90, t: ['X1.1', 'X1.3'], note: '1-3', left: true },
    { id: 'x4Coil', dev: 'X4', kind: 'coil', x: 1600, y: K, t: ['X4.2', 'X4.7'], note: '2-7' },
    { id: 'df3', dev: 'DF3', kind: 'fuse', x: 1700, y: F, t: ['DF3.下', 'DF3.上'], label: 'D-F' },
    { id: 'tA2', dev: 'NFB2', kind: 'term', x: 1750, y: F, t: ['NFB2.A'], label: 'A2' },
    { id: 'df4', dev: 'DF4', kind: 'fuse', x: 1700, y: N0, t: ['DF4.下', 'DF4.上'], label: 'D-F' },
    { id: 'tC2', dev: 'NFB2', kind: 'term', x: 1750, y: N0, t: ['NFB2.C'], label: 'C2' },
    // 發電機起動回路（模擬）：A →（TR1 斷電延遲 b ∥ X4 a）→ TR3 限時 b → C
    { id: 'srcA', dev: 'DF5', kind: 'src', x: 1840, y: 150, t: ['DF5.下'], label: 'A' },
    { id: 'tr1B', dev: 'TR1', kind: 'tf-nc', x: 1870, y: 220, t: ['TR1.8', 'TR1.5'], note: '8-5' },
    { id: 'x4A', dev: 'X4', kind: 'no', x: 1950, y: 220, t: ['X4.1', 'X4.4'], note: '1-4' },
    { id: 'tr3B', dev: 'TR3', kind: 'td-nc', x: 1910, y: 360, t: ['TR3.8', 'TR3.5'], note: '8-5' },
    { id: 'srcC', dev: 'Y2', kind: 'src', x: 1840, y: 440, t: ['Y2.X1'], label: 'C' },
  ],
  wires: [
    // 常用側母線
    [[430, P], [460, P]], [[500, P], [870, P]],
    [[430, N0], [460, N0]], [[500, N0], [1010, N0]],
    [[560, P], [560, K - 20]], [[560, K + 20], [560, N0]],
    [[630, P], [630, K - 20]], [[630, K + 20], [630, N0]],
    [[700, P], [700, K - 20]], [[700, K + 20], [700, N0]],
    [[770, P], [770, 190]], [[770, 230], [770, K - 20]], [[770, K + 20], [770, N0]],
    // X2 a → LSA
    [[870, P], [870, 140]], [[870, 180], [870, 270]], [[870, 210], [980, 210], [980, 270]],
    [[870, 310], [870, K - 20]], [[870, K + 20], [870, N0]],
    [[870, 420], [940, 420], [940, K - 20]], [[940, K + 20], [940, N0]],
    // TM、Y1
    [[980, 310], [980, M], [1180, M], [1180, 310]],
    [[1050, M], [1050, K - 20]], [[1120, M], [1120, K - 20]],
    [[1050, K + 20], [1050, CB]], [[1120, K + 20], [1120, CB]], [[1010, CB], [1160, CB]],
    [[1010, CB], [1010, 715]], [[1010, 755], [1010, N0]],
    [[1160, CB], [1160, 715]], [[1160, 755], [1160, N0]],
    // X3 a → LSB
    [[1290, 210], [1180, 210], [1180, 270]],
    [[1290, P], [1290, 140]], [[1290, 180], [1290, 270]],
    [[1290, 310], [1290, K - 20]], [[1290, K + 20], [1290, N0]],
    // 備用側母線
    [[1290, P], [1530, P]],
    [[1390, P], [1390, 190]], [[1390, 230], [1390, K - 20]], [[1390, K + 20], [1390, N0]],
    [[1460, P], [1460, K - 20]], [[1460, K + 20], [1460, N0]],
    [[1530, F], [1680, F]], [[1720, F], [1750, F]],
    [[1600, F], [1600, K - 20]], [[1600, K + 20], [1600, N0]],
    [[1160, N0], [1680, N0]], [[1720, N0], [1750, N0]],
    // 發電機起動回路
    [[1840, 150], [1950, 150]], [[1870, 150], [1870, 200]], [[1950, 150], [1950, 200]],
    [[1870, 240], [1870, 290], [1950, 290], [1950, 240]],
    [[1910, 290], [1910, 340]], [[1910, 380], [1910, 440], [1840, 440]],
  ],
  main: {
    // ATS 盤（考場已配妥）：兩路 3φ3W 220V 各經 NFB 到 ATS，ATS 只會有一側閉合
    syms: [
      { id: 'tb5A', dev: 'TB5', kind: 'term', x: 40, y: 80, t: ['TB5.A'], label: 'A' },
      { id: 'tb5B', dev: 'TB5', kind: 'term', x: 70, y: 80, t: ['TB5.B'], label: 'B' },
      { id: 'tb5C', dev: 'TB5', kind: 'term', x: 100, y: 80, t: ['TB5.C'], label: 'C' },
      { id: 'tb6A', dev: 'TB6', kind: 'term', x: 180, y: 80, t: ['TB6.A'], label: 'A' },
      { id: 'tb6B', dev: 'TB6', kind: 'term', x: 210, y: 80, t: ['TB6.B'], label: 'B' },
      { id: 'tb6C', dev: 'TB6', kind: 'term', x: 240, y: 80, t: ['TB6.C'], label: 'C' },
      { id: 'n1A', dev: 'NFB1', kind: 'breaker', x: 40, y: 200, t: ['NFB1.電源A', 'NFB1.A'], label: '' },
      { id: 'n1B', dev: 'NFB1', kind: 'breaker', x: 70, y: 200, t: ['NFB1.電源B', 'NFB1.B'], label: '' },
      { id: 'n1C', dev: 'NFB1', kind: 'breaker', x: 100, y: 200, t: ['NFB1.電源C', 'NFB1.C'], label: 'NFB1' },
      { id: 'n2A', dev: 'NFB2', kind: 'breaker', x: 180, y: 200, t: ['NFB2.電源A', 'NFB2.A'], label: '' },
      { id: 'n2B', dev: 'NFB2', kind: 'breaker', x: 210, y: 200, t: ['NFB2.電源B', 'NFB2.B'], label: '' },
      { id: 'n2C', dev: 'NFB2', kind: 'breaker', x: 240, y: 200, t: ['NFB2.電源C', 'NFB2.C'], label: 'NFB2' },
      // 發電機模擬回路的另一半：TB6 A → D-F → TB2 → 控制箱 A；控制箱 C → TB2 → Y2 → TB6 C
      { id: 'df5', dev: 'DF5', kind: 'fuse', x: 290, y: 105, t: ['DF5.上', 'DF5.下'], label: 'D-F' },
      { id: 'tb2A', dev: 'TB2', kind: 'term', x: 330, y: 105, t: ['TB2.A'], label: 'A' },
      { id: 'lampY2', dev: 'Y2', kind: 'lamp', x: 290, y: 150, t: ['Y2.X2', 'Y2.X1'] },
      { id: 'tb2C', dev: 'TB2', kind: 'term', x: 330, y: 170, t: ['TB2.C'], label: 'C' },
      // 控制電源取出點（NFB 二次側）→ TB2 → 控制箱 TB1
      { id: 'tb2A1', dev: 'TB2', kind: 'term', x: 135, y: 245, t: ['TB2.A1'], label: 'A1' },
      { id: 'tb2C1', dev: 'TB2', kind: 'term', x: 135, y: 264, t: ['TB2.C1'], label: 'C1' },
      { id: 'tb2A2', dev: 'TB2', kind: 'term', x: 275, y: 245, t: ['TB2.A2'], label: 'A2' },
      { id: 'tb2C2', dev: 'TB2', kind: 'term', x: 275, y: 264, t: ['TB2.C2'], label: 'C2' },
      // ATS 主接點（常用側／備用側，機械連動；主接點不在模擬器的端子裡，腳位名稱只供圖面用）
      { id: 'atsA1', dev: 'ATS', kind: 'main-no', x: 40, y: 350, t: ['ATS.A入1', 'ATS.A出1'], label: '' },
      { id: 'atsA2', dev: 'ATS', kind: 'main-no', x: 70, y: 350, t: ['ATS.A入2', 'ATS.A出2'], label: '' },
      { id: 'atsA3', dev: 'ATS', kind: 'main-no', x: 100, y: 350, t: ['ATS.A入3', 'ATS.A出3'], label: '' },
      { id: 'atsB1', dev: 'ATS', kind: 'main-no', x: 180, y: 350, t: ['ATS.B入1', 'ATS.B出1'], label: '' },
      { id: 'atsB2', dev: 'ATS', kind: 'main-no', x: 210, y: 350, t: ['ATS.B入2', 'ATS.B出2'], label: '' },
      { id: 'atsB3', dev: 'ATS', kind: 'main-no', x: 240, y: 350, t: ['ATS.B入3', 'ATS.B出3'], label: '' },
      { id: 'loadA', dev: 'ATS', kind: 'term', x: 40, y: 500, t: ['ATS.負載A'], label: '' },
      { id: 'loadB', dev: 'ATS', kind: 'term', x: 70, y: 500, t: ['ATS.負載B'], label: '' },
      { id: 'loadC', dev: 'ATS', kind: 'term', x: 100, y: 500, t: ['ATS.負載C'], label: '' },
    ],
    wires: [
      [[40, 80], [40, 180]], [[70, 80], [70, 180]], [[100, 80], [100, 180]],
      [[180, 80], [180, 180]], [[210, 80], [210, 180]], [[240, 80], [240, 180]],
      [[180, 105], [270, 105]], [[310, 105], [330, 105]],
      [[240, 130], [290, 130]], [[290, 170], [330, 170]],
      [[40, 220], [40, 330]], [[70, 220], [70, 330]], [[100, 220], [100, 330]],
      [[180, 220], [180, 330]], [[210, 220], [210, 330]], [[240, 220], [240, 330]],
      [[40, 245], [135, 245]], [[100, 264], [135, 264]],
      [[180, 245], [275, 245]], [[240, 264], [275, 264]],
      [[40, 370], [40, 500]], [[70, 370], [70, 500]], [[100, 370], [100, 500]],
      [[180, 370], [180, 420], [40, 420]], [[210, 370], [210, 440], [70, 440]], [[240, 370], [240, 460], [100, 460]],
    ],
    deco: `
<text x="185" y="28" class="sch-title">ATS 主線路（考場已配妥）</text>
<text x="70" y="48" class="sch-sm" text-anchor="middle">常用電源（市電）</text>
<text x="210" y="48" class="sch-sm" text-anchor="middle">備用電源（發電機）</text>
<text x="70" y="60" class="sch-sm" text-anchor="middle">3φ 3W 220V　TB5</text>
<text x="210" y="60" class="sch-sm" text-anchor="middle">3φ 3W 220V　TB6</text>
<path d="M50,200 H90 M190,200 H230" class="sch-link"/>
<text x="340" y="121" class="sch-sm" text-anchor="middle">→ TB1</text><text x="340" y="186" class="sch-sm" text-anchor="middle">→ TB1</text>
<text x="158" y="285" class="sch-sm" text-anchor="middle">TB2 → 控制箱 TB1</text>
<rect x="14" y="300" width="342" height="250" class="sch-box" stroke-dasharray="6 4"/>
<text x="22" y="316" class="sch-lbl">ATS 自動切換開關</text>
<path d="M110,350 H170 M250,350 H300 V396" class="sch-link"/>
<circle cx="300" cy="412" r="15" class="sch-box"/><text x="300" y="416" class="sch-lbl" text-anchor="middle">TM</text>
<text x="300" y="442" class="sch-sm" text-anchor="middle">切換馬達</text>
<text x="70" y="336" class="sch-sm" text-anchor="middle">常用側 A</text><text x="210" y="336" class="sch-sm" text-anchor="middle">備用側 B</text>
<rect x="22" y="506" width="96" height="24" class="sch-box"/><text x="70" y="523" class="sch-lbl" text-anchor="middle">LOAD 負載</text>
<text x="185" y="576" class="sch-sm" text-anchor="middle">TM 轉動時帶著兩側主接點一起切換，同一時間只有一側閉合；</text>
<text x="185" y="590" class="sch-sm" text-anchor="middle">切到定位時壓到 LSA（常用側）或 LSB（備用側），TM 自己斷電停住。</text>
<text x="185" y="620" class="sch-sm" text-anchor="middle">LSA／LSB／TM 的接線都已引到 TB2，</text>
<text x="185" y="634" class="sch-sm" text-anchor="middle">再經 PVC 導線管到控制箱 TB1（同名端子）。</text>
<rect x="842" y="250" width="486" height="82" class="sch-link"/>
<rect x="1028" y="598" width="44" height="44" class="sch-link"/>
<text x="1080" y="347" class="sch-sm" text-anchor="middle">ATS 盤內元件（經 TB2、TB1 引接）</text>
<text x="1905" y="128" class="sch-sm" text-anchor="middle">A ← D-F ← 發電機電源 TB6</text>
<text x="1905" y="466" class="sch-sm" text-anchor="middle">C → Y2 發電機模擬指示燈</text>
<text x="1905" y="96" class="sch-lbl" text-anchor="middle">發電機起動回路（模擬）</text>`,
  },
};
