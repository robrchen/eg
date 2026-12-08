/**
 * 器具庫：每種器具一個檔案（端子幾何、內部元件、資訊卡示意座標）。
 * 題目檔用 place() 把器具「叫出來」放到圖紙座標上；所有題目共用同一套器具定義，
 * 考場實物不同時只改這裡。
 */
import type { DeviceDef, DeviceInstance, DeviceKind, PanelId, TerminalDef } from '../model/types';
import { MC, MCP } from './mc';
import { TR_YD, TR_OFF, TR_INST, TR_ON } from './timer';
import { KR, RY3 } from './keepRelay';
import { THRY, THRY2 } from './thry';
import { PB, PL, BZ, COS } from './operator';
import { DF, NFB, NFB2, TRREC } from './power';
import { CNT, LS, PH } from './press';
import { TB1, TB2, TB16, TBM4, TBM3, GBAR, EBAR, TB8, TB4M, TB12, TB4W, TBM6, TB20, TB10V, TB10D, TB3P, TBLD } from './terminalBlocks';
import { RY, MR } from './relay8';
import { LC, ELEC, FS, LC2, BS } from './levelCtrl';
import { ATS, TBL } from './ats';
import { PT, CT, WH, VARH, PFM, VM, AM, VS, AS, DFL } from './meters';

export const LIBRARY: Record<DeviceKind, DeviceDef> = { MC, TR: TR_YD, TRF: TR_OFF, KR, THRY, PB, PL, BZ, DF, NFB, TB1, TB2, TB16, TBM4, TBM3, GBAR, EBAR, RY, MR, LC, ELEC, FS, COS, THRY2, TB8, TB4M, LC2, BS, TB12, MCP, TRREC, CNT, LS, TB4W, TRI: TR_INST, RY3, PH, NFB2, ATS, TBL, TRN: TR_ON, PT, CT, WH, VARH, PFM, VM, AM, VS, AS, DFL, TB3P, TBLD, TBM6, TB20, TB10V, TB10D };

/** 相容舊名稱 */
export const DEVICE_DEFS = LIBRARY;
export function defOf(kind: DeviceKind): DeviceDef { return LIBRARY[kind]; }

export const KIND_NAME: Record<DeviceKind, string> = {
  MC: '電磁接觸器 2a2b', TR: '通電延遲限時電驛 1c（8-pin 底座）', TRF: '斷電延遲限時電驛 1c（8-pin 底座）', KR: '保持電驛 2c（11-pin 底座）', THRY: '積熱電驛 1c', PB: '按鈕開關 1a1b', PL: '指示燈',
  BZ: '蜂鳴器', DF: '栓型保險絲', NFB: '無熔線開關', TB1: '電源端子台 3P', TB2: '端子台 8P（主電路）',
  TB16: '端子台 16P', TBM4: '引接端子台 4P（無編號）', TBM3: '引接端子台 3P（無編號）', GBAR: '接地線端子板 G', EBAR: '接地極端子板 E',
  RY: '輔助電驛 2c（8-pin 底座）', MR: '棘輪電驛 2c（8-pin 底座）', LC: '液面控制器 61F-G', ELEC: '電極棒（屋頂水塔）', FS: '浮球開關 1a1b（給水源）',
  COS: '切換開關 二段式 1a1b', THRY2: '積熱電驛 1c（電磁開關附、二加熱子）', TB8: '引接端子台 8P（無編號）', TB4M: '端子台 4P（主電路）',
  LC2: '液面控制器 61F-G2（雙用型）', BS: '水銀浮球開關 1a（污水池）', TB12: '引接端子台 12P（無編號）',
  MCP: '電磁接觸器 2a2b（主接點由考生配線）', TRREC: '變壓器＋橋式整流器', CNT: '計數器（外部復歸、1c）', LS: '限制開關 1a1b（柱塞型）', TB4W: '端子台 4P（主電路，可接直流煞車）',
  TRI: '通電延遲限時電驛 1c＋瞬時 1a（8-pin 底座）', RY3: '輔助電驛 3c（11-pin 底座）', PH: '光電開關（透過型，1c）', NFB2: '無熔線開關 2P',
  ATS: '自動切換開關 ATS', TBL: '引接端子台 16P（有編號）', TRN: '通電延遲限時電驛 1c（8-pin 底座）',
  PT: '比壓器 PT', CT: '比流器 CT（貫穿式）', WH: '瓦時計 3φ3W', VARH: '乏時計 3φ3W', PFM: '功因計 3φ3W（平衡式）', VM: '伏特計', AM: '安培計',
  VS: '伏特計用切換開關 VS', AS: '安培計用切換開關 AS', DFL: '栓型保險絲（已引接至端子台）',
  TB3P: '端子台 3P（主電路，由考生配線）', TBLD: '負載端子台 4P（A B C G）', TBM6: '引接端子台 6P（無編號）', TB20: '引接端子台 20P（無編號）',
  TB10V: '引接端子台 10P（無編號，直立）', TB10D: '端子台 10P（過門線）',
};

/** 材料表規格（第二站各題相同的預設；MC 容量、EMS 等在題目檔用 spec 覆寫） */
export const KIND_SPEC: Partial<Record<DeviceKind, string>> = {
  NFB: '3P, 220V, 100AF, 75AT, IC 10kA', DF: '500V, 2A, 含腳座',
  MC: 'AC 220V, coil 220V, 3P, 輔助接點 2a2b', THRY: '24A, 可調型, 三加熱子',
  TR: 'AC 220V, Y-Δ 專用, 0–30 sec, 限時接點 1c, 附底座', TRF: 'AC 220V, 0–10 sec, OFF Delay, 限時接點 1c, 附底座',
  KR: 'AC 220V, 5A, 2c, 附底座', PB: '30mmφ, 600V, 1a1b', PL: 'AC 220V/15V, 燈泡 18V, 30mmφ', BZ: 'AC 220V, 30mmφ, 埋入式',
  TB1: '3P, 600V, 50A', TB2: '8P, 600V, 30A', TB16: '16P, 600V, 20A', GBAR: '銅質, 5P，固定於控制箱', EBAR: '銅質, 4P，固定於檢定崗位',
  RY: 'AC 220V, 5A, 2c, 附底座', MR: 'AC 220V, 5A, 2c, 附底座', LC: 'AC 220V, 單用型, 附電極棒', ELEC: '電極棒 3 支（附於 61F-G）', FS: '110–220V 1HP, 1a1b, 雙球式',
  COS: '30mmφ, 1a1b, 600V, 非復歸型, 二段式', THRY2: '15A 可調型, 二加熱子（電磁開關附）', TB8: '8P, 600V, 20A', TB4M: '4P, 600V, 30A',
  LC2: 'AC 220V, 雙用型, 附電極棒', BS: '600V, 1a, 仰角式（污排水專用）', TB12: '12P, 600V, 20A',
  MCP: 'AC 220V, coil 220V, 3P, 輔助接點 2a2b', TRREC: '變壓器 AC 220V/24V 300VA；橋式整流器 10A 100V', CNT: 'AC 220V, 30CPS, 外部復歸, 控制接點 1c',
  LS: '1a1b, 10A, 250V, 柱塞型', TB4W: '4P, 600V, 20A',
  TRI: 'AC 220V, 0–10 sec, 限時接點 1c, 瞬時接點 1a, ON Delay, 附底座', RY3: 'AC 220V, 5A, 3c, 附底座',
  PH: '紅外線式, AC 220V, 接點 1c, 透過型, 含投光器及受光器', NFB2: '2P, 220V, 50AF, 15AT, IC 5kA',
  ATS: '3P, 600V, 100A, 附電氣及機械連鎖、手動操作桿', TBL: '16P, 600V, 20A', TRN: 'AC 220V, 0–30 sec, 限時接點 1c, ON Delay, 附底座',
  PT: '1φ, 220/110V, 100VA', CT: '50/5A, 15VA（貫穿匝數依銘牌）', WH: '3φ3W, 110V, 5A', VARH: '3φ3W, 110V, 5A', PFM: '3φ3W, 110V, 5A, 平衡式',
  VM: 'coil 150V, 刻度 0–300V', AM: 'AC 0–5A, 刻度 0–50A', VS: '3φ3W, 250VAC, 10A', AS: '3φ3W, 250VAC, 10A', DFL: '500V, 2A, 含腳座',
  TB3P: '3P, 600V, 50A', TBLD: '4P, 600V, 50A', TBM6: '6P, 600V, 20A', TB20: '20P, 600V, 20A', TB10V: '10P, 600V, 20A', TB10D: '10P, 600V, 20A',
};
/**
 * 接地端子（G、E、61F-G 的 E3、電極棒 E3）：只能與接地端子相接，導線自動畫成綠色接地線。
 * 引接端子台（TB8）上引接自接地端子的那一格也算；要判斷這一點需要題目的 passThrough，所以可傳整個題目。
 */
export type GroundCtx = DeviceInstance[] | { devices: DeviceInstance[]; passThrough: { a: string; b: string }[] };
export function isGroundTerm(ctx: GroundCtx, tid: string): boolean {
  const devices = Array.isArray(ctx) ? ctx : ctx.devices;
  const roleOf = (t: string): TerminalDef['role'] | null => {
    const d = devices.find(x => x.id === t.slice(0, t.lastIndexOf('.')));
    return d ? LIBRARY[d.kind].terminals.find(x => x.id === t.slice(t.lastIndexOf('.') + 1))?.role ?? null : null;
  };
  if (roleOf(tid) === 'ground') return true;
  if (Array.isArray(ctx)) return false;
  const d = devices.find(x => x.id === tid.slice(0, tid.lastIndexOf('.')));
  if (!d || !PRE_TB.has(d.kind)) return false;
  const link = ctx.passThrough.find(p => (p.a === tid || p.b === tid) && !p.a.startsWith('TB3.'));
  return !!link && roleOf(link.a === tid ? link.b : link.a) === 'ground';
}
/** 無編號的引接端子台：一側引接自器具本體（已配妥）、另一側給考生；沒引接到器具的空格不顯示 */
export const LEAD_TB = new Set<DeviceKind>(['TB8', 'TB12', 'TBM3', 'TBM4', 'TBM6', 'TB20', 'TB10V']);
/** 過門線端子台（TB3／TB4） */
export const DOOR_TB = new Set<DeviceKind>(['TB16', 'TB10D']);
/** 考場引接用的端子台（一側引接自器具本體、另一側給考生） */
const PRE_TB = new Set<DeviceKind>([...LEAD_TB, 'TBL']);
/** 這個端子（或引接端子台上引接自它的那一格）在器具庫裡的定義 */
function bodyTerm(ctx: GroundCtx, tid: string): TerminalDef | null {
  const devices = Array.isArray(ctx) ? ctx : ctx.devices;
  const defOfT = (t: string): TerminalDef | null => {
    const d = devices.find(x => x.id === t.slice(0, t.lastIndexOf('.')));
    return d ? LIBRARY[d.kind].terminals.find(x => x.id === t.slice(t.lastIndexOf('.') + 1)) ?? null : null;
  };
  const d = devices.find(x => x.id === tid.slice(0, tid.lastIndexOf('.')));
  if (!d) return null;
  if (Array.isArray(ctx) || !PRE_TB.has(d.kind)) return defOfT(tid);
  const link = ctx.passThrough.find(p => (p.a === tid || p.b === tid) && !p.a.startsWith('TB3.'));
  return link ? defOfT(link.a === tid ? link.b : link.a) : defOfT(tid);
}
/** 可以接接地線的非接地端子：比壓器、比流器的二次側（本體端子，或引接自它的端子台格子） */
export const isGroundable = (ctx: GroundCtx, tid: string): boolean => !!bodyTerm(ctx, tid)?.groundable;
/** 接地線：兩端都是接地端子，或一端是接地端子、另一端是 PT／CT 二次側（二次側接地） */
export const isGroundWire = (ctx: GroundCtx, w: { a: string; b: string }): boolean => {
  const ga = isGroundTerm(ctx, w.a), gb = isGroundTerm(ctx, w.b);
  return (ga && gb) || (ga && isGroundable(ctx, w.b)) || (gb && isGroundable(ctx, w.a));
};
/**
 * 儀表回路的導線顏色（第八題）：電流回路（比流器二次側）2mm² 黑、電壓回路（比壓器一、二次側）2mm² 紅；其他題目回 null。
 * 一條線只要有一端落在電流回路的端子（經引接端子台看到本體）就算電流回路，其餘都算電壓回路。
 */
export function meterWireClass(ctx: GroundCtx, w: { a: string; b: string }): 'pt' | 'ct' | null {
  const devices = Array.isArray(ctx) ? ctx : ctx.devices;
  if (!devices.some(d => d.kind === 'PT' || d.kind === 'CT')) return null;
  // 主線路看端子本身（TB6 的 R S T 雖然引接自 TB1，接出去的是比壓器一次側的紅線）
  const direct = (t: string) => { const d = devices.find(x => x.id === t.slice(0, t.lastIndexOf('.'))); return d ? LIBRARY[d.kind].terminals.find(x => x.id === t.slice(t.lastIndexOf('.') + 1))?.role : undefined; };
  if (direct(w.a) === 'mainw' || direct(w.b) === 'mainw') return null;
  const ra = bodyTerm(ctx, w.a)?.role, rb = bodyTerm(ctx, w.b)?.role;
  if (ra === 'ground' || rb === 'ground') return null;
  return ra === 'ct' || rb === 'ct' ? 'ct' : 'pt';
}
/**
 * 水銀浮球開關的引線（本體端子，或引接自它的端子台格子）：代替電極棒，一條接共用電極 E3（接地端子）、一條接 E1／E4，
 * 兩條不分極性，所以它是唯一可以同時和接地端子、控制端子相接的端子。
 */
export function isFloatLead(ctx: GroundCtx, tid: string): boolean {
  const devices = Array.isArray(ctx) ? ctx : ctx.devices;
  const kindOf = (t: string) => devices.find(x => x.id === t.slice(0, t.lastIndexOf('.')))?.kind;
  if (kindOf(tid) === 'BS') return true;
  if (Array.isArray(ctx) || !PRE_TB.has(kindOf(tid) as DeviceKind)) return false;
  const link = ctx.passThrough.find(p => (p.a === tid || p.b === tid) && !p.a.startsWith('TB3.'));
  return !!link && kindOf(link.a === tid ? link.b : link.a) === 'BS';
}
/**
 * 接地線的線徑（mm²）：依題目的 groundMm2，鍵是接地線「不在 G 端子板上」那一端的端子（TB7.6）或器具（TB2、E），
 * 都沒有就用 default；題目沒給回 null。
 */
export function groundMm2(q: { devices: DeviceInstance[]; groundMm2?: Record<string, number> }, w: { a: string; b: string }): number | null {
  const m = q.groundMm2;
  if (!m) return null;
  for (const t of [w.a, w.b]) {
    const id = t.slice(0, t.lastIndexOf('.'));
    if (q.devices.find(d => d.id === id)?.kind === 'GBAR') continue;
    if (m[t] != null) return m[t];
    if (m[id] != null) return m[id];
  }
  return m.default ?? null;
}
/** 這兩個端子可不可以相接（接地規則）：接地只接接地、控制只接控制；浮球引線、PT／CT 二次側兩邊都可以 */
export const groundOk = (ctx: GroundCtx, a: string, b: string): boolean =>
  isGroundTerm(ctx, a) === isGroundTerm(ctx, b) || isFloatLead(ctx, a) || isFloatLead(ctx, b) || isGroundable(ctx, a) || isGroundable(ctx, b);

/**
 * 這條導線是不是考生要配的主電路線：dc＝直流煞車主電路（3.5mm² 藍）、ac＝變壓器電源側（3.5mm² 黑）；一般控制線回 null。
 * 看兩端所在器具的 wireClass；都沒標但有一端是主接點（mainw）就算電源側。
 */
export function powerWireClass(devices: DeviceInstance[], w: { a: string; b: string }): 'dc' | 'ac' | null {
  const inst = (t: string) => devices.find(x => x.id === t.slice(0, t.lastIndexOf('.')));
  const role = (t: string) => { const d = inst(t); return d ? LIBRARY[d.kind].terminals.find(x => x.id === t.slice(t.lastIndexOf('.') + 1))?.role : undefined; };
  if (role(w.a) === 'ground' || role(w.b) === 'ground') return null;   // 電動機端子台 G 格的接地線不是主電路線
  const ca = inst(w.a)?.wireClass, cb = inst(w.b)?.wireClass;
  if (ca === 'dc' || cb === 'dc') return 'dc';
  if (ca === 'ac' || cb === 'ac') return 'ac';
  return role(w.a) === 'mainw' || role(w.b) === 'mainw' ? 'ac' : null;
}

export const specOf = (d: DeviceInstance): string | undefined => d.spec ?? KIND_SPEC[d.kind];

/** 器具庫瀏覽用的說明（實物依據） */
export const KIND_NOTE: Partial<Record<DeviceKind, string>> = {
  MC: 'OMRON J7KN：主接點上 1 3 5 / 下 2 4 6；線圈 A1 在右上（a右上之上）、A2 在左下（a左下之下）。左右側掛 1a1b 接點塊，每塊由上到下 a、b、b、a（a 接點在外側、b 在中間）。',
  TR: 'OMRON H3CR-G8L 於 P2CF-08 / PF083A 底座；前視上排 6 5 4 3、下排 7 8 1 2。2-7 電源、8-5 Y、8-6 Δ。',
  TRF: 'OFF-delay（例 OMRON H3CR-H8L）：2-7 電源、8 共用、8-5 延時 b、8-6 延時 a。得電立即動作，斷電後延遲才復歸。腳位為假設。',
  KR: 'Keep Relay：SC 2-10 設定、RC 5-7 復歸，斷電保持。接點一 1 共用／4 a／3 b，接點二 11 共用／8 a／9 b。腳位為假設。',
  THRY: '1c 型：c(95) 共用、b(96) 常閉、a(98) 常開。',
  PB: 'OMRON A22：背面接點座左 NC 1-2、右 NO 3-4；本體端子由考場引接至小 TB。',
  PL: 'X1 X2，由考場引接至 2P 小 TB。',
  BZ: '1 2，由考場引接至 2P 小 TB。',
  DF: '栓型保險絲座，上下各一端子；模擬短路時燒斷。',
  NFB: '控制電源必須取自負載側 A B C。',
  TB1: '電源側端子台，控制線接到這裡會判「未受 NFB 控制」。',
  TB16: '雙排端子台：每腳位兩顆螺絲同一金屬片，靠門那顆為已配妥過門線（TB3 ↔ TB4 同號相通），考生接另一顆。',
  TBM4: '無編號；滑鼠停在端子上會顯示引接來源（等同量通路）。',
  TBM3: '無編號；滑鼠停在端子上會顯示引接來源。',
  GBAR: '控制箱的接地線端子板。電動機外殼（TB2 的 G）等設備的接地線都接到這裡，再從任一顆接綠線到檢定崗位的 E；線徑各題不同。',
  EBAR: '檢定崗位的接地極端子板（控制箱外）。控制箱的 G 必須接到這裡，視為已接至接地極。',
  RY: '8 腳底座（同限時電驛）：2-7 線圈；接點一 1 共用／4 a／3 b，接點二 8 共用／5 a／6 b。腳位為 MK2P 系列的常見排列，考場以現場標示為準。',
  MR: '棘輪電驛（例 OMRON G4Q）：線圈每得電一次接點翻轉一次並機械保持，斷電不變。腳位同輔助電驛：2-7 線圈；1 共用／4 a（翻轉後）／3 b（初始），8 共用／5 a／6 b。第三題用它讓兩台泵交替。',
  LC: 'OMRON 61F-G：S0-S2 電源；Tc 共用，Ta 於水位到 E1 時閉合、降到 E2 以下才打開（E2 自保持）；E3 共用電極需接地。本體引線已配至 TB7，考生只在 TB7 接線。',
  ELEC: '三支電極棒：E1 最短（高水位）、E2（低水位）、E3 最長（共用）。水碰到電極即與 E3 導通。引線已配至 TB6。',
  FS: '浮球開關（給水源）：有水時 a 閉合、b 打開。引線已配至 TB6；通電測試可切換有水／無水。',
  THRY2: '電磁開關附的積熱電驛：主端子上 1 3 5／下 2 4 6（已配妥）；95(c)／96(b)／98(a) 為本體螺絲端子，直接接線。',
  TB8: '8P 引接端子台，無編號：一側已由器具引接（灰色虛線），另一側給考生。滑鼠停在端子上可看到它引接自哪個端子。',
  TB4M: '4P 主電路端子台：U V W 已配妥並引出到電動機；G 為電動機外殼接地，要自己用綠線接到 G 端子板。',
  LC2: 'OMRON 61F-G2（雙用型）：S0-S2 電源；U1（Tc1 共用、Ta1、Tb1）在 E1 與 E3 相通時動作，U2（Tc2、Ta2）在 E4 與 E3 相通（異常水位）時動作；E3 共用電極需接地。本體引線已配至 TB5，考生只在 TB5 接線。',
  BS: '污排水專用水銀浮球開關（仰角式 1a）：浮球被水抬到向上仰角時接點閉合，退到向下仰角才打開。兩條引線不分極性，已配至 TB7。通電測試可點浮球手動抬起／放下。',
  COS: '二段式切換開關（講義實物）：M 接點（b）與 A 接點（a）各自兩端引接到 4P 小 TB（M M A A），共用點要自己跨接。',
  TB12: '12P 引接端子台，無編號：上排已由 61F-G2 引接，下排給考生。滑鼠停在端子上可看到它引接自哪個端子。',
  MCP: '同電磁接觸器，但三個主接點（1-2、3-4、5-6）要由考生配線：一個串在變壓器電源側，兩個把整流器的直流送到電動機。三個主接點等效，可任意選用。',
  TRREC: '變壓器 220V/24V 與橋式整流器做成一組，固定在底板（視為已接地）。一次側引接至 TB6，直流輸出引接至 TB5；一次側有電才有直流。',
  CNT: '計數器：AC 電源；+12V 經限制開關接到 COUNT IN 計數，經限時電驛接點接到 RESET IN 復歸；計到設定值輸出接點 c-a 閉合。8 條引線已引接至 8P 小 TB，順序以崗位參考圖為準。',
  LS: '柱塞型限制開關：c 共用、a 壓下時閉、b 壓下時開，引接至 3P 小 TB。通電測試按住＝壓下。',
  TB4W: '電動機端子台：U V W 引出到電動機，上排可接直流煞車的兩條線（接 U、W）；G 為電動機外殼接地，要自己用綠線接到 G 端子板。',
  TRI: '8 腳底座（上排 6 5 4 3、下排 7 8 1 2）：2-7 電源；8 共用、8-5 限時 b、8-6 限時 a；1-3 瞬時 a（一得電就閉合）。瞬時接點腳位為常見排列的假設。',
  RY3: '11 腳底座（上排 2 1 10 11、左 3 4、右 9、下排 5 6 7 8）：線圈 2-10；1 共用／3 a／4 b、6 共用／7 a／5 b、11 共用／9 a／8 b。腳位為 MK3P 常見排列的假設。',
  PH: '透過型光電開關：有電且光被遮住時 c-a 閉合。電源（兩組已並聯）、接點 c a b、配線板接地都引接到 TB5，請在 TB5 接線。通電測試點一下切換有人／沒人。',
  NFB2: '單相用 2P 無熔線開關：控制電源取自負載側 R、S。',
  TRN: '8 腳底座（上排 6 5 4 3、下排 7 8 1 2）：2-7 電源；8 共用、8-5 限時 b（計時到才打開）、8-6 限時 a（計時到才閉合）。腳位為常見排列的假設。',
  PT: '比壓器 1φ 220/110V：一次側 220V（＋）／0V（−），二次側 110V（＋）／0V（−），同名端同極性。兩只接成 V-V：PT1 跨 R-S、PT2 跨 S-T；二次側 P2（PT1 的 0V＋PT2 的 110V）要接地。引線已配至 TB7。',
  CT: '貫穿式比流器 50/5A：主線路由 K（電源側）穿到 L（負載側），貫穿匝數依銘牌。二次側 k、ℓ 與外殼接地已引接至 TB6；二次側不可開路，ℓ 側要接地。',
  WH: '三相三線瓦時計（二元件）：P1 P2 P3 接電壓，1S→1L 接 R 相電流、3S→3L 接 T 相電流。電流或電壓極性接反、相序接錯，圓盤會逆轉或轉速不對。引線已配至 TB5。',
  VARH: '三相三線乏時計：外部接法與瓦時計相同（電流回路與瓦時計串聯、電壓回路並聯）。相序接反時會逆轉。引線已配至 TB5。',
  PFM: '平衡式功因計：電流取 R 相（1S→1L），電壓取 P2、P3。電流方向或電壓接反，指針會指到超前（LEAD）那一邊。引線已配至 TB12。',
  VM: '伏特計：線圈 150V、刻度 0–300V，接在伏特計切換開關的 V1、V2。引線已配至 TB8。',
  AM: '安培計：AC 0–5A、刻度 0–50A，接在安培計切換開關的 A1 與共同回線之間。引線已配至 TB12。',
  VS: '伏特計切換開關：OFF／RS／ST／TR。通電測試點旋鈕換檔。考場引接到端子台的每一格沒有標示，要自己用三用電表量（下面的按鈕可以練習怎麼量）；這裡直接標在引接端子台上。',
  AS: '安培計切換開關（短路型）：OFF／R／S／T。沒選到的那一相直接短接到共同回線，比流器二次側不會開路。通電測試點旋鈕換檔。考場引接到端子台的每一格沒有標示，要自己用三用電表量（下面的按鈕可以練習怎麼量）。',
  DFL: '栓型保險絲座，上下端子已由考場引接到端子台，請在端子台上接線。',
  TB3P: '電源經 TB11、NFB 引到這裡（已配妥）；主線路 8mm² 黑線從下排接出去。PT 一次側的電源已另外引到 TB6 的 R S T。',
  TBLD: '負載端子台：A B C 已引到模擬負載（10kVA），G 是負載外殼接地，本題要自己接到 G 端子板。',
  TBM6: '6P 引接端子台，無編號：一排已由器具引接，另一排給考生。滑鼠停在端子上可看到它引接自哪個端子。',
  TB20: '20P 引接端子台，無編號：一排已由器具引接，另一排給考生。',
  TB10V: '10P 直立引接端子台，無編號：左欄已由器具引接，右欄朝線槽給考生。',
  TB10D: '雙排端子台：靠門那顆為過門線（TB3 ↔ TB4 同號相通）。考場實際要自己做 U 形過門線並整線束線，這裡先幫你配好。',
  ATS: '自動切換開關：切換馬達 TM 得電就把機構轉到另一側；LSA 在常用側動作、LSB 在備用側動作（各 1c）。引線已配至 ATS 盤 TB2，再經導線管到控制箱 TB1，請在 TB1 接線。',
  TBL: '有編號的引接端子台：每格標著它引接自 ATS 盤的哪一條線（A1／C1 常用電源、A2／C2 備用電源、LSA／LSB 限制開關、TM 切換馬達、A／C 發電機起動回路）。',
};

/** 電工法規三相色：R 紅、S 白、T 黑 */
export const PHASE_COLOR: Record<'R' | 'S' | 'T', string> = { R: '#d62828', S: '#f4f4f2', T: '#1d1d1d' };
/** 模擬器內部相別 A/B/C 對應 R/S/T */
export const PHASE_NAME: Record<string, 'R' | 'S' | 'T'> = { A: 'R', B: 'S', C: 'T' };
/** 帶電說明：三相標相別；P／N 為整流器直流 +／−、D 為計數器 +12V（模擬器的假想相） */
export const phaseLabel = (ph: string): string => ph === 'P' ? '直流 24V（+）' : ph === 'N' ? '直流 0V（−）' : ph === 'D' ? '直流 +12V' : ph === 'X' ? '儀表回路（二次側）' : `${PHASE_NAME[ph] ?? ph} 相`;
export const ROLE_COLOR: Record<TerminalDef['role'], string> = {
  coil: '#e05a7a', a: '#3aa0ff', b: '#ff9f2e', common: '#b47cff', power: '#e05a7a',
  load: '#42c48a', fuse: '#c9b458', source: '#ff5c5c', tb: '#9aa5b1', main: '#6b7078', ground: '#2f9e44', mainw: '#3d7be0', dc: '#3d7be0',
  pt: '#e0564a', ct: '#7c8aa5',
};

export const ROLE_NAME: Record<TerminalDef['role'], string> = {
  coil: '線圈', a: 'a 接點（常開）', b: 'b 接點（常閉）', common: '共用點', power: '電驛電源',
  load: '負載', fuse: '保險絲', source: '電源', tb: '端子台', main: '主電路（已配妥）', ground: '接地（綠線）', mainw: '主電路（由考生配線）', dc: '直流輸出',
  pt: '電壓回路（PT，2mm² 紅線）', ct: '電流回路（CT，2mm² 黑線）',
};

export interface PlaceOpts { label?: string; desc?: string; color?: string; display?: boolean; w?: number; h?: number; latch?: boolean; timerSec?: number; spec?: string; levelOn?: number; levelOff?: number; preset?: number; wireClass?: 'dc' | 'ac'; flip?: boolean; ratio?: number }

/** 把器具庫中的器具放到圖紙上（座標 mm，左上角） */
export function place(kind: DeviceKind, id: string, panel: PanelId, x: number, y: number, opts: PlaceOpts = {}): DeviceInstance {
  if (!LIBRARY[kind]) throw new Error(`器具庫沒有 ${kind}`);
  return { id, kind, panel, x, y, ...opts };
}

/** 檢查題目器具是否重疊（開發輔助） */
export function overlaps(devices: DeviceInstance[]): [string, string][] {
  const out: [string, string][] = [];
  const box = (d: DeviceInstance) => { const def = LIBRARY[d.kind]; return { x: d.x, y: d.y, w: d.w ?? def.w, h: d.h ?? def.h }; };
  for (let i = 0; i < devices.length; i++) for (let j = i + 1; j < devices.length; j++) {
    const a = devices[i], b = devices[j];
    if (a.panel !== b.panel) continue;
    const A = box(a), B = box(b);
    if (A.x < B.x + B.w && B.x < A.x + A.w && A.y < B.y + B.h && B.y < A.y + A.h) out.push([a.id, b.id]);
  }
  return out;
}
