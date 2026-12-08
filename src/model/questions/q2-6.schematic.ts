/**
 * 第二站第六題 單線圖（依官方控制電路圖重繪，改用本模擬器的器具與端子名稱）。
 * 控制電路：每個符號的腳位綁實體端子，由 q2-6.test.ts 驗證與參考接線電氣一致。
 * 主電路（單相 220V：TB1 → NFB → MCF／MCR 可逆 → TH-RY → TB2 → 電動機）已配妥，畫成簡化的正逆轉示意。
 */
import type { SchDiagram } from '../schematic';

const P = 70, N0 = 770;   // R 相（EMS 之後）／S 相（TH-RY b 之後）母線
const N1 = 240, N2 = 240; // TR1／TR2 的自保節點
const D1 = 200, D2 = 340; // 開門、關門回路的並聯節點

export const Q2_6_SCHEMATIC: SchDiagram = {
  w: 1800, h: 800,
  syms: [
    // 電源：R → D-F → EMS(b) → 上母線；S → D-F → TH-RY(b) → 下母線
    { id: 'srcR', dev: 'NFB', kind: 'src', x: 400, y: P, t: ['NFB.A'], label: 'R' },
    { id: 'df1', dev: 'DF1', kind: 'fuse', x: 450, y: P, t: ['DF1.上', 'DF1.下'], label: 'D-F' },
    { id: 'ems', dev: 'EMS', kind: 'ems', x: 520, y: P, t: ['EMS.b上', 'EMS.b下'] },
    { id: 'srcS', dev: 'NFB', kind: 'src', x: 400, y: 730, t: ['NFB.B'], label: 'S' },
    { id: 'df2', dev: 'DF2', kind: 'fuse', x: 450, y: 730, t: ['DF2.上', 'DF2.下'], label: 'D-F' },
    { id: 'th', dev: 'THRY', kind: 'trip-nc', x: 500, y: 690, t: ['THRY.b', 'THRY.c'], label: 'TH-RY', note: '96-95' },
    // 光電開關電源（接在 EMS 之前）
    { id: 'ph1Pwr', dev: 'PH1', kind: 'coil', x: 580, y: 630, t: ['PH1.V1', 'PH1.V2'], label: 'PH1', note: '電源' },
    { id: 'ph2Pwr', dev: 'PH2', kind: 'coil', x: 620, y: 630, t: ['PH2.V1', 'PH2.V2'], label: 'PH2' },
    // 光電開關配線板接地（兩組已並聯引接到 TB5）→ G 端子板
    { id: 'gnd', dev: 'G_BAR', kind: 'term', x: 440, y: 520, t: ['G_BAR.G1'], label: 'G' },
    { id: 'phG1', dev: 'PH1', kind: 'term', x: 470, y: 520, t: ['PH1.G'], label: 'PH1' },
    { id: 'phG2', dev: 'PH2', kind: 'term', x: 500, y: 520, t: ['PH2.G'], label: 'PH2' },
    // 歡迎光臨：X3 a → [TR1 限時 a → X1] [TR1 限時 b → X2 b → Y1] [TR1]；自保 TR3 限時 b → TR1 瞬時 a
    { id: 'x3A', dev: 'X3', kind: 'no', x: 680, y: 130, t: ['X3.1', 'X3.3'], note: '1-3' },
    { id: 'tr1A', dev: 'TR1', kind: 'td-no', x: 680, y: 300, t: ['TR1.8', 'TR1.6'], note: '8-6' },
    { id: 'x1Coil', dev: 'X1', kind: 'coil', x: 680, y: 630, t: ['X1.2', 'X1.7'], note: '2-7' },
    { id: 'tr1B', dev: 'TR1', kind: 'td-nc', x: 750, y: 300, t: ['TR1.8', 'TR1.5'], note: '8-5' },
    { id: 'x2B', dev: 'X2', kind: 'nc', x: 750, y: 400, t: ['X2.8', 'X2.6'], note: '8-6' },
    { id: 'lampY1', dev: 'Y1', kind: 'lamp', x: 750, y: 630, t: ['Y1.X1', 'Y1.X2'] },
    { id: 'tr3B', dev: 'TR3', kind: 'td-nc', x: 820, y: 120, t: ['TR3.8', 'TR3.5'], note: '8-5' },
    { id: 'tr1I', dev: 'TR1', kind: 'no', x: 820, y: 190, t: ['TR1.1', 'TR1.3'], note: '瞬時 1-3' },
    { id: 'tr1Coil', dev: 'TR1', kind: 'coil', x: 820, y: 630, t: ['TR1.2', 'TR1.7'], note: '2-7' },
    { id: 'x1A', dev: 'X1', kind: 'no', x: 900, y: 130, t: ['X1.1', 'X1.4'], note: '1-4' },
    { id: 'tr3Coil', dev: 'TR3', kind: 'coil', x: 900, y: 630, t: ['TR3.2', 'TR3.7'], note: '2-7' },
    // 謝謝光臨（對稱）
    { id: 'x4A', dev: 'X4', kind: 'no', x: 980, y: 130, t: ['X4.1', 'X4.3'], note: '1-3' },
    { id: 'tr2A', dev: 'TR2', kind: 'td-no', x: 980, y: 300, t: ['TR2.8', 'TR2.6'], note: '8-6' },
    { id: 'x2Coil', dev: 'X2', kind: 'coil', x: 980, y: 630, t: ['X2.2', 'X2.7'], note: '2-7' },
    { id: 'tr2B', dev: 'TR2', kind: 'td-nc', x: 1050, y: 300, t: ['TR2.8', 'TR2.5'], note: '8-5' },
    { id: 'x1B', dev: 'X1', kind: 'nc', x: 1050, y: 400, t: ['X1.8', 'X1.6'], note: '8-6' },
    { id: 'lampY2', dev: 'Y2', kind: 'lamp', x: 1050, y: 630, t: ['Y2.X1', 'Y2.X2'] },
    { id: 'tr4B', dev: 'TR4', kind: 'td-nc', x: 1120, y: 120, t: ['TR4.8', 'TR4.5'], note: '8-5' },
    { id: 'tr2I', dev: 'TR2', kind: 'no', x: 1120, y: 190, t: ['TR2.1', 'TR2.3'], note: '瞬時 1-3' },
    { id: 'tr2Coil', dev: 'TR2', kind: 'coil', x: 1120, y: 630, t: ['TR2.2', 'TR2.7'], note: '2-7' },
    { id: 'x2A', dev: 'X2', kind: 'no', x: 1200, y: 130, t: ['X2.1', 'X2.4'], note: '1-4' },
    { id: 'tr4Coil', dev: 'TR4', kind: 'coil', x: 1200, y: 630, t: ['TR4.2', 'TR4.7'], note: '2-7' },
    // 光電開關接點 → X3、X4
    { id: 'ph1', dev: 'PH1', kind: 'ph-no', x: 1270, y: 130, t: ['PH1.c', 'PH1.a'] },
    { id: 'x3Coil', dev: 'X3', kind: 'coil', x: 1270, y: 630, t: ['X3.2', 'X3.10'], note: '2-10' },
    { id: 'ph2', dev: 'PH2', kind: 'ph-no', x: 1340, y: 130, t: ['PH2.c', 'PH2.a'] },
    { id: 'x4Coil', dev: 'X4', kind: 'coil', x: 1340, y: 630, t: ['X4.2', 'X4.10'], note: '2-10' },
    // 開門：LS1 b → (X3 a ∥ X4 a ∥ MCF a) → MCR b → MCF、R1
    { id: 'ls1B', dev: 'LS1', kind: 'ls-nc', x: 1440, y: 130, t: ['LS1.c', 'LS1.b'], note: 'c-b' },
    { id: 'x3D', dev: 'X3', kind: 'no', x: 1410, y: 280, t: ['X3.6', 'X3.7'], note: '6-7', left: true },
    { id: 'x4D', dev: 'X4', kind: 'no', x: 1470, y: 280, t: ['X4.6', 'X4.7'], label: '' },
    { id: 'mcfHold', dev: 'MCF', kind: 'no', x: 1530, y: 280, t: ['MCF.a左上', 'MCF.a左下'], note: 'a左' },
    { id: 'mcrLock', dev: 'MCR', kind: 'nc', x: 1440, y: 420, t: ['MCR.b左上', 'MCR.b左下'], note: 'b左' },
    { id: 'mcfCoil', dev: 'MCF', kind: 'coil', x: 1440, y: 630, t: ['MCF.A1', 'MCF.A2'] },
    { id: 'lampR1', dev: 'R1', kind: 'lamp', x: 1500, y: 630, t: ['R1.X1', 'R1.X2'] },
    // 門全開：LS1 a → TR5
    { id: 'ls1A', dev: 'LS1', kind: 'ls-no', x: 1600, y: 130, t: ['LS1.c', 'LS1.a'], note: 'c-a' },
    { id: 'tr5Coil', dev: 'TR5', kind: 'coil', x: 1600, y: 630, t: ['TR5.2', 'TR5.7'], note: '2-7' },
    // 關門：LS2 b → (TR5 限時 a ∥ MCR a) → X3 b → X4 b → MCF b → MCR、R2
    { id: 'ls2B', dev: 'LS2', kind: 'ls-nc', x: 1680, y: 130, t: ['LS2.c', 'LS2.b'], note: 'c-b' },
    { id: 'tr5A', dev: 'TR5', kind: 'td-no', x: 1680, y: 280, t: ['TR5.8', 'TR5.6'], note: '8-6', left: true },
    { id: 'mcrHold', dev: 'MCR', kind: 'no', x: 1740, y: 280, t: ['MCR.a左上', 'MCR.a左下'], note: 'a左' },
    { id: 'x3L', dev: 'X3', kind: 'nc', x: 1680, y: 390, t: ['X3.11', 'X3.8'], note: '11-8' },
    { id: 'x4L', dev: 'X4', kind: 'nc', x: 1680, y: 450, t: ['X4.11', 'X4.8'], note: '11-8' },
    { id: 'mcfLock', dev: 'MCF', kind: 'nc', x: 1680, y: 510, t: ['MCF.b左上', 'MCF.b左下'], note: 'b左' },
    { id: 'mcrCoil', dev: 'MCR', kind: 'coil', x: 1680, y: 630, t: ['MCR.A1', 'MCR.A2'] },
    { id: 'lampR2', dev: 'R2', kind: 'lamp', x: 1740, y: 630, t: ['R2.X1', 'R2.X2'] },
    // 電動機設備接地：TB 的 G 格（下排已引到電動機外殼）→ G 端子板，由考生配線
    { id: 'gMT', dev: 'TB2', kind: 'term', x: 64, y: 510, t: ['TB2.G'], label: 'TB2 G' },
    { id: 'gMB', dev: 'G_BAR', kind: 'term', x: 64, y: 540, t: ['G_BAR.G2'], label: 'G 端子板' },
  ],
  wires: [
    // R 相：D-F → EMS → 上母線；光電電源從 D-F 與 EMS 之間分出
    [[400, P], [430, P]], [[470, P], [500, P]], [[540, P], [1680, P]],
    [[485, P], [485, 150], [620, 150]], [[580, 150], [580, 610]], [[620, 150], [620, 610]],
    [[580, 650], [580, N0]], [[620, 650], [620, N0]],
    [[440, 520], [470, 520]], [[470, 520], [500, 520]],
    // S 相：D-F → TH-RY c-b → 下母線
    [[400, 730], [430, 730]], [[470, 730], [500, 730], [500, 710]], [[500, 670], [530, 670], [530, N0]], [[530, N0], [1740, N0]],
    // 歡迎光臨
    [[680, P], [680, 110]], [[680, 150], [680, 280]], [[680, N1], [820, N1]], [[680, 320], [680, 610]], [[680, 650], [680, N0]],
    [[750, N1], [750, 280]], [[750, 320], [750, 380]], [[750, 420], [750, 610]], [[750, 650], [750, N0]],
    [[820, P], [820, 100]], [[820, 140], [820, 170]], [[820, 210], [820, 610]], [[820, 650], [820, N0]],
    [[900, P], [900, 110]], [[900, 150], [900, 610]], [[900, 650], [900, N0]],
    // 謝謝光臨
    [[980, P], [980, 110]], [[980, 150], [980, 280]], [[980, N2], [1120, N2]], [[980, 320], [980, 610]], [[980, 650], [980, N0]],
    [[1050, N2], [1050, 280]], [[1050, 320], [1050, 380]], [[1050, 420], [1050, 610]], [[1050, 650], [1050, N0]],
    [[1120, P], [1120, 100]], [[1120, 140], [1120, 170]], [[1120, 210], [1120, 610]], [[1120, 650], [1120, N0]],
    [[1200, P], [1200, 110]], [[1200, 150], [1200, 610]], [[1200, 650], [1200, N0]],
    // PH1 → X3、PH2 → X4
    [[1270, P], [1270, 110]], [[1270, 150], [1270, 610]], [[1270, 650], [1270, N0]],
    [[1340, P], [1340, 110]], [[1340, 150], [1340, 610]], [[1340, 650], [1340, N0]],
    // 開門
    [[1440, P], [1440, 110]], [[1440, 150], [1440, D1]], [[1410, D1], [1530, D1]],
    [[1410, D1], [1410, 260]], [[1470, D1], [1470, 260]], [[1530, D1], [1530, 260]],
    [[1410, 300], [1410, D2]], [[1470, 300], [1470, D2]], [[1530, 300], [1530, D2]], [[1410, D2], [1530, D2]],
    [[1440, D2], [1440, 400]], [[1440, 440], [1440, 610]], [[1440, 560], [1500, 560], [1500, 610]],
    [[1440, 650], [1440, N0]], [[1500, 650], [1500, N0]],
    // TR5
    [[1600, P], [1600, 110]], [[1600, 150], [1600, 610]], [[1600, 650], [1600, N0]],
    // 關門
    [[1680, P], [1680, 110]], [[1680, 150], [1680, 260]], [[1680, D1], [1740, D1], [1740, 260]],
    [[1680, 300], [1680, 370]], [[1740, 300], [1740, D2], [1680, D2]],
    [[1680, 410], [1680, 430]], [[1680, 470], [1680, 490]], [[1680, 530], [1680, 610]], [[1680, 570], [1740, 570], [1740, 610]],
    [[1680, 650], [1680, N0]], [[1740, 650], [1740, N0]],
    // 電動機設備接地
    [[64, 510], [64, 540]],
  ],
  main: {
    // 單相 220V 可逆運轉（簡化）：MCF 閉合 → R→U、S→V；MCR 閉合 → R→V、S→U（對調）
    syms: [
      { id: 'tb1A', dev: 'TB1', kind: 'term', x: 100, y: 58, t: ['TB1.A'], label: 'R' },
      { id: 'tb1B', dev: 'TB1', kind: 'term', x: 220, y: 58, t: ['TB1.B'], label: 'S' },
      { id: 'nfbA', dev: 'NFB', kind: 'breaker', x: 100, y: 110, t: ['NFB.電源A', 'NFB.A'], label: '' },
      { id: 'nfbB', dev: 'NFB', kind: 'breaker', x: 220, y: 110, t: ['NFB.電源B', 'NFB.B'], label: 'NFB' },
      { id: 'mcfA', dev: 'MCF', kind: 'main-no', x: 80, y: 240, t: ['MCF.R', 'MCF.U'], label: '' },
      { id: 'mcrA', dev: 'MCR', kind: 'main-no', x: 140, y: 240, t: ['MCR.R', 'MCR.U'], label: '' },
      { id: 'mcfB', dev: 'MCF', kind: 'main-no', x: 200, y: 240, t: ['MCF.T', 'MCF.W'], label: '' },
      { id: 'mcrB', dev: 'MCR', kind: 'main-no', x: 260, y: 240, t: ['MCR.T', 'MCR.W'], label: '' },
      { id: 'thA', dev: 'THRY', kind: 'heater', x: 120, y: 360, t: ['THRY.L1', 'THRY.T1'], label: '' },
      { id: 'thB', dev: 'THRY', kind: 'heater', x: 220, y: 360, t: ['THRY.L3', 'THRY.T3'], label: 'TH-RY' },
      { id: 'tb2U', dev: 'TB2', kind: 'term', x: 120, y: 440, t: ['TB2.U'], label: 'U' },
      { id: 'tb2V', dev: 'TB2', kind: 'term', x: 220, y: 440, t: ['TB2.V'], label: 'V' },
      { id: 'm', dev: 'TB2', kind: 'motor3', x: 170, y: 510, t: ['M.U', 'M.X', 'M.V'], label: 'M' },
    ],
    wires: [
      [[100, 58], [100, 90]], [[220, 58], [220, 90]],
      [[100, 130], [100, 180]], [[80, 180], [140, 180]], [[80, 180], [80, 220]], [[140, 180], [140, 220]],
      [[220, 130], [220, 190]], [[200, 190], [260, 190]], [[200, 190], [200, 220]], [[260, 190], [260, 220]],
      [[80, 260], [80, 300], [120, 300], [120, 340]], [[260, 260], [260, 315], [120, 315]],
      [[200, 260], [200, 275], [220, 275], [220, 340]], [[140, 260], [140, 285], [220, 285]],
      [[120, 380], [120, 440]], [[220, 380], [220, 440]],
      [[120, 440], [154, 494]], [[220, 440], [186, 494]],
    ],
    deco: `
<text x="170" y="28" class="sch-title">主電路（考場已配妥）</text>
<text x="160" y="42" class="sch-sm" text-anchor="middle">1φ 2W 220V</text>
<rect x="75" y="45" width="170" height="26" class="sch-box"/><text x="252" y="63" class="sch-lbl">TB1</text>
<path d="M110,110 H210" class="sch-link"/>
<text x="60" y="244" class="sch-sm" text-anchor="end">MCF</text><text x="282" y="244" class="sch-sm">MCR</text>
<rect x="95" y="428" width="150" height="24" class="sch-box"/><text x="252" y="445" class="sch-lbl">TB2</text>
<text x="170" y="560" class="sch-sm" text-anchor="middle">1φ 3/4HP 大門電動機（附電磁煞車）</text>
<path d="M148,510 H64" class="sch-deco"/>
<path d="M64,540 V550 M56,550 H72 M59,554 H69 M62,558 H66" class="sch-gnd"/>
<text x="170" y="600" class="sch-sm" text-anchor="middle">簡化示意：MCF 正轉（開門）、MCR 對調兩線反轉（關門）</text>
<text x="170" y="616" class="sch-sm" text-anchor="middle">實際的單相電動機接線見官方電路圖</text>`,
  },
};
