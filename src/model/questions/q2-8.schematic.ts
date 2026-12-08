/**
 * 第二站第八題 單線圖（依官方電路圖重繪成三線複線圖，改用本模擬器的器具與端子名稱）。
 * 每個符號的腳位綁實體端子，由 q2-8.test.ts 驗證與參考接線電氣一致。
 *   器具本體的端子都已引到各引接端子台（TB5～TB10、TB12），考生接的是端子台上對應的那一格。
 *   R S T 綁在 NFB 負載側（考場已配到 TB1，並另外引到 TB6 的 R S T 給比壓器用）。
 * 整張都是考生要配的：主線路（穿過比流器到負載）、電壓回路（D-F → 比壓器 V-V → P1 P2 P3）、
 * 電流回路（比流器 k → 各電表電流線圈串聯 → 安培計切換開關 → 共同回線）、各處接地。
 */
import type { SchDiagram } from '../schematic';

const XR = 80, XS = 140, XT = 200;        // 主線路三相
const P1 = 150, P2 = 210, P3 = 270;       // 電壓回路三條母線（比壓器二次側）
const MT = 430;                            // 瓦時計、乏時計、功因計那一排（符號中心）
const RET = 760;                           // 電流回路共同回線
const LD = 820;                            // 負載端子 TB2

export const Q2_8_SCHEMATIC: SchDiagram = {
  w: 1500, h: 890,
  syms: [
    // 電源（NFB 負載側，已配到 TB1）
    { id: 'srcR', dev: 'NFB', kind: 'term', x: XR, y: 70, t: ['NFB.A'], label: 'R' },
    { id: 'srcS', dev: 'NFB', kind: 'term', x: XS, y: 70, t: ['NFB.B'], label: 'S' },
    { id: 'srcT', dev: 'NFB', kind: 'term', x: XT, y: 70, t: ['NFB.C'], label: 'T' },
    // 主線路：R、T 兩相各穿過一只比流器（K 電源側、L 負載側），S 相直通
    { id: 'ct1', dev: 'CT1', kind: 'ct', x: XR, y: 620, t: ['CT1.K', 'CT1.L', 'CT1.k', 'CT1.l'], label: 'CT1', left: true },
    { id: 'ct2', dev: 'CT2', kind: 'ct', x: XT, y: 700, t: ['CT2.K', 'CT2.L', 'CT2.k', 'CT2.l'], label: 'CT2', left: true },
    { id: 'ldA', dev: 'TB2', kind: 'term', x: XR, y: LD, t: ['TB2.A'], label: 'A' },
    { id: 'ldB', dev: 'TB2', kind: 'term', x: XS, y: LD, t: ['TB2.B'], label: 'B' },
    { id: 'ldC', dev: 'TB2', kind: 'term', x: XT, y: LD, t: ['TB2.C'], label: 'C' },
    // 電壓回路一次側：R S T → D-F×3 → 兩只比壓器 V-V（PT1 跨 R-S、PT2 跨 S-T）
    { id: 'df1', dev: 'DF1', kind: 'fuse', x: 320, y: P1, t: ['DF1.上', 'DF1.下'], label: 'D-F1' },
    { id: 'df2', dev: 'DF2', kind: 'fuse', x: 320, y: P2, t: ['DF2.上', 'DF2.下'], label: 'D-F2' },
    { id: 'df3', dev: 'DF3', kind: 'fuse', x: 320, y: P3, t: ['DF3.上', 'DF3.下'], label: 'D-F3' },
    { id: 'pt1', dev: 'PT1', kind: 'pt', x: 460, y: 175, t: ['PT1.U', 'PT1.V', 'PT1.u', 'PT1.v'], label: 'PT1' },
    { id: 'pt2', dev: 'PT2', kind: 'pt', x: 460, y: 245, t: ['PT2.U', 'PT2.V', 'PT2.u', 'PT2.v'], label: 'PT2' },
    // 電表：電壓端子在上（接 P1 P2 P3）、電流端子在下（串在比流器二次側）
    { id: 'wh', dev: 'WH', kind: 'wh', x: 640, y: MT, t: ['WH.P1', 'WH.P2', 'WH.P3', 'WH.1S', 'WH.1L', 'WH.3S', 'WH.3L'], label: 'WH', note: '瓦時計' },
    { id: 'varh', dev: 'VARH', kind: 'wh', x: 880, y: MT, t: ['VARH.P1', 'VARH.P2', 'VARH.P3', 'VARH.1S', 'VARH.1L', 'VARH.3S', 'VARH.3L'], label: 'VARH', note: '乏時計' },
    { id: 'pf', dev: 'PF', kind: 'pfm', x: 1100, y: MT, t: ['PF.P2', 'PF.P3', 'PF.1S', 'PF.1L'], label: 'PF', note: '功因計' },
    // 伏特計切換開關 → 伏特計
    { id: 'vs', dev: 'VS', kind: 'vs', x: 1340, y: P2, t: ['VS.R', 'VS.S', 'VS.T', 'VS.V1', 'VS.V2'], label: 'VS' },
    { id: 'vm', dev: 'VM', kind: 'meter', x: 1430, y: P2, t: ['VM.V1', 'VM.V2'], label: 'V' },
    // 安培計切換開關 → 安培計 → 共同回線
    { id: 'as', dev: 'AS', kind: 'as', x: 1340, y: 660, t: ['AS.R', 'AS.T', 'AS.A1', 'AS.A2'], label: 'AS' },
    { id: 'am', dev: 'AM', kind: 'meter', x: 1430, y: 660, t: ['AM.A1', 'AM.A2'], label: 'A' },
    // 接地：比壓器二次側（P2）、比流器二次側（共同回線）與外殼、比壓器外殼、負載外殼、G → E
    { id: 'gP2', dev: 'G_BAR', kind: 'term', x: 560, y: 320, t: ['G_BAR.G5'], label: 'G' },
    { id: 'gPt1', dev: 'PT1', kind: 'term', x: 360, y: 320, t: ['PT1.G'], label: 'PT1 外殼' },
    { id: 'gPt2', dev: 'PT2', kind: 'term', x: 420, y: 320, t: ['PT2.G'], label: 'PT2 外殼' },
    { id: 'gPt', dev: 'G_BAR', kind: 'term', x: 480, y: 320, t: ['G_BAR.G4'], label: 'G' },
    { id: 'gCt', dev: 'G_BAR', kind: 'term', x: 500, y: 810, t: ['G_BAR.G3'], label: 'G' },
    { id: 'gCt1', dev: 'CT1', kind: 'term', x: 560, y: 790, t: ['CT1.G'], label: 'CT1 外殼' },
    { id: 'gCt2', dev: 'CT2', kind: 'term', x: 620, y: 790, t: ['CT2.G'], label: 'CT2 外殼' },
    { id: 'ldG', dev: 'TB2', kind: 'term', x: 260, y: LD, t: ['TB2.G'], label: '負載外殼' },
    { id: 'gLd', dev: 'G_BAR', kind: 'term', x: 320, y: LD, t: ['G_BAR.G2'], label: 'G' },
    { id: 'gBar', dev: 'G_BAR', kind: 'term', x: 720, y: LD, t: ['G_BAR.G1'], label: 'G 端子板' },
    { id: 'gE', dev: 'E', kind: 'term', x: 800, y: LD, t: ['E.E1'], label: 'E' },
  ],
  wires: [
    // 主線路
    [[XR, 70], [XR, 590]], [[XR, 650], [XR, LD]],
    [[XS, 70], [XS, LD]],
    [[XT, 70], [XT, 670]], [[XT, 730], [XT, LD]],
    // 電壓回路一次側
    [[XR, P1], [300, P1]], [[340, P1], [440, P1]],
    [[XS, P2], [300, P2]], [[340, P2], [420, P2]], [[440, 200], [420, 200], [420, 220], [440, 220]],
    [[XT, P3], [300, P3]], [[340, P3], [440, P3]],
    // 二次側 P1 P2 P3（P2＝PT1 的 0V 與 PT2 的 110V 跨接）
    [[480, P1], [1310, P1]],
    [[480, 200], [500, 200], [500, 220], [480, 220]], [[500, P2], [1310, P2]],
    [[480, P3], [1310, P3]],
    // 各電表的電壓端子
    [[600, P1], [600, 370]], [[640, P2], [640, 370]], [[680, P3], [680, 370]],
    [[840, P1], [840, 370]], [[880, P2], [880, 370]], [[920, P3], [920, 370]],
    [[1080, P2], [1080, 370]], [[1120, P3], [1120, 370]],
    // 伏特計
    [[1370, P1], [1430, P1], [1430, 190]], [[1370, P3], [1430, P3], [1430, 230]],
    // R 相電流：CT1 k → WH 1S-1L → VARH 1S-1L → PF 1S-1L → AS/R
    [[110, 605], [580, 605], [580, 490]],
    [[620, 490], [620, 540], [820, 540], [820, 490]],
    [[860, 490], [860, 540], [1080, 540], [1080, 490]],
    [[1120, 490], [1120, 620], [1310, 620]],
    // T 相電流：CT2 k → WH 3S-3L → VARH 3S-3L → AS/T
    [[230, 685], [660, 685], [660, 490]],
    [[700, 490], [700, 570], [900, 570], [900, 490]],
    [[940, 490], [940, 700], [1310, 700]],
    // 安培計與共同回線（回到兩只比流器的 ℓ）
    [[1370, 620], [1430, 620], [1430, 640]],
    [[1430, 680], [1430, RET], [125, RET], [125, 635], [110, 635]],
    [[1370, 700], [1400, 700], [1400, RET]],
    [[230, 715], [260, 715], [260, RET]],
    // 接地
    [[560, P2], [560, 320]],
    [[360, 320], [480, 320]],
    [[500, RET], [500, 810]], [[500, 790], [620, 790]],
    [[260, LD], [320, LD]],
    [[720, LD], [800, LD]],
  ],
  main: {
    syms: [], wires: [], sep: null,
    title: { text: '三相三線式負載 瓦時、乏時、功因、電壓、電流監視盤（全部由考生配線）', x: 800, y: 28 },
    deco: `
<text x="${XS}" y="34" class="sch-sm" text-anchor="middle">3φ 3W 220V</text>
<text x="${XS}" y="48" class="sch-sm" text-anchor="middle">NFB → TB1（已配妥）</text>
<text x="34" y="400" class="sch-sm" transform="rotate(-90 34 400)" text-anchor="middle">主線路 8mm² 黑線</text>
<rect x="50" y="${LD + 16}" width="180" height="26" class="sch-box"/><text x="${XS}" y="${LD + 34}" class="sch-lbl" text-anchor="middle">LOAD 10kVA（TB2）</text>
<text x="252" y="${P1 - 8}" class="sch-sm" text-anchor="middle">TB6 的 R S T</text>
<text x="390" y="110" class="sch-sm" text-anchor="middle">電壓回路 2mm² 紅線</text>
<text x="460" y="126" class="sch-sm" text-anchor="middle">比壓器 V-V 接線　220V / 110V</text>
<text x="530" y="${P1 - 6}" class="sch-lbl">P1</text><text x="530" y="${P2 - 6}" class="sch-lbl">P2</text><text x="530" y="${P3 - 6}" class="sch-lbl">P3</text>
<text x="1260" y="${P1 - 6}" class="sch-sm" text-anchor="end">P1</text><text x="1260" y="${P2 - 6}" class="sch-sm" text-anchor="end">P2</text><text x="1260" y="${P3 - 6}" class="sch-sm" text-anchor="end">P3</text>
<text x="400" y="${605 - 8}" class="sch-sm" text-anchor="middle">R 相電流 2mm² 黑線（CT1 的 k）</text>
<text x="440" y="${685 - 8}" class="sch-sm" text-anchor="middle">T 相電流（CT2 的 k）</text>
<text x="900" y="${RET - 8}" class="sch-sm" text-anchor="middle">共同回線（兩只比流器的 ℓ）</text>
<text x="1390" y="${P1 - 30}" class="sch-sm" text-anchor="middle">伏特計切換開關</text><text x="1390" y="${P1 - 16}" class="sch-sm" text-anchor="middle">OFF／RS／ST／TR</text>
<text x="1390" y="590" class="sch-sm" text-anchor="middle">安培計切換開關</text><text x="1390" y="604" class="sch-sm" text-anchor="middle">OFF／R／S／T</text>
<path d="M552,334 H568 M555,339 H565 M558,344 H562 M560,320 V334" class="sch-gnd"/>
<path d="M472,334 H488 M475,339 H485 M478,344 H482 M480,320 V334" class="sch-gnd"/>
<path d="M492,824 H508 M495,829 H505 M498,834 H502 M500,810 V824" class="sch-gnd"/>
<path d="M312,834 H328 M315,839 H325 M318,844 H322 M320,${LD} V834" class="sch-gnd"/>
<path d="M792,834 H808 M795,839 H805 M798,844 H802 M800,${LD} V834" class="sch-gnd"/>
<text x="760" y="${LD + 44}" class="sch-sm" text-anchor="middle">設備接地 5.5mm² 綠線</text>
<text x="1000" y="${LD + 14}" class="sch-sm">接地都用綠線；比壓器（P2）、比流器（共同回線）的二次側各接地一點。</text>
<text x="1000" y="${LD + 30}" class="sch-sm">器具本體的端子已引到各引接端子台，線接在端子台上。</text>`,
  },
};
