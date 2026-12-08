/**
 * 第二站第五題 單線圖（依官方控制電路圖重繪，改用本模擬器的器具與端子名稱）。
 * 考生要配的有兩塊：左邊「變壓器電源側＋直流煞車主電路」（3.5mm² 黑／藍）、右邊控制電路（含計數器的直流控制線）。
 * 每個符號的腳位綁實體端子，由 q2-5.test.ts 驗證與參考接線電氣一致。
 * 已配妥的主電路（TB1 → NFB → MC → TH-RY → TB2 → 電動機）畫在最左邊。
 */
import type { SchDiagram } from '../schematic';

const P = 70, N0 = 770;   // R 相／T 相母線

export const Q2_5_SCHEMATIC: SchDiagram = {
  w: 1680, h: 800,
  syms: [
    { id: 'srcR', dev: 'NFB', kind: 'src', x: 400, y: P, t: ['NFB.A'], label: 'R' },
    { id: 'srcT', dev: 'NFB', kind: 'src', x: 400, y: N0, t: ['NFB.C'], label: 'T' },
    // 變壓器電源側：NFB/R → D-F1 → 變壓器一次側 → MCB 主接點 → NFB/T
    { id: 'df1', dev: 'DF1', kind: 'fuse', x: 480, y: 130, t: ['DF1.上', 'DF1.下'], label: 'D-F1' },
    { id: 'tr', dev: 'REC', kind: 'coil', x: 520, y: 220, t: ['REC.P1', 'REC.P2'], label: 'Tr', note: '220/24V' },
    { id: 'pole1', dev: 'MCB', kind: 'no', x: 520, y: 300, t: ['MCB.U', 'MCB.R'], note: '主接點', left: true },
    // 直流煞車：整流器 + → MCB 主接點 → 電動機 U-W → D-F2 → MCB 主接點 → 整流器 −
    { id: 'dcP', dev: 'REC', kind: 'term', x: 580, y: 200, t: ['REC.DC+'], label: '+24V' },
    { id: 'dcN', dev: 'REC', kind: 'term', x: 640, y: 200, t: ['REC.DC-'], label: '−' },
    { id: 'pole2', dev: 'MCB', kind: 'no', x: 580, y: 300, t: ['MCB.S', 'MCB.V'], label: '' },
    { id: 'pole3', dev: 'MCB', kind: 'no', x: 640, y: 300, t: ['MCB.T', 'MCB.W'], note: '主接點' },
    { id: 'brake', dev: 'TB2', kind: 'coil', x: 580, y: 400, t: ['TB2.U', 'TB2.W'], label: 'M', note: 'U-W' },
    { id: 'df2', dev: 'DF2', kind: 'fuse', x: 610, y: 460, t: ['DF2.下', 'DF2.上'], label: 'D-F2' },
    // 控制電源保險絲
    { id: 'df3', dev: 'DF3', kind: 'fuse', x: 700, y: P, t: ['DF3.上', 'DF3.下'], label: 'D-F3' },
    { id: 'df4', dev: 'DF4', kind: 'fuse', x: 700, y: N0, t: ['DF4.上', 'DF4.下'], label: 'D-F4' },
    // Y：MCB a
    { id: 'mcbY', dev: 'MCB', kind: 'no', x: 760, y: 200, t: ['MCB.a左上', 'MCB.a左下'], note: 'a左' },
    { id: 'lampY', dev: 'Y', kind: 'lamp', x: 760, y: 630, t: ['Y.X1', 'Y.X2'] },
    // BZ
    { id: 'bz', dev: 'BZ', kind: 'bz', x: 820, y: 500, t: ['BZ.1', 'BZ.2'] },
    // MC 回路：OFF → ON／自保 → X2 b → MCB b → MC、R → TH-RY b
    { id: 'off', dev: 'OFF', kind: 'pb-nc', x: 900, y: 130, t: ['OFF.b上', 'OFF.b下'] },
    { id: 'mcHold', dev: 'MC', kind: 'no', x: 860, y: 230, t: ['MC.a左上', 'MC.a左下'], note: 'a左', left: true },
    { id: 'on', dev: 'ON', kind: 'pb-no', x: 900, y: 230, t: ['ON.a上', 'ON.a下'] },
    { id: 'x2B', dev: 'X2', kind: 'nc', x: 900, y: 330, t: ['X2.1', 'X2.3'], note: '1-3' },
    { id: 'mcbLock', dev: 'MCB', kind: 'nc', x: 900, y: 430, t: ['MCB.b左上', 'MCB.b左下'], note: 'b左' },
    { id: 'mcCoil', dev: 'MC', kind: 'coil', x: 900, y: 630, t: ['MC.A1', 'MC.A2'] },
    { id: 'lampR', dev: 'R', kind: 'lamp', x: 960, y: 630, t: ['R.X1', 'R.X2'] },
    { id: 'th', dev: 'THRY', kind: 'co', x: 900, y: 710, t: ['THRY.c', 'THRY.b', 'THRY.a'], label: 'TH-RY', note: '95 / 96 / 98' },
    // X1 回路：MC a ∥ X1 a → TR1 限時 b → X1；→ MC b → MCB、TR1
    { id: 'mcA', dev: 'MC', kind: 'no', x: 1080, y: 130, t: ['MC.a右上', 'MC.a右下'], note: 'a右', left: true },
    { id: 'x1Hold', dev: 'X1', kind: 'no', x: 1160, y: 130, t: ['X1.1', 'X1.4'], note: '1-4' },
    { id: 'tr1B', dev: 'TR1', kind: 'td-nc', x: 1080, y: 260, t: ['TR1.8', 'TR1.5'], note: '8-5' },
    { id: 'mcB', dev: 'MC', kind: 'nc', x: 1160, y: 260, t: ['MC.b右上', 'MC.b右下'], note: 'b右' },
    { id: 'x1Coil', dev: 'X1', kind: 'coil', x: 1080, y: 630, t: ['X1.2', 'X1.7'], note: '2-7' },
    { id: 'mcbCoil', dev: 'MCB', kind: 'coil', x: 1160, y: 630, t: ['MCB.A1', 'MCB.A2'] },
    { id: 'tr1Coil', dev: 'TR1', kind: 'coil', x: 1220, y: 630, t: ['TR1.2', 'TR1.7'], note: '2-7' },
    // 計數器：電源、+12V → LS → COUNT IN、+12V → TR2 限時 a → RESET IN
    { id: 'cntPwr', dev: 'CNT', kind: 'coil', x: 1300, y: 630, t: ['CNT.AC1', 'CNT.AC2'], label: 'CNT', note: 'AC' },
    { id: 'cntV', dev: 'CNT', kind: 'term', x: 1380, y: 200, t: ['CNT.V+'], label: '+12V' },
    { id: 'ls', dev: 'LS', kind: 'ls-no', x: 1380, y: 300, t: ['LS.c', 'LS.a'], left: true },
    { id: 'cntIn', dev: 'CNT', kind: 'term', x: 1380, y: 380, t: ['CNT.CNT'], label: 'COUNT' },
    { id: 'tr2A', dev: 'TR2', kind: 'td-no', x: 1450, y: 300, t: ['TR2.8', 'TR2.6'], note: '8-6' },
    { id: 'cntRst', dev: 'CNT', kind: 'term', x: 1450, y: 380, t: ['CNT.RST'], label: 'RESET' },
    // 計數器輸出接點 → X2、TR2
    { id: 'cntOut', dev: 'CNT', kind: 'no', x: 1560, y: 130, t: ['CNT.c', 'CNT.a'], label: '計數器', note: 'c-a' },
    { id: 'x2Coil', dev: 'X2', kind: 'coil', x: 1560, y: 630, t: ['X2.2', 'X2.7'], note: '2-7' },
    { id: 'tr2Coil', dev: 'TR2', kind: 'coil', x: 1620, y: 630, t: ['TR2.2', 'TR2.7'], note: '2-7' },
    // 電動機設備接地：TB 的 G 格（下排已引到電動機外殼）→ G 端子板，由考生配線
    { id: 'gMT', dev: 'TB2', kind: 'term', x: 54, y: 500, t: ['TB2.G'], label: 'TB2 G' },
    { id: 'gMB', dev: 'G_BAR', kind: 'term', x: 54, y: 530, t: ['G_BAR.G1'], label: 'G 端子板' },
  ],
  wires: [
    // NFB/R、NFB/T（保險絲之前）
    [[400, P], [680, P]], [[400, N0], [680, N0]],
    // 變壓器電源側
    [[440, P], [440, 130], [460, 130]], [[500, 130], [520, 130], [520, 200]], [[520, 240], [520, 280]], [[520, 320], [520, N0]],
    // 直流煞車
    [[580, 200], [580, 280]], [[580, 320], [580, 380]], [[580, 420], [580, 460], [590, 460]],
    [[630, 460], [640, 460], [640, 320]], [[640, 200], [640, 280]],
    // 控制母線（保險絲之後）
    [[720, P], [1560, P]], [[720, N0], [1620, N0]],
    // Y
    [[760, P], [760, 180]], [[760, 220], [760, 610]], [[760, 650], [760, N0]],
    // BZ → TH-RY a
    [[820, P], [820, 480]], [[820, 520], [820, 660], [886, 660], [886, 690]],
    // MC 回路
    [[900, P], [900, 110]], [[900, 150], [900, 210]], [[860, 180], [900, 180]], [[860, 180], [860, 210]],
    [[860, 250], [860, 280]], [[900, 250], [900, 310]], [[860, 280], [900, 280]],
    [[900, 350], [900, 410]], [[900, 450], [900, 610]], [[900, 570], [960, 570], [960, 610]],
    [[900, 650], [900, 670], [914, 670], [914, 690]], [[960, 650], [960, 670], [914, 670]],
    [[900, 730], [900, N0]],
    // X1 回路
    [[1080, P], [1080, 110]], [[1160, P], [1160, 110]],
    [[1080, 150], [1080, 240]], [[1160, 150], [1160, 240]], [[1080, 190], [1160, 190]],
    [[1080, 280], [1080, 610]], [[1080, 650], [1080, N0]],
    [[1160, 280], [1160, 610]], [[1160, 560], [1220, 560], [1220, 610]], [[1160, 650], [1160, N0]], [[1220, 650], [1220, N0]],
    // 計數器
    [[1300, P], [1300, 610]], [[1300, 650], [1300, N0]],
    [[1380, 200], [1380, 280]], [[1380, 320], [1380, 380]],
    [[1380, 240], [1450, 240], [1450, 280]], [[1450, 320], [1450, 380]],
    [[1560, P], [1560, 110]], [[1560, 150], [1560, 610]], [[1560, 560], [1620, 560], [1620, 610]],
    [[1560, 650], [1560, N0]], [[1620, 650], [1620, N0]],
    // 電動機設備接地
    [[54, 500], [54, 530]],
  ],
  main: {
    syms: [
      { id: 'tb1R', dev: 'TB1', kind: 'term', x: 100, y: 58, t: ['TB1.A'], label: 'R' },
      { id: 'tb1S', dev: 'TB1', kind: 'term', x: 160, y: 58, t: ['TB1.B'], label: 'S' },
      { id: 'tb1T', dev: 'TB1', kind: 'term', x: 220, y: 58, t: ['TB1.C'], label: 'T' },
      { id: 'nfb1', dev: 'NFB', kind: 'breaker', x: 100, y: 110, t: ['NFB.電源A', 'NFB.A'], label: '' },
      { id: 'nfb2', dev: 'NFB', kind: 'breaker', x: 160, y: 110, t: ['NFB.電源B', 'NFB.B'], label: '' },
      { id: 'nfb3', dev: 'NFB', kind: 'breaker', x: 220, y: 110, t: ['NFB.電源C', 'NFB.C'], label: 'NFB' },
      { id: 'mcA', dev: 'MC', kind: 'main-no', x: 100, y: 240, t: ['MC.R', 'MC.U'], label: '' },
      { id: 'mcB', dev: 'MC', kind: 'main-no', x: 160, y: 240, t: ['MC.S', 'MC.V'], label: '' },
      { id: 'mcC', dev: 'MC', kind: 'main-no', x: 220, y: 240, t: ['MC.T', 'MC.W'], label: 'MC' },
      { id: 'thA', dev: 'THRY', kind: 'heater', x: 100, y: 340, t: ['THRY.L1', 'THRY.T1'], label: '' },
      { id: 'thB', dev: 'THRY', kind: 'heater', x: 160, y: 340, t: ['THRY.L2', 'THRY.T2'], label: '' },
      { id: 'thC', dev: 'THRY', kind: 'heater', x: 220, y: 340, t: ['THRY.L3', 'THRY.T3'], label: 'TH-RY' },
      { id: 'tb2U', dev: 'TB2', kind: 'term', x: 100, y: 430, t: ['TB2.U'], label: 'U' },
      { id: 'tb2V', dev: 'TB2', kind: 'term', x: 160, y: 430, t: ['TB2.V'], label: 'V' },
      { id: 'tb2W', dev: 'TB2', kind: 'term', x: 220, y: 430, t: ['TB2.W'], label: 'W' },
      { id: 'm', dev: 'TB2', kind: 'motor3', x: 160, y: 500, t: ['M.U', 'M.V', 'M.W'], label: 'M' },
    ],
    wires: [
      [[100, 58], [100, 90]], [[160, 58], [160, 90]], [[220, 58], [220, 90]],
      [[100, 130], [100, 220]], [[160, 130], [160, 220]], [[220, 130], [220, 220]],
      [[100, 260], [100, 320]], [[160, 260], [160, 320]], [[220, 260], [220, 320]],
      [[100, 360], [100, 430]], [[160, 360], [160, 430]], [[220, 360], [220, 430]],
      [[100, 430], [144, 484]], [[160, 430], [160, 478]], [[220, 430], [176, 484]],
    ],
    deco: `
<text x="170" y="28" class="sch-title">主電路（考場已配妥）</text>
<rect x="75" y="45" width="170" height="26" class="sch-box"/><text x="252" y="63" class="sch-lbl">TB1</text>
<path d="M110,110 H230" class="sch-link"/>
<rect x="75" y="418" width="170" height="24" class="sch-box"/><text x="252" y="435" class="sch-lbl">TB2</text>
<text x="160" y="550" class="sch-sm" text-anchor="middle">3HP 沖床機電動機</text>
<path d="M138,500 H54" class="sch-deco"/>
<path d="M54,530 V540 M46,540 H62 M49,544 H59 M52,548 H56" class="sch-gnd"/>
<text x="170" y="600" class="sch-sm" text-anchor="middle">右邊兩塊由考生配線：</text>
<text x="170" y="616" class="sch-sm" text-anchor="middle">變壓器電源側（黑）、直流煞車（藍）接到 TB2 的 U、W</text>
<text x="170" y="632" class="sch-sm" text-anchor="middle">控制電路（黃）</text>`,
  },
};
