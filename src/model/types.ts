import type { SchDiagram } from './schematic';
/** 面板：器具板 / 操作面板 */
export type PanelId = 'device' | 'operator';

/** 端子角色（決定顏色與提示） */
export type TerminalRole =
  | 'coil'    // 線圈 A1/A2
  | 'a'       // a 接點
  | 'b'       // b 接點
  | 'common'  // 共用點 (TR 8, TH-RY c)
  | 'power'   // 電驛電源 (TR 2/7)
  | 'load'    // 燈 / 蜂鳴器
  | 'fuse'    // 栓型保險絲
  | 'source'  // 電源 (NFB 負載側、TB1)
  | 'tb'      // 端子台
  | 'ground'  // 設備接地（G 端子板、E 接地極）：只能與接地端子相接，導線自動變綠色接地線（線徑依題目）
  | 'main'    // 主電路端子（僅顯示，不可接）
  | 'mainw'   // 主電路端子，由考生配線（第五題：直流煞車主電路、變壓器電源側，3.5mm² 藍／黑線）
  | 'dc'      // 直流輸出（整流器 +／−、計數器 +12V）
  | 'pt'      // 電壓回路（第八題：比壓器、儀表電壓端子、伏特計切換開關；2mm² 紅線）
  | 'ct';     // 電流回路（第八題：比流器二次側、儀表電流端子、安培計切換開關；2mm² 黑線）

export interface TerminalDef {
  id: string;        // 器具內唯一 id，例如 'a左上'、'A1'
  label: string;     // 主標示
  /** 圖面上的簡寫（純顯示）。有位置可辨識左右上下的地方用它，例如 MC 輔助接點只寫 a / b */
  short?: string;
  sub?: string;      // 副標示（IEC 編號等）
  role: TerminalRole;
  x: number;         // 相對器具左上角 (mm)
  y: number;
  wireable?: boolean; // 預設 true
  /** 電源相別（電工法規色：R 紅、S 白、T 黑），端子點用相色填 */
  phase?: 'R' | 'S' | 'T';
  /** 可以接接地線的非接地端子（第八題：比壓器、比流器的二次側要有一點接地） */
  groundable?: boolean;
}

/** 接點驅動來源：同一器具內部的狀態 */
export type ContactDriver = 'coil' | 'timer' | 'trip' | 'press'
  | 'offdelay'   // 斷電延遲計時器：線圈得電立即動作，斷電後延遲 T 秒才復歸
  | 'latch'      // 保持電驛：SC 線圈得電設定、RC 線圈得電復歸，斷電仍保持；棘輪電驛：線圈每得電一次翻轉一次
  | 'level'      // 液面控制器 61F-G 內部電驛：電源有電且 E1 碰水（或已動作且 E2 仍碰水）時動作
  | 'water1'     // 電極棒 E1（高水位）碰到水 → E1-E3 經水導通
  | 'water2'     // 電極棒 E2（低水位）碰到水 → E2-E3 經水導通
  | 'float'      // 浮球開關：給水源有水時 a 接點閉合（通電測試中可切換）
  | 'level2'     // 液面控制器 61F-G2 第二組電驛（U2）：電源有電且 E4 經浮球／水與 E3 相通（異常水位）時動作
  | 'bs'         // 水銀浮球開關（污水池）：仰角向上時閉合；水位升到設定點浮起、降到低水位落下，也可點一下手動抬起
  | 'atsA'       // 自動切換開關 ATS 的限制開關 LSA：切換機構停在常用側（A）時動作
  | 'atsB'       // ATS 的限制開關 LSB：切換機構停在備用側（B）時動作
  | 'sel';       // 多段切換開關（第八題 VS／AS）：旋鈕停在 pos 列出的檔位時閉合

export type ElementDef =
  /** 多線圈器具（KR 的 SC／RC）以 name 區分；polar＝有極性（比壓器、比流器、電表線圈），兩端不能對調 */
  | { kind: 'coil'; t: [string, string]; name?: string; polar?: boolean }
  | { kind: 'lamp'; t: [string, string] }
  | { kind: 'buzzer'; t: [string, string] }
  /** polar：有方向的導體（比流器一次側 K→L），兩端不能對調 */
  | { kind: 'link'; t: [string, string]; fuse?: boolean; polar?: boolean }
  /** pos：driver 為 sel 時，旋鈕在哪幾個檔位這個接點閉合 */
  | { kind: 'contact'; t: [string, string]; type: 'a' | 'b'; driver: ContactDriver; name: string; pos?: number[] };

export type DeviceKind =
  | 'MC' | 'TR' | 'TRF' | 'KR' | 'THRY' | 'PB' | 'PL' | 'BZ' | 'DF' | 'NFB' | 'TB1' | 'TB2' | 'TB16' | 'TBM4' | 'TBM3' | 'GBAR' | 'EBAR'
  // 第三題起新增
  | 'RY'      // 輔助電驛 2c（8 腳底座）
  | 'MR'      // 棘輪電驛 2c（8 腳底座，線圈每得電一次接點翻轉一次）
  | 'LC'      // 液面控制器 61F-G（引線已配至 TB7）
  | 'ELEC'    // 電極棒 E1 E2 E3（屋頂水塔，引線已配至 TB6）
  | 'FS'      // 浮球開關 1a1b（給水源，引線已配至 TB6）
  | 'COS'     // 切換開關 二段式 1a1b：M、A 兩個接點各自兩端引接到 4P 小 TB（M M A A），共用點由考生自己跨接
  | 'THRY2'   // 電磁開關附的積熱電驛（二加熱子，95 96 98 直接接線）
  | 'TB8'     // 8P 端子台（TB6／TB7：一側考場引接、一側考生接線）
  | 'TB4M'    // 4P 主電路端子台（U V W 已配妥、引出到電動機；G 外殼接地由考生接）
  // 第四題起新增
  | 'LC2'     // 液面控制器 61F-G2（雙用型：U1 起停、U2 異常水位；引線已配至 TB5）
  | 'BS'      // 水銀浮球開關 1a（污水池，引線已配至 TB7）
  | 'TB12'    // 12P 引接端子台（TB5：61F-G2 的引線）
  // 第五題起新增
  | 'MCP'     // 電磁接觸器，三個主接點由考生配線（MCB：直流煞車用）
  | 'TRREC'   // 變壓器 220V/24V ＋ 橋式整流器（一次側引接至 TB6、直流輸出引接至 TB5）
  | 'CNT'     // 計數器（AC 220V、外部復歸、控制接點 1c；8 條引線引接至 8P 小 TB）
  | 'LS'      // 限制開關 1a1b（柱塞型；c a b 引接至 3P 小 TB，通電測試按住＝壓下）
  | 'TB4W'    // 4P 主電路端子台，上排 U V W 可由考生接線（直流煞車接到電動機）
  // 第六題起新增
  | 'TRI'     // 通電延遲限時電驛：限時接點 1c（8-5／8-6）＋瞬時接點 1a（1-3）
  | 'RY3'     // 輔助電驛 3c（11 腳底座）
  | 'PH'      // 光電開關（透過型，接點 1c；電源、接點、接地都引接至 TB5）
  | 'NFB2'    // 無熔線開關 2P（單相）
  // 第七題起新增
  | 'TRN'     // 通電延遲限時電驛，限時接點 1c（8-5 限時 b／8-6 限時 a），沒有瞬時接點
  | 'ATS'     // 自動切換開關（切換馬達 TM、限制開關 LSA／LSB；引線已配至 ATS 盤的 TB2 再到控制箱 TB1）
  | 'TBL'     // 16P 引接端子台（有編號）：控制箱 TB1／ATS 盤 TB2，每格標著引接自 ATS 盤的哪一條線
  // 第八題起新增
  | 'PT'      // 比壓器 1φ 220/110V（一次、二次與外殼接地都引接至 TB7）
  | 'CT'      // 比流器 50/5A（一次側 K、L 由考生穿主線路；二次側 k、ℓ 與外殼接地引接至 TB6）
  | 'WH'      // 瓦時計 3φ3W（P1 P2 P3 1S 1L 3S 3L 引接至 TB5）
  | 'VARH'    // 乏時計 3φ3W（同上）
  | 'PFM'     // 功因計 3φ3W 平衡式（P2 P3 1S 1L 引接至 TB12）
  | 'VM'      // 伏特計（V1 V2 引接至 TB8）
  | 'AM'      // 安培計（A1 A2 引接至 TB12）
  | 'VS'      // 伏特計用切換開關（R S T V1 V2 引接至 TB9；OFF／RS／ST／TR）
  | 'AS'      // 安培計用切換開關（R T A1 A2 引接至 TB10；OFF／R／S／T）
  | 'DFL'     // 栓型保險絲，上下端子已引接至端子台（第八題：PT 一次側保險絲引接至 TB7）
  | 'TB3P'    // 3P 主電路端子台，由考生配線（第八題 TB1：NFB 負載側，主線路從這裡出發）
  | 'TBLD'    // 負載端子台 A B C G（第八題 TB2：模擬 10kVA 負載，外殼接地由考生配線）
  | 'TBM6'    // 引接端子台 6P（無編號）
  | 'TB20'    // 引接端子台 20P（無編號）
  | 'TB10V'   // 引接端子台 10P 直立（無編號）
  | 'TB10D';  // 過門線端子台 10P（TB3／TB4）

export interface DeviceDef {
  kind: DeviceKind;
  w: number;           // 標準尺寸 (mm)
  h: number;
  shape?: 'rect' | 'circle';
  terminals: TerminalDef[];
  elements: ElementDef[];
  /** 端子最多可接導線數（預設 2） */
  capacity?: number;
  /** 資訊卡示意圖專用座標（拉開間距，方便大字顯示）；未提供則用實物座標 */
  card?: {
    w: number; h: number;
    /** 示意圖固定照這個長寬比畫（例：限時電驛的方形底座），不因緊湊模式被壓扁 */
    keepAspect?: boolean;
    pos: Record<string, [number, number]>;
  };
}

/** 題目中放置的器具實例 */
export interface DeviceInstance {
  id: string;          // MCF, MCR, TR, FWD, ...
  kind: DeviceKind;
  panel: PanelId;
  x: number;           // 左上角 (mm)
  y: number;
  w?: number;          // 覆寫尺寸
  h?: number;
  label?: string;      // 顯示名稱（預設 id）
  desc?: string;       // 用途說明（例：逆轉用），同一種器具在不同題目扮演不同角色
  color?: string;      // PB/PL 顏色
  /** 只顯示不可接（例如第七題 ATS 盤的 TB2） */
  display?: boolean;
  /** 按鈕按下自鎖（非自復型，例如 EMS 緊急停止）：按一下鎖住、再按一下解除 */
  latch?: boolean;
  /** 計時器設定秒數（未設定則用通電測試的滑桿值） */
  timerSec?: number;
  spec?: string;       // 材料表規格（覆寫器具庫預設，例：MC 各顆容量不同）
  /** 水銀浮球開關：水位升到 levelOn 浮起（閉合）、降到 levelOff 落下（打開），水位為 0～1 */
  levelOn?: number;
  levelOff?: number;
  /** 計數器設定值（計到這個數輸出接點動作） */
  preset?: number;
  /** 接到這個器具的導線屬於哪一種主電路：dc＝直流煞車（藍）、ac＝變壓器電源側（黑） */
  wireClass?: 'dc' | 'ac';
  /** 引接端子台上下顛倒：考生接線那排在上、引接那排在下（引接來源在端子台下方時用） */
  flip?: boolean;
  /** 儀表倍率（第八題）：伏特計＝PT 比、安培計＝CT 比；瓦時計／乏時計＝PT 比 × CT 比 */
  ratio?: number;
}

export interface DuctRect { panel: PanelId; x: number; y: number; w: number; h: number }

/** 使用者導線：兩端子的全域 id  `MCF.a左上` */
export interface Wire {
  id: string;
  a: string;
  b: string;
  panel: PanelId;
}

/** 過門線：TB3.n <-> TB4.n */
export interface PassThrough { a: string; b: string }

export type SimAction =
  /** device 省略＝題目的主開關；第七題有兩只各管一路電源的 NFB，要指定是哪一只 */
  | { do: 'nfb'; on: boolean; device?: string }
  | { do: 'press'; device: string; ms: number }
  | { do: 'wait'; ms: number }
  | { do: 'trip'; device: string; on: boolean }
  /** 直接設定切換式器具（COS 手動／自動、FS 有水／無水）的狀態 */
  | { do: 'set'; device: string; on: boolean }
  /** 水位 0（空）～1（滿）。第三題水塔：E2 在 0.35、E1 在 0.85；第四題污水池：各浮球的 levelOn／levelOff */
  | { do: 'level'; value: number }
  /** 多段切換開關（VS／AS）轉到第幾檔（0＝OFF） */
  | { do: 'sel'; device: string; pos: number }
  /**
   * meters：儀表讀值要落在 [最小, 最大] 之間（鍵：伏特計／安培計的器具 id；瓦時計／乏時計為 kW／kvar，負值＝逆轉；
   * 功因計為 cosφ，滯後為正、超前為負）
   */
  | { do: 'expect'; state: Record<string, boolean>; note: string; meters?: Record<string, [number, number]> };

export interface Scenario { name: string; steps: SimAction[] }

export interface TeacherStep {
  n: number;
  text: string;              // 原文
  chain: string;             // 'DF1.下 > MCF.b右上 > ⊘1 > BZ.1 > OFF.b上'
}

/** 電動機場景（正反轉／Y-Δ） */
export interface MotorScene { kind?: 'motor'; fwd?: string; rev?: string; star?: string; delta?: string; timer?: string; thry?: string; ems?: string }
/**
 * 抽水泵場景（兩台泵、給水源浮球、屋頂水塔電極棒）：
 * 模擬器依 pumps 的接觸器吸合推算水位變化（自動水位開啟時）；fs／elec／lc／mr／cos／thry 給場景顯示用。
 */
export interface PumpScene {
  kind: 'pump';
  pumps: string[];          // 各台泵的接觸器 id（MC1、MC2）
  thry: string[];           // 對應的積熱電驛 id
  fs: string;               // 浮球開關
  elec: string;             // 電極棒
  lc: string;               // 液面控制器
  mr?: string;              // 棘輪電驛（交替）
  cos?: string;             // 切換開關
  x?: string;               // 輔助電驛（滿水）
}

/**
 * 污排水泵場景（第四題）：污水持續流入污水池，兩台泵往外排；BS1（高水位）起動、BS2（異常水位）兩台並列。
 * 模擬器依 pumps 的接觸器吸合推算水位變化（自動水位開啟時）。
 */
export interface SumpScene {
  kind: 'sump';
  pumps: string[];          // 各台泵的接觸器 id（MC1、MC2）
  thry: string[];           // 對應的積熱電驛 id
  bs: string[];             // 浮球開關（BS1 高水位、BS2 異常水位）
  lc: string;               // 液面控制器 61F-G2
  apn?: string;             // 交互電驛
  cos?: string;             // 切換開關
  x?: string;               // 輔助電驛（異常水位）
}

/**
 * 沖床機場景（第五題）：電動機帶動沖頭，每沖一次壓一下限制開關讓計數器加一；計到設定值停機並直流煞車。
 */
export interface PressScene {
  kind: 'press';
  mc: string;               // 運轉用接觸器
  brake: string;            // 煞車用接觸器（MCB）
  motor: string;            // 電動機端子台（上面有 brake 元件：U-W 通直流＝煞車中）
  rec: string;              // 變壓器＋整流器
  counter: string;          // 計數器
  ls: string;               // 限制開關
  thry: string;             // 積熱電驛
}

/**
 * 自動門場景（第六題）：門由 MCF 開、MCR 關；開到底壓到 LS1、關到底壓到 LS2；外側 PH1、內側 PH2 偵測有人。
 * 模擬器依接觸器吸合推算門的位置，並（門自動帶動時）讓限制開關跟著門動作。
 */
export interface DoorScene {
  kind: 'door';
  open: string;             // 開門用接觸器（MCF）
  close: string;            // 關門用接觸器（MCR）
  lsOpen: string;           // 全開限制開關（LS1）
  lsClose: string;          // 全關限制開關（LS2）
  ph: string[];             // 光電開關：[外側 PH1, 內側 PH2]
  lamps?: string[];         // [歡迎光臨 Y1, 謝謝光臨 Y2]
  thry: string;
  ems?: string;
}

/**
 * 常用／備用電源自動切換場景（第七題）：兩路電源各經一只 NFB 到 ATS，切換機構停在哪一側負載就由哪一路供電；
 * 發電機以模擬指示燈代表。
 */
export interface AtsScene {
  kind: 'ats';
  ats: string;              // 自動切換開關
  nfb: [string, string];    // [常用電源 NFB1, 備用電源 NFB2]
  lamps: { normal: string; standby: string; moving: string; gen: string };   // W、R、Y1、Y2
  /** 狀態清單要列出的限時電驛與用途 */
  timers?: { id: string; name: string }[];
}

/**
 * 儀表監視盤場景（第八題）：三相負載經比流器、比壓器接到瓦時計、乏時計、功因計、伏特計、安培計；
 * 讀值由 engine/metering.ts 依實際接線用相量算出。
 */
export interface MeterScene {
  kind: 'meter';
  nfb: string;
  /** 負載端子台（上面掛模擬的三相平衡負載） */
  load: string;
  wh: string; varh: string; pf: string; vm: string; am: string; vs: string; as: string;
  pt: string[]; ct: string[];
}

/** 題目自訂的電源點：某個端子帶哪一相；nfb 有寫的話那只無熔線開關投入才有電 */
export interface SourceDef { t: string; phase: 'A' | 'B' | 'C'; nfb?: string }
/** 盤面上的附加外框（第二個箱體、箱體之間的導線管），純顯示 */
export interface ExtraShape { kind: 'board' | 'pipe' | 'window'; panel: PanelId; x: number; y: number; w: number; h: number; name?: string }

export interface QuestionDef {
  id: string;
  /** 存檔版本（預設 2）：題目的端子／引接改到舊存檔對不上時加 1，舊的接線進度就不再載入 */
  rev?: number;
  title: string;
  minutes: number;
  panels: Record<PanelId, { name: string; w: number; h: number; mirror?: boolean; note?: string }>;
  devices: DeviceInstance[];
  ducts: DuctRect[];
  passThrough: PassThrough[];
  timerDefaultSec: number;
  teacherSteps: TeacherStep[];
  scenarios: Scenario[];
  images: { circuit: string; layout: string };
  /** 單線圖（重繪，符號腳位綁實體端子；見 model/schematic.ts） */
  schematic?: SchDiagram;
  /** 場景動畫：電動機（預設；器具 id 省略則依 MCF／MCR／MCS／MCD、TR｜TR1、THRY、EMS 猜）或抽水泵（第三題） */
  scene?: MotorScene | PumpScene | SumpScene | PressScene | DoorScene | AtsScene | MeterScene;
  /**
   * 參考接線裡屬於「考生要配的主線路」的步驟編號（第五題：變壓器電源側＋直流煞車）。
   * 有設定的題目可以切換成「主線路已接好」：這幾步的線先幫你接上並鎖住，只練控制電路。
   */
  mainSteps?: number[];
  /** TB1 位在主開關（NFB）的負載側（第四題：電源 → NFB3 → TB1 → NFB1／NFB2），NFB 沒投入時 TB1 沒電 */
  tb1AfterNfb?: boolean;
  /**
   * 自訂電源（第七題：常用、備用兩路電源各經 NFB1／NFB2，控制電源由考場從負載側引到 TB1）。
   * 有設定就取代預設的「TB1 永遠有電＋NFB 負載側」，各只 NFB 可以分開投入。
   */
  sources?: SourceDef[];
  /** 盤面附加外框：第二個箱體（ATS 盤）、PVC 導線管、門板上的視窗（第八題：看得到器具板上的瓦時計、乏時計） */
  extra?: ExtraShape[];
  /** 必須接地的非接地端子（第八題：PT 二次側 P2、CT 二次側 ℓ）：經導線／引接線要連到 G 端子板 */
  mustGround?: { t: string; text: string }[];
  /**
   * 接地線線徑（mm²，依官方材料表）：鍵是接地線「不在 G 端子板上」那一端的端子（TB7.6）或器具（TB2、E），其餘用 default。
   * 盤面依線徑畫粗細，滑鼠停在接地線上會顯示線徑。
   */
  groundMm2?: Record<string, number>;
}
