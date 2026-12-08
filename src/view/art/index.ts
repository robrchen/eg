import type { DeviceKind } from '../../model/types';
import type { ArtFn } from './types';
import { drawMC } from './mc';
import { drawTimer } from './timer';
import { drawKeepRelay, drawRelay11 } from './keepRelay';
import { drawThry } from './thry';
import { drawNfb } from './nfb';
import { drawFuse } from './fuse';
import { drawOperator } from './operator';
import { drawTB1, drawTB2, drawTB16, drawTBM, drawGroundBar } from './terminalBlocks';
import { rect, text } from './svg';
import { drawRelay8 } from './relay8';
import { drawLC, drawLC2, drawElectrode, drawFloat } from './levelCtrl';
import { drawTrRec, drawCounter, drawLS, drawPhoto } from './press';
import { drawAts, drawTBL } from './ats';
import { drawPT, drawCT, drawWH, drawPanelMeter, drawSelector, drawFuseLead, drawTBMV, drawTB3P, drawTBLoad } from './meters';

export type { ArtCtx, ArtFn } from './types';
export { buildDefs } from './defs';
export { TB_TOP, TB2_LOW } from './terminalBlocks';
export { dimLamp } from './operator';
export { NEEDLE, SEL_ANGLE } from './meters';

/** 器具外觀（照片級）註冊表：每種器具一個繪製函式 */
const ART: Record<DeviceKind, ArtFn> = {
  MC: drawMC,
  TR: drawTimer, TRF: drawTimer,
  KR: drawKeepRelay,
  THRY: drawThry, THRY2: drawThry,
  NFB: drawNfb,
  DF: drawFuse,
  PB: drawOperator, PL: drawOperator, BZ: drawOperator, COS: drawOperator,
  TB1: drawTB1, TB2: drawTB2, TB4M: drawTB2, TB16: drawTB16, TBM3: drawTBM, TBM4: drawTBM, TB8: drawTBM,
  GBAR: drawGroundBar, EBAR: drawGroundBar,
  RY: drawRelay8, MR: drawRelay8,
  LC: drawLC, ELEC: drawElectrode, FS: drawFloat,
  LC2: drawLC2, BS: drawFloat, TB12: drawTBM,
  MCP: drawMC, TRREC: drawTrRec, CNT: drawCounter, LS: drawLS, TB4W: drawTB2,
  TRI: drawTimer, RY3: drawRelay11, PH: drawPhoto, NFB2: drawNfb,
  ATS: drawAts, TBL: drawTBL, TRN: drawTimer,
  PT: drawPT, CT: drawCT, WH: drawWH, VARH: drawWH, PFM: drawPanelMeter, VM: drawPanelMeter, AM: drawPanelMeter,
  VS: drawSelector, AS: drawSelector, DFL: drawFuseLead,
  TB3P: drawTB3P, TBLD: drawTBLoad, TBM6: drawTBM, TB20: drawTBM, TB10V: drawTBMV, TB10D: drawTB16,
};

/** 沒有專屬外觀的器具：一塊有名字的板子 */
const fallback: ArtFn = (g, _d, c) => {
  g.appendChild(rect(0, 0, c.w, c.h, 2, c.bodyCls));
  const size = Math.min(11, (c.w / Math.max(3, c.label.length)) * 1.4);
  g.appendChild(text(c.w / 2, c.h / 2 + size / 3, c.label, size, 'device-label'));
};

export const artOf = (kind: DeviceKind): ArtFn => ART[kind] ?? fallback;
