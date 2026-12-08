import { currentQuestion, QUESTIONS, switchQuestion } from './model/questions';
import { expandChainOf, teacherWiresOf } from './model/questions/common';
import type { PanelId, Wire } from './model/types';
import { defOf, ROLE_COLOR, ROLE_NAME, phaseLabel, groundOk, powerWireClass } from './library';
import { Store, type Mode } from './store';
import { Simulator } from './engine/simulator';
import { grade } from './engine/grader';
import { PanelView } from './view/panel';
import { InfoCard } from './view/infoCard';
import { Hud } from './view/hud';
import { showImage, showReport } from './view/report';
import { showLibrary } from './view/library';
import { showTooltip, hideTooltip } from './view/tooltip';
import { sfx } from './view/sfx';
import { showMenu, type MenuItem } from './view/contextMenu';
import { SchematicWindow } from './view/schematic';
import { Explainer } from './view/explain';
import { buildChecklist } from './view/checklist';
import { referenceNets } from './model/schematic';
import { DrillView } from './drill/view';
import { openDeviceDialog } from './view/deviceDialog';
import { openProbeTrainer } from './view/probeTrainer';
import { Scene } from './view/scene';
import { PumpScene } from './view/scenePump';
import { SumpScene } from './view/sceneSump';
import { PressScene } from './view/scenePress';
import { DoorScene } from './view/sceneDoor';
import { AtsScene } from './view/sceneAts';
import { MeterScene } from './view/sceneMeter';
import { FloatWin } from './view/floatWin';
import { computeProgress, type NetProgress, type Progress } from './model/schemProgress';

const q = currentQuestion();
const store = new Store(q);
const toastEl = document.getElementById('toast')!;
const sideEl = document.getElementById('side')!;

let pending: string | null = null;
let sim: Simulator | null = null;
let simTimer: number | null = null;
/** 動作解說：每一波動作後暫停到這個時間（performance.now）；瞬停的復電時刻（模擬時間，解說放慢也不會拉長） */
let holdUntil = 0;
let dipRestoreAt: number | null = null;
/** 連續拉線：接完一條，終點自動當下一條的起點（右鍵／Esc／點空白結束）。選單可關，記在瀏覽器 */
const CHAIN_KEY = 'yishipei:chain';
let chainOn = (() => { try { return localStorage.getItem(CHAIN_KEY) !== '0'; } catch { return true; } })();
let cardPinned: string | null = null;   // 點器具：畫布上的器具固定放大（側欄資訊卡也跟著）
let pinArmed = false;                   // 固定中的器具已選過端子 → 滑鼠移出它就自動還原
let mobilePanel: PanelId = store.state.panel;
let mobileSide: 'card' | 'drawer' = 'card';
const undoStack: Wire[][] = [];
let toastTimer = 0;

function toast(msg: string, kind: 'ok' | 'bad' | '' = ''): void {
  toastEl.textContent = msg;
  toastEl.className = `show ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2000);
}

const isMobile = () => matchMedia('(max-width: 980px)').matches;
/** 通電中（通電測試，或「看動作」的參考接線示範）：器具可以操作、不能拉線 */
const simulating = () => store.state.mode === 'sim' || store.state.mode === 'demo';
const canWire = () => !simulating();

/* ---------- 端子資訊 ---------- */
function terminalInfo(tid: string) {
  const [d, t] = tid.split('.');
  const inst = q.devices.find(x => x.id === d);
  const def = inst && defOf(inst.kind).terminals.find(x => x.id === t);
  return { inst, def };
}
/** 端子詳情。withDevice=false 用於附掛在器具面板內（標題已有器具名，不重複） */
function terminalDetail(tid: string, withDevice: boolean): string {
  const { inst, def } = terminalInfo(tid);
  if (!inst || !def) return tid;
  const partners = store.state.wires.filter(w => w.a === tid || w.b === tid).map(w => (w.a === tid ? w.b : w.a));
  const pre = q.passThrough.find(p => (p.a === tid || p.b === tid) && !p.a.startsWith('TB3.'));
  let to = partners.length ? `→ ${partners.map(p => `<b>${p}</b>`).join('、')}` : '<span style="color:#98a2ad">尚未接線</span>';
  if (pre) to = `<span style="color:#98a2ad">引接自 ${pre.a === tid ? pre.b : pre.a}</span>　${to}`;
  const live = sim?.terminalPhase(tid);
  const head = withDevice
    ? `${inst.label ?? inst.id}${inst.desc ? `<small style="color:#98a2ad;font-weight:400">（${inst.desc}）</small>` : ''} · `
    : '';
  return `<div class="tt-title">${head}${def.label || '無編號'}${def.sub ? ` <small>(${def.sub})</small>` : ''}<span class="role" style="background:${ROLE_COLOR[def.role]}">${ROLE_NAME[def.role]}</span></div>
    <div class="tt-sub">${partners.length}/2 條線${live ? `　· 帶電 ${phaseLabel(live)}` : ''}${canWire() ? (pending ? '　· 點擊完成拉線' : '　· 點擊開始拉線') : ''}</div>
    <div class="tt-to">${to}</div>`;
}

/* ---------- 面板 ---------- */
/** 兩塊板子（器具板、操作面板）畫在同一張畫布上 */
function makeBoard(): PanelView {
  const host = document.querySelector<HTMLElement>('.panel-wrap')!;
  return new PanelView(host, q, {
    canWire,
    countAt: tid => store.countAt(tid),
    terminalClick: tid => onTerminal(tid),
    terminalHover: (tid, x, y) => onTerminalHover(tid, x, y),
    deviceHover: dev => onDeviceHover(dev),
    deviceClick: dev => { sfx.click(); cardPinned = cardPinned === dev ? null : dev; updateCard(); },
    deviceOpen: dev => openSettings(dev),
    wireClick: wid => { sfx.click(); store.update({ selectedWire: store.state.selectedWire === wid ? null : wid }); },
    wireHover: wid => board.setHoverWire(wid),
    backgroundClick: () => { cardPinned = null; if (pending) cancelPending(); else if (store.state.selectedWire) store.update({ selectedWire: null }); else updateCard(); },
    contextMenu: (kind, id, x, y) => {
      // 拉線中右鍵＝放下這條線（結束連續拉線），不開選單
      if (pending) { cancelPending(); toast('已結束拉線'); return; }
      showMenu(x, y, menuItems(kind, id, x, y));
    },
    middleClick: (tid, dev, x, y) => summonSchem(tid, dev, x, y),
    viewChanged: () => updateCard(),
    press: (dev, down) => { act(s => s.press(dev, down)); if (down && sim) sfx.click(); },
    nfbToggle: id => { if (sim) { act(s => s.nfb(!s.nfbIs(id), undefined, id)); sfx.click(); } },
    thryTrip: (dev, on) => { if (sim) { act(s => s.trip(dev, on)); sfx.click(); toast(on ? `${dev} 跳脫（模擬過載）` : `${dev} 復歸`, on ? 'bad' : 'ok'); } },
  });
}
const board = makeBoard();

let hoverTid: string | null = null;
let hoverAt = { x: 0, y: 0 };

/** 端子詳情：跟著游標的浮動提示框 */
function applyTerminalDetail(): void {
  if (!hoverTid) { hideTooltip(); return; }
  showTooltip(terminalDetail(hoverTid, true), hoverAt.x, hoverAt.y);
}

function onTerminalHover(tid: string | null, x: number, y: number): void {
  hoverTid = tid; hoverAt = { x, y };
  // 單線圖：這個端子所在的節點（那條線）亮起
  schem?.setHover(tid ? { terms: [toRef(tid)] } : {});
  applyTerminalDetail();
  board.setHoverTerminal(tid);
}

/* ---------- 單線圖（教學互動） ---------- */
/** 面板器具 → 單線圖上的器具（引接小 TB 對應到本體；TB3/TB4 無符號） */
const schemDev = (dev: string | null): string | null => {
  if (!dev) return null;
  const base = dev.endsWith('_TB') ? dev.slice(0, -3) : dev;
  return schem?.has(base) ? base : null;
};
// 考場引接線：器具本體端子 ↔ 引接小 TB 端子（過門線 TB3↔TB4 不算）
const preLinks = q.passThrough.filter(p => !p.a.startsWith('TB3.'));
const toBody = new Map(preLinks.map(p => [p.b, p.a]));
const toSmallTb = new Map(preLinks.map(p => [p.a, p.b]));
/** 引接可能不只一層（第七題：ATS → ATS 盤 TB2 → 控制箱 TB1），一路追到底 */
const chase = (m: Map<string, string>, t: string): string => { let x = t; for (let i = 0; i < 4 && m.has(x); i++) x = m.get(x)!; return x; };
const bodyOf = (tid: string) => chase(toBody, tid);
const refNets = referenceNets(teacherWiresOf(q), q.passThrough);
/** 接線進度（每次導線變動重算）：節點四態與「符號目前認領哪一組端子」 */
let prog: Progress | null = null;
let selNet: string | null = null;
/** 這幾個端子在器具上是哪個元件（接點名稱），找不到就列端子號 */
function elemName(terms: string[]): string {
  const dev = terms[0]?.slice(0, terms[0].indexOf('.')) ?? '';
  const local = terms.map(t => t.slice(dev.length + 1));
  const inst = q.devices.find(d => d.id === dev);
  const e = inst && defOf(inst.kind).elements.find(x => x.t.length === local.length && x.t.every(t => local.includes(t)));
  return e?.kind === 'contact' ? e.name : local.join('-');
}
const schem = q.schematic ? new SchematicWindow(q.schematic, {
  netOf: tid => refNets.root(tid),
  body: tid => bodyOf(tid),
  color: dev => { const c = q.devices.find(d => d.id === dev)?.color; return c === '#f4f4f2' ? '#7d848e' : c; },   // 白燈在白底圖上改用灰色
  elemName,
}, {
  // 圖上滑到符號 → 面板上的器具與這個接點實際要接的端子（按鈕／燈是在引接小 TB 上接）
  hoverSym: (sym, dev) => {
    if (!sym && !dev) { board.setSchemHighlight([]); return; }
    const d = sym?.dev ?? dev!;
    // 符號改認後，亮的是它實際對應的那組端子
    const terms = sym ? sym.t.map(t => prog?.bind.get(t) ?? t).flatMap(t => [t, onBoard(t)]) : [];
    board.setSchemHighlight([d, `${d}_TB`], terms);
  },
  clickSym: dev => board.panToDevice(dev),
  clickNet: net => { selNet = net && net !== selNet ? net : null; applyNetSel(); if (!selNet && store.state.mode !== 'guide') board.setHighlight([], []); },
}) : null;
const refPins = new Set(schem?.terminals() ?? []);
/** 盤面端子 → 圖上的參考腳位（符號改認後的對應）；被換掉、目前沒有符號認領的那組接點回空字串（不對到任何節點） */
function toRef(tid: string): string {
  // 往器具本體一層一層追：先碰到有符號認領的端子就用它
  let b = tid;
  for (let i = 0; i < 4; i++) {
    const u = prog?.unbind.get(b); if (u !== undefined) return u;
    if (refPins.has(b)) return '';
    const n = toBody.get(b); if (!n) break;
    b = n;
  }
  return tid;
}
const onBoard = (t: string) => chase(toSmallTb, t);
const tn = (t: string) => {
  const b = onBoard(t);
  const own = b.startsWith(`${t.slice(0, t.indexOf('.'))}_TB.`);   // 器具自己的引接小 TB
  return `<b>${t}</b>${b === t ? '' : own ? '<small>（接在引接 TB）</small>' : `<small>（接在 ${b}）</small>`}`;
};
function netCaption(n: NetProgress): string {
  if (n.state === 'bad') {
    const parts: string[] = [];
    if (n.clash.length) parts.push(`和另一個節點（${n.clash.map(tn).join('、')}）被接在一起`);
    if (n.stray.length) parts.push(`接到圖上沒有用到的端子 ${n.stray.map(tn).join('、')}`);
    return `<b class="bad">接錯</b>：這個節點${parts.join('；')}。盤面上脈動的圈是有問題的端子`;
  }
  if (n.state === 'done') return `這個節點的 ${n.terms.length} 個點都接通了`;
  return `這個節點共 ${n.terms.length} 點，已接通 ${n.connected.length}；還沒接：${n.missing.map(tn).join('、')}（盤面上脈動的圈）`;
}
/** 選取的節點：圖上加粗＋說明；盤面上已接通的端子淡圈、還沒接（或接錯）的脈動圈 */
function applyNetSel(): void {
  if (!schem) return;
  const n = selNet ? prog?.byId.get(selNet) : undefined;
  schem.setSelNet(n ? selNet : null, n ? netCaption(n) : '');
  if (!n || store.state.mode === 'guide') return;
  const strong = n.state === 'bad' ? [...n.clash, ...n.stray] : n.missing;
  board.setHighlight((n.state === 'bad' ? n.terms : n.connected).map(onBoard), strong.map(onBoard));
}

/** 中鍵／D 鍵：已開就收起；沒開就在游標旁叫出，並聚焦到游標下的端子（它所在的那段線）或器具 */
function summonSchem(tid: string | null, dev: string | null, x: number, y: number): void {
  if (!schem) return;
  if (schem.isOpen) { schem.close(); return; }
  const d = schemDev(dev ?? (tid ? tid.slice(0, tid.lastIndexOf('.')) : null));
  schem.openAt(x, y, { terms: tid ? [toRef(tid)] : [], devs: !tid && d ? [d] : [] });
}
// 記住游標位置與它底下的端子／器具，給 D 鍵用
let mouseAt = { x: innerWidth / 2, y: innerHeight / 2 };
window.addEventListener('pointermove', e => { mouseAt = { x: e.clientX, y: e.clientY }; }, { passive: true });

/** 固定放大的器具上已選過端子後，滑鼠移出它（到別的器具或空白）就自動還原，才能去接下一個端子 */
let hoverDevId: string | null = null;
function onDeviceHover(dev: string | null): void {
  hoverDevId = dev;
  const sd = schemDev(dev); if (!hoverTid) schem?.setHover({ devs: sd ? [sd] : [] });
  if (cardPinned && pinArmed && dev !== cardPinned) { cardPinned = null; updateCard(); }
}
function closePopovers(): void { cardPinned = null; }

const panelOf = (tid: string): PanelId | null => terminalInfo(tid).inst?.panel ?? null;

function onTerminal(tid: string): void {
  if (cardPinned && tid.slice(0, tid.lastIndexOf('.')) === cardPinned) pinArmed = true;
  const panel = panelOf(tid);
  if (!panel) return;
  if (!pending) {
    if (store.countAt(tid) >= 2) { sfx.error(); toast(`${tid} 已接 2 條線（端子容量上限）`, 'bad'); return; }
    pending = tid;
    sfx.pick();
    board.setPending(tid);
    board.dimExcept(panel);
    toast(`從 ${tid} 拉線中…點另一端子完成（Esc 取消）`);
    render();
    return;
  }
  if (pending === tid) { cancelPending(); return; }
  if (panelOf(pending) !== panel) { sfx.error(); toast('器具板與操作面板之間要經過 TB3 ↔ TB4 過門線，不能直接連', 'bad'); return; }
  if (store.countAt(tid) >= 2) { sfx.error(); toast(`${tid} 已接 2 條線`, 'bad'); return; }
  if (store.hasWire(pending, tid)) { sfx.error(); toast('這兩個端子已經有導線', 'bad'); return; }
  if (store.state.mainDone && powerWireClass(q.devices, { a: pending, b: tid })) { sfx.error(); toast('主線路已設成「已接好」，不用再接；要自己接請到 ☰ 或導線分頁切換', 'bad'); return; }
  if (!groundOk(q, pending, tid)) { sfx.error(); toast('接地端子只能與接地端子相接（G ↔ E、電動機 G ↔ G 端子板、E3 ↔ G，綠色接地線）', 'bad'); return; }
  const a = pending;
  if (store.state.mode === 'guide' && !guideAccepts(a, tid)) {
    sfx.error();
    toast(`步驟 ${q.teacherSteps[store.state.guideStep]?.n} 沒有這條線：${a} ↔ ${tid}`, 'bad');
    cancelPending();
    return;
  }
  undoStack.push([...store.state.wires]);
  pending = null;
  board.setPending(null); board.dimExcept(null);
  closePopovers();
  store.addWire(a, tid, panel);
  sfx.connect();
  toast(`已接 ${a} ↔ ${tid}`, 'ok');
  if (store.state.mode === 'guide') advanceGuide();
  continueThroughDoor(a, tid);
  if (!pending) continueChain(a, tid);
}

/**
 * 連續拉線：剛接上的終點還有空位就直接當下一條的起點（跳接一串只要點 N+1 次）。
 * 步驟引導時只有「目前步驟還有線要從這個端子出發」才接續，不會帶著線跑到別的步驟。
 */
function continueChain(a: string, end: string): void {
  if (!chainOn || store.countAt(end) >= 2) return;
  if (store.state.mode === 'guide' && !guideRemaining(store.state.guideStep).some(([x, y]) => x === end || y === end)) return;
  const panel = panelOf(end); if (!panel) return;
  pending = end;
  board.setPending(end); board.dimExcept(panel);
  toast(`已接 ${a} ↔ ${end}　→ 繼續從 ${end} 拉線（右鍵／Esc 結束）`, 'ok');
  render();
}

/** TB3.n ↔ TB4.n 過門線的另一端 */
function doorPartner(tid: string): string | null {
  const p = q.passThrough.find(l => l.a.startsWith('TB3.') && (l.a === tid || l.b === tid));
  return p ? (p.a === tid ? p.b : p.a) : null;
}
/** 接到 TB3.n（或 TB4.n）之後，自動從另一塊板的對應點接續拉線，鏡頭跟過去 */
function continueThroughDoor(a: string, b: string): void {
  const end = doorPartner(a) ? a : doorPartner(b) ? b : null;
  if (!end) return;
  const next = doorPartner(end)!;
  const panel = panelOf(next);
  // 對面那點已經有線（例如剛從那邊過門過來）就不再接續，避免兩邊乒乓
  if (!panel || store.countAt(next) > 0 || store.countAt(end) !== 1) return;
  if (store.state.mode === 'guide' && !guideRemaining(store.state.guideStep).some(([x, y]) => x === next || y === next)) return;
  pending = next;
  mobilePanel = panel; hud.setMobileState(panel, mobileSide);
  board.setPending(next); board.dimExcept(panel);
  board.doorPulse(end, next);
  board.panTo(next);
  sfx.pick();
  toast(`已接 ${a} ↔ ${b}　→ 過門線接續：從 ${next} 繼續拉線（Esc 取消）`, 'ok');
  render();
}

function cancelPending(): void {
  pending = null;
  board.setPending(null); board.dimExcept(null);
  render();
}

const LOCKED_MSG = '這條是預先接好的主線路；要自己接請到 ☰ 或導線分頁切換成「自己接」';
const DEMO_MSG = '「看動作」是接好的參考接線，不能改；要自己接請切到「自由配線」';
function removeWire(id: string): void {
  if (store.demo) { sfx.error(); toast(DEMO_MSG, 'bad'); return; }
  if (store.isLocked(id)) { sfx.error(); toast(LOCKED_MSG, 'bad'); return; }
  undoStack.push([...store.state.wires]);
  store.removeWire(id);
  sfx.remove();
}
/** 刪除某端子／某器具上的所有導線（一次可復原） */
function removeWiresWhere(pred: (w: Wire) => boolean, what: string): void {
  const ids = store.state.wires.filter(pred).filter(w => !store.isLocked(w.id)).map(w => w.id);
  if (!ids.length) { if (store.state.wires.some(pred)) toast(LOCKED_MSG, 'bad'); return; }
  undoStack.push([...store.state.wires]);
  for (const id of ids) store.removeWire(id);
  sfx.remove();
  toast(`已刪除 ${what} 的 ${ids.length} 條線（Ctrl+Z 復原）`, 'ok');
}

/* ---------- 三用電表量測教學（第八題的 VS／AS） ---------- */
const hasSwitch = q.devices.some(d => d.kind === 'VS' || d.kind === 'AS');
/** 這個器具是切換開關，或是它的引接端子台 → 回傳哪一種開關 */
function probeKindOf(dev: string): 'VS' | 'AS' | null {
  const kindOf = (id: string) => q.devices.find(d => d.id === id)?.kind;
  const k = kindOf(dev);
  if (k === 'VS' || k === 'AS') return k;
  for (const p of q.passThrough ?? []) {
    const [a, b] = [p.a, p.b].map(t => t.slice(0, t.lastIndexOf('.')));
    const other = a === dev ? b : b === dev ? a : null;
    const ok = other ? kindOf(other) : undefined;
    if (ok === 'VS' || ok === 'AS') return ok;
  }
  return null;
}
function openProbe(kind: 'VS' | 'AS' = 'VS'): void {
  // 量測是斷電做的：通電中的蜂鳴器先停；看動作關掉視窗後照常繼續
  sfx.buzzer(false);
  openProbeTrainer(kind);
}

/* ---------- 右鍵選單 ---------- */
const wireName = (w: Wire) => `${w.a} ↔ ${w.b}`;
function menuItems(kind: 'terminal' | 'wire' | 'device' | 'blank', id: string | null, mx = 0, my = 0): MenuItem[] {
  const items: MenuItem[] = [];
  const devOf = (tid: string) => tid.slice(0, tid.lastIndexOf('.'));
  const pinItem = (dev: string): MenuItem => ({
    label: cardPinned === dev ? '解除固定' : '放大並固定',
    hint: cardPinned === dev ? 'Esc' : '',
    action: () => { cardPinned = cardPinned === dev ? null : dev; updateCard(); },
  });
  const devWires = (dev: string) => store.state.wires.filter(w => devOf(w.a) === dev || devOf(w.b) === dev);

  if (kind === 'terminal' && id) {
    const tid = id, n = store.countAt(tid);
    if (canWire()) {
      if (pending && pending !== tid) items.push({ label: `完成拉線 ${pending} ↔ ${tid}`, disabled: n >= 2, action: () => onTerminal(tid) });
      else if (pending === tid) items.push({ label: '取消拉線', hint: 'Esc', action: cancelPending });
      else items.push({ label: `從 ${tid} 開始拉線`, hint: n >= 2 ? '已滿 2 條' : `${n}/2`, disabled: n >= 2, action: () => onTerminal(tid) });
      const here = store.state.wires.filter(w => w.a === tid || w.b === tid);
      if (here.length) items.push({ sep: true });
      for (const w of here) items.push({ label: `刪除 ${wireName(w)}`, danger: true, action: () => { removeWire(w.id); toast(`已刪除 ${wireName(w)}`, 'ok'); } });
    }
    items.push({ sep: true }, pinItem(devOf(tid)));
  } else if (kind === 'wire' && id) {
    const w = store.state.wires.find(x => x.id === id);
    if (w) {
      const sel = store.state.selectedWire === w.id;
      items.push({ label: sel ? '取消選取' : `選取 ${wireName(w)}`, action: () => store.update({ selectedWire: sel ? null : w.id }) });
      items.push({ label: '定位到另一端', action: () => { store.update({ selectedWire: w.id }); board.focusTerminal(w.b, 2.6); } });
      if (canWire()) items.push({ sep: true }, { label: `刪除 ${wireName(w)}`, hint: 'Delete', danger: true, action: () => { removeWire(w.id); toast(`已刪除 ${wireName(w)}`, 'ok'); } });
    }
  } else if (kind === 'device' && id) {
    const inst = q.devices.find(d => d.id === id);
    const name = inst?.label ?? id;
    items.push(pinItem(id), { label: '⚙ 設定…', hint: '雙擊', action: () => openSettings(id) });
    const sw = probeKindOf(id);
    if (sw) items.push({ label: `🔧 三用電表量 ${sw} 的端子（教學）`, action: () => openProbe(sw) });
    if (sim && (inst?.kind === 'THRY' || inst?.kind === 'THRY2')) { const tr = !!sim.state.get(id)?.tripped; items.push({ label: tr ? `${name} 復歸` : `${name} 跳脫（模擬過載）`, danger: !tr, action: () => act(s => s.trip(id, !tr)) }); }
    const ws = devWires(id);
    if (canWire() && ws.length) items.push({ sep: true }, { label: `刪除 ${name} 的所有導線`, hint: `${ws.length} 條`, danger: true, action: () => removeWiresWhere(w => devOf(w.a) === id || devOf(w.b) === id, name) });
  }

  if (pending) items.push({ sep: true }, { label: '取消拉線', hint: 'Esc', action: cancelPending });
  items.push({ sep: true },
    { label: '復原', hint: 'Ctrl+Z', disabled: !undoStack.length, action: undo },
    { sep: true },
    { label: '全景', hint: 'F / 0', action: showAll },
    { label: schem?.isOpen ? '收起單線圖' : kind === 'terminal' ? '在單線圖上看這個端子' : kind === 'device' ? '在單線圖上看這個器具' : '單線圖', hint: '中鍵 / D',
      action: () => summonSchem(kind === 'terminal' ? id : null, kind === 'device' ? id : null, mx, my) },
  );
  return items;
}

function undo(): void {
  if (store.demo) { toast(DEMO_MSG); return; }
  const prev = undoStack.pop();
  if (!prev) { toast('沒有可復原的步驟'); return; }
  store.setWires(prev);
  toast('已復原', 'ok');
}

/* ---------- 資訊卡 ---------- */
const card = new InfoCard(document.getElementById('info-card')!, q, {
  canWire,
  terminalClick: tid => onTerminal(tid),
  terminalHover: (tid, x, y) => onTerminalHover(tid, x, y),
  togglePin: () => { cardPinned = cardPinned ? null : card.current(); updateCard(); },
  openSettings: () => { const id = card.current(); if (id) openSettings(id); },
  openProbe: kind => openProbe(kind),
});
function cardState() { return { wires: store.state.wires, pending, targets: guideTargets(), sim }; }
function updateCard(): void {
  const dev = cardPinned;
  if (!cardPinned) pinArmed = false;
  const st = cardState();
  const inst = dev ? q.devices.find(d => d.id === dev) : undefined;
  const showable = inst && !inst.display && defOf(inst.kind).terminals.some(t => t.wireable !== false);
  board.setPinned(canWire() && showable ? cardPinned : null);
  board.setDeviceFocus(dev);
  card.setDevice(dev ?? card.current(), !!cardPinned);
  card.refresh(st);
  applyTerminalDetail();
}

/* ---------- 器具設定視窗 ---------- */
function openSettings(id: string): void {
  const inst = q.devices.find(d => d.id === id);
  if (!inst) return;
  openDeviceDialog(inst, {
    q, wires: store.state.wires, defaultTimer: store.state.timerSec,
    apply: (devId, patch) => {
      store.setOverride(devId, patch);
      board.redrawDevice(devId);
      render();
      if (sim) board.setSim(sim);
      toast(patch ? `已套用 ${inst.label ?? devId} 的設定` : `已回復 ${devId} 的預設`, 'ok');
    },
  });
}

/* ---------- 步驟引導 ---------- */
function guidePairs(stepIdx: number): [string, string][] {
  const st = q.teacherSteps[stepIdx];
  return st ? expandChainOf(q.devices, st.chain, st.n).map(w => [w.a, w.b] as [string, string]) : [];
}
function guideRemaining(stepIdx: number): [string, string][] {
  return guidePairs(stepIdx).filter(([a, b]) => !store.hasWire(a, b));
}
function guideAccepts(a: string, b: string): boolean {
  return guideRemaining(store.state.guideStep).some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}
function guideTargets(): Set<string> {
  if (store.state.mode !== 'guide') return new Set();
  const next = guideRemaining(store.state.guideStep)[0];
  if (!next) return new Set();
  if (pending && (next[0] === pending || next[1] === pending)) return new Set([next[0] === pending ? next[1] : next[0]]);
  return new Set(next);
}
function advanceGuide(): void {
  let i = store.state.guideStep;
  while (i < q.teacherSteps.length && guideRemaining(i).length === 0) i++;
  if (i !== store.state.guideStep) {
    store.update({ guideStep: i });
    sfx.step();
    if (i < q.teacherSteps.length) toast(`步驟 ${q.teacherSteps[i - 1]?.n ?? ''} 完成 → 步驟 ${q.teacherSteps[i].n}`, 'ok');
    else toast(`${q.teacherSteps.length} 步驟全部完成！切到通電測試看看`, 'ok');
  }
}
function guideJump(i: number): void { store.update({ guideStep: Math.max(0, Math.min(q.teacherSteps.length, i)) }); }

/* ---------- 版面：兩塊板子在同一張畫布，分頁 / 1 2 / Q E 是把鏡頭轉到那塊板子 ---------- */
function showPanel(p: PanelId): void { mobilePanel = p; store.update({ panel: p }); hud.setMobileState(p, mobileSide); board.fitBoard(p); }
function showAll(): void { hud.setMobileState('all', mobileSide); board.fit(); }
function showSide(tab: 'card' | 'drawer'): void { mobileSide = tab; applyMobileLayout(); }
function applyMobileLayout(): void {
  sideEl.dataset.tab = mobileSide;
  hud.setMobileState('all', mobileSide);
}

/* ---------- 模式 ---------- */
function setMode(m: Mode): void {
  pending = null;
  board.setPending(null); board.dimExcept(null);
  stopSim();
  store.setMode(m);   // 進出「看動作」會換盤面上的線，所以先換線再通電
  if (simulating()) { startSim(); render(); }
  if (m === 'guide') { advanceGuide(); hud.showTab('guide'); }
  if (simulating()) hud.showTab('sim');
  if (m === 'wire') hud.showTab('wires');
  if (isMobile()) showSide('drawer');
}
/** 通電測試中的使用者動作：先執行並重畫，再把這一波交給動作解說（有說明就暫停一步，讓「按下 FWD」先被看到） */
function act(fn: (s: Simulator) => void): void {
  if (!sim) return;
  fn(sim);
  render();
  board.setSim(sim);   // NFB 把手、TH-RY 跳脫旗、EMS 鎖定立刻反映（不等主迴圈，解說暫停時也一樣）
  scene.update(sim);
  schem?.setLive(simLive());
  hold(explain.ingest(sim.drainEvents()));
}
/** 解說開啟時，n 個階段依序演示完才繼續模擬 */
function hold(n: number): void { if (n && explain.enabled) holdUntil = performance.now() + n * explain.stepMs(); }
function startSim(): void {
  sim = new Simulator(q, store.state.wires, { timerSec: store.state.timerSec, trace: true });
  explain.begin(store.state.wires);
  scene.update(sim);
  schem?.setLive(simLive());
  holdUntil = 0; dipRestoreAt = null;
  if (simTimer) clearInterval(simTimer);
  let warned = false;
  simTimer = window.setInterval(() => {
    if (!sim) return;
    if (performance.now() < holdUntil) return;
    if (dipRestoreAt !== null && sim.elapsedMs >= dipRestoreAt) {
      dipRestoreAt = null;
      if (!sim.nfbOn) { act(s => s.nfb(true, '復電')); toast('復電', 'ok'); }
      return;
    }
    sim.tick();
    hold(explain.ingest(sim.drainEvents()));
    board.setSim(sim);
    scene.update(sim);
    schem?.setLive(simLive());
    sfx.buzzer(sim.energized.has('BZ.buzzer'));
    hud.render(sim);
    card.refresh(cardState());
    if (sim.shortCircuit && !warned) { warned = true; sfx.error(); toast('短路！D-F 燒斷，請檢查接線', 'bad'); }
  }, 50);
}
/** 單線圖用的通電現況（讀目前的模擬器） */
function simLive(): { phase(tid: string): string | null; state(a: string, b: string): { closed?: boolean; on?: boolean } | null } | null {
  const sm = sim;
  return sm ? { phase: tid => sm.terminalPhase(tid), state: (a, b) => sm.pairState(a, b) } : null;
}
function stopSim(): void {
  scene.update(null);
  schem?.setLive(null);
  if (simTimer) clearInterval(simTimer);
  simTimer = null; sim = null;
  dipRestoreAt = null;
  explain.end();
  sfx.buzzer(false);
  board.setSim(null);
}

/* ---------- 評審 ---------- */
function locate(terminals: string[]): void {
  const t = terminals[0];
  const { inst } = terminalInfo(t);
  if (!inst) return;
  cardPinned = inst.id; updateCard();
  setTimeout(() => { board.focusTerminal(t, 3.2); board.setHighlight([], terminals); }, 50);
}
function doGrade(): void {
  if (store.demo) { toast('「看動作」是參考接線；切到「自由配線」自己接完再評審'); return; }
  const r = grade(q, store.state.wires, store.state.timerSec);
  if (r.pass) sfx.step(); else sfx.error();
  showReport(r, locate);
}

/** 整批換線（一鍵接線、重來、匯入）是配線的動作：正在看動作就先回到自由配線 */
function leaveDemo(): void { if (store.demo) setMode('wire'); }

/* ---------- HUD ---------- */
const hud = new Hud(q, store, {
  setMode, grade: doGrade,
  autoWire: () => { leaveDemo(); undoStack.push([...store.state.wires]); store.setWires(teacherWiresOf(q).map(w => ({ ...w }))); store.update({ guideStep: q.teacherSteps.length }); toast('已載入參考接線', 'ok'); },
  showImage: which => { if (which === 'circuit' && schem) schem.toggle(); else showImage(q.images[which], which === 'circuit' ? '控制電路圖' : '器具位置圖'); },
  showLibrary,
  hoverWire: id => board.setHoverWire(id),
  removeWire,
  focusWire: id => {
    const w = store.state.wires.find(x => x.id === id); if (!w) return;
    store.update({ selectedWire: id });
    board.focusTerminal(w.a, 2.6);
  },
  resetAll: () => { if (confirm('清除所有導線與計時，重新開始？')) { leaveDemo(); undoStack.push([...store.state.wires]); store.resetAll(); toast('已重來'); } },
  exportJSON: () => {
    const blob = new Blob([store.exportJSON()], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${q.id}-wires.json`; a.click();
  },
  importJSON: () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json';
    inp.onchange = async () => { const f = inp.files?.[0]; if (!f) return; try { leaveDemo(); undoStack.push([...store.state.wires]); const ovr = store.importJSON(await f.text()); if (ovr) for (const d of q.devices) board.redrawDevice(d.id); toast('匯入完成', 'ok'); } catch (e) { toast(`匯入失敗：${(e as Error).message}`, 'bad'); } };
    inp.click();
  },
  toggleTimer: () => store.toggleTimer(),
  simNfb: (on, id) => act(s => s.nfb(on, undefined, id)),
  simTrip: (dev, on) => act(s => s.trip(dev, on)),
  // 模擬瞬時停電：NFB 切離 1 秒再投入
  powerDip: () => {
    if (!sim || !sim.nfbOn) { toast('先投入 NFB 再模擬停電'); return; }
    // 復電時刻用模擬時間排程：動作解說放慢時仍是「停電 1 秒」
    act(s => s.nfb(false, '停電')); toast('停電 1 秒…', 'bad');
    dipRestoreAt = sim.elapsedMs + 1000;
  },
  questions: QUESTIONS.map(x => ({ id: x.id, title: x.title })),
  switchQuestion: id => { if (id !== q.id) switchQuestion(id); },
  simTimer: sec => { store.update({ timerSec: sec }); if (sim) sim.timerMs = sec * 1000; },
  guideJump,
  toggleSound: () => { sfx.setEnabled(!sfx.isEnabled()); return sfx.isEnabled(); },
  mainDone: () => (store.hasMain ? store.state.mainDone : null),
  toggleMain: () => {
    const on = !store.state.mainDone;
    undoStack.length = 0;   // 切換前後的導線組成不同，不讓復原跨過去
    if (pending) cancelPending();
    store.setMainDone(on);
    toast(on ? '主線路已接好（鎖住）：只練控制電路' : '主線路已拆掉：自己接變壓器電源側與直流煞車', 'ok');
    return on;
  },
  wireLocked: id => store.isLocked(id),
  chainOn: () => chainOn,
  toggleChain: () => { chainOn = !chainOn; try { localStorage.setItem(CHAIN_KEY, chainOn ? '1' : '0'); } catch { /* ignore */ } return chainOn; },
  showPanel, showAll, showSide,
  undo,
  openDrill,
  openProbe: hasSwitch ? () => openProbe() : null,
});
/* ---------- 動作檢查清單、動作解說（通電分頁） ---------- */
hud.mount('sim', buildChecklist(q, {
  locate: dev => { board.panToDevice(dev); board.markDevices([dev], 'ex-on', 1400); },
  restart: () => { if (simulating()) { setMode(store.state.mode); toast('已回到初始狀態：先投入 NFB', 'ok'); } else toast('先切到「看動作」或「通電測試」'); },
}));
const explain = new Explainer(q, board, schem);
hud.mount('sim', explain.el);


/* ---------- 單線圖監看：按住 Tab 出現、放開消失（手機：畫布左下角的按住鈕） ---------- */
let peekT0 = 0;
let peekKey: string | null = null;   // 上次對焦時的拉線起點；變了才重新對焦
function startPeek(): void {
  if (!schem || schem.isPeeking) return;
  peekKey = null;
  updatePeek();
}
function endPeek(): void { schem?.endPeek(); peekKey = null; }
/**
 * 監看內容：拉線中 → 對焦到起點所在的節點，標出這個節點上哪些腳位已經接通（綠）、哪些還沒接（橘，下一個該接的點）；
 * 沒在拉線 → 對焦到游標下的端子／器具，沒有就整張。步驟引導沿用引導的紅色標示與說明。
 */
function updatePeek(): void {
  if (!schem) return;
  const area = document.querySelector<HTMLElement>('.panel-wrap')!.getBoundingClientRect();
  // 起點所在的節點：它本身是圖上的腳位、或已經和某個節點接通、或參考接線裡屬於某個節點
  const net = !pending || !prog ? undefined
    : prog.nets.find(n => n.terms.includes(toBody.get(pending!) ?? pending!))
      ?? prog.nets.find(n => n.terms.some(t => prog!.same(t, pending!)))
      ?? prog.nets.find(n => n.refTerms.some(t => refNets.root(t) === refNets.root(pending!)));
  const key = pending ?? '';
  if (!schem.isPeeking || key !== peekKey) {
    peekKey = key;
    const sd = schemDev(hoverDevId);
    schem.peek(area, pending ? { terms: [net ? net.refTerms[0] : toRef(pending)] } : hoverTid ? { terms: [toRef(hoverTid)] } : sd ? { devs: [sd] } : {});
  }
  if (!pending) { schem.setPeekMarks([], [], [], ''); return; }
  if (store.state.mode === 'guide') { schem.setPeekMarks(net ? [net.refTerms[0]] : [], [], [], ''); return; }
  if (!net) { schem.setPeekMarks([], [], [], `從 <b>${pending}</b> 拉線中：參考接線沒有用到這個端子`); return; }
  const isDone = net.terms.map(t => prog!.same(t, pending!));
  const done = net.refTerms.filter((_, i) => isDone[i]), todo = net.refTerms.filter((_, i) => !isDone[i]);
  const todoNames = net.terms.filter((_, i) => !isDone[i]);
  const cap = !todo.length ? `從 <b>${pending}</b> 拉線中：這個節點的 ${net.terms.length} 個點都接通了`
    : `從 <b>${pending}</b> 拉線中：這個節點共 ${net.terms.length} 點，已接通 ${done.length}；還沒接：${todoNames.map(tn).join('、')}`;
  schem.setPeekMarks([net.refTerms[0]], done, todo, cap);
}
// 手機／觸控：畫布左下角的按住鈕
if (schem) {
  const pb = document.createElement('button');
  pb.className = 'peek-btn'; pb.textContent = '圖'; pb.title = '按住看單線圖（桌機按住 Tab）';
  pb.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); startPeek(); try { pb.setPointerCapture(e.pointerId); } catch { /* 指標已不在：放開事件仍會收到 */ } });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) pb.addEventListener(t, () => endPeek());
  pb.addEventListener('contextmenu', e => e.preventDefault());
  document.querySelector('.panel-wrap')!.appendChild(pb);
}
window.addEventListener('blur', endPeek);
document.addEventListener('visibilitychange', () => { if (document.hidden) endPeek(); });

/* ---------- render ---------- */
/* ---------- 場景動畫（通電分頁最上面；⧉ 可浮到畫布上） ---------- */
const scene = q.scene?.kind === 'pump'
  ? new PumpScene(q, {
    level: v => { if (!sim) { toast('先切到通電測試'); return; } act(s => s.setLevel(v)); },
    hydro: on => { if (sim) sim.hydro = on; },
    toggle: dev => { if (!sim) { toast('先切到通電測試'); return; } act(s => s.press(dev, true)); sfx.click(); },
  })
  : q.scene?.kind === 'sump'
  ? new SumpScene(q, {
    level: v => { if (!sim) { toast('先切到通電測試'); return; } act(s => s.setLevel(v)); },
    toggle: dev => { if (!sim) { toast('先切到通電測試'); return; } act(s => s.press(dev, true)); sfx.click(); },
  })
  : q.scene?.kind === 'press'
  ? new PressScene(q, {
    press: (dev, down) => { if (!sim) { if (down) toast('先切到通電測試'); return; } act(s => s.press(dev, down)); if (down) sfx.click(); },
  })
  : q.scene?.kind === 'door'
  ? new DoorScene(q, {
    toggle: dev => { if (!sim) { toast('先切到通電測試'); return; } act(s => s.press(dev, true)); sfx.click(); },
    set: (dev, on) => { if (sim) act(s => s.setSwitch(dev, on)); },
  })
  : q.scene?.kind === 'meter'
  ? new MeterScene(q, { nfb: () => { if (sim) { act(s => s.nfb(!s.nfbOn)); sfx.click(); } else toast('先切到「看動作」或「通電測試」'); } })
  : q.scene?.kind === 'ats'
  ? new AtsScene(q, { nfb: id => { if (sim) { act(s => s.nfb(!s.nfbIs(id), undefined, id)); sfx.click(); } else toast('先切到「看動作」或「通電測試」'); } })
  : new Scene(q);
const sceneWin = new FloatWin(q.scene?.kind === 'meter' ? '場景：負載與各電表讀值' : q.scene?.kind === 'ats' ? '場景：常用／備用電源自動切換' : q.scene?.kind === 'pump' ? '場景：抽水泵與水塔' : q.scene?.kind === 'sump' ? '場景：污排水泵與污水池' : q.scene?.kind === 'press' ? '場景：沖床機與直流煞車' : q.scene?.kind === 'door' ? '場景：自動門' : '場景：電動機');
scene.onFloat = () => sceneWin.toggle(scene.root);
hud.mountTop('sim', scene.root);

function render(): void {
  const s = store.state;
  prog = q.schematic ? computeProgress(q, q.schematic, s.wires) : null;
  schem?.setProgress(prog);
  const targets = guideTargets();
  board.setWires(s.wires, s.selectedWire);
  board.setTargets(targets);
  board.setHighlight([], []);
  hud.render(sim);
  if (s.mode !== 'guide') schem?.setGuide([], '');
  if (s.mode === 'guide') {
    const rem = guideRemaining(s.guideStep);
    const all = guidePairs(s.guideStep).flat();
    const next = rem[0] ?? [];
    board.setHighlight(all, next);
    if (next.length) {
      const { inst } = terminalInfo(next[0]);
      if (inst && inst.panel !== mobilePanel && !pending) setTimeout(() => { if (store.state.mode === 'guide') showPanel(inst.panel); }, 500);
      hud.setGuideNext(`下一條：<b>${next[0]}</b> ↔ <b>${next[1]}</b>${inst ? `　（${q.panels[inst.panel].name}）` : ''}`, `${next[0]} ↔ ${next[1]}`);
      const step = q.teacherSteps[s.guideStep];
      schem?.setGuide(next, step ? `<b>步驟 ${step.n}</b>　${step.text}<br>下一條：<b>${next[0]}</b> ↔ <b>${next[1]}</b>（圖上紅色那一段）` : '');
    } else { hud.setGuideNext(''); schem?.setGuide([], ''); }
  }
  if (selNet) applyNetSel();
  updateCard();
  if (schem?.isPeeking) updatePeek();
}
store.on(render);

/* ---------- 練習模式（全螢幕，不動接線狀態） ---------- */
let drill: DrillView | null = null;
function openDrill(): void {
  // 通電中先停掉模擬（蜂鳴器、解說）；看動作只是暫停，關掉練習再接著通電
  if (store.state.mode === 'sim') setMode('wire'); else if (store.demo) stopSim();
  if (pending) cancelPending();
  hideTooltip();
  drill ??= new DrillView({ q, onClose: () => { if (store.demo && !sim) startSim(); render(); } });
  drill.open();
}

/* ---------- 鍵盤 ---------- */
window.addEventListener('keydown', ev => {
  if (drill?.isOpen) return;
  const tag = (ev.target as HTMLElement).tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); undo(); return; }
  // Tab：按住監看單線圖、放開消失；短按＝開／關固定視窗。跳出視窗（設定、評審）開著時不攔，讓 Tab 照常切換欄位
  if (ev.key === 'Tab' && schem && !ev.altKey && !ev.ctrlKey && !ev.metaKey && document.getElementById('modal')!.hidden) {
    ev.preventDefault();
    if (!ev.repeat) { peekT0 = performance.now(); startPeek(); }
    return;
  }
  switch (ev.key) {
    case 'f': case 'F': case '0': showAll(); break;
    case 'Escape': if (pending) cancelPending(); else if (schem?.isOpen) schem.close(); else if (cardPinned) { cardPinned = null; updateCard(); } document.getElementById('modal')!.hidden = true; break;
    case 'Delete': case 'Backspace': if (store.state.selectedWire) removeWire(store.state.selectedWire); break;
    case 'd': case 'D': {
      const t = document.elementFromPoint(mouseAt.x, mouseAt.y);
      summonSchem(t?.closest('.panel-wrap .term')?.getAttribute('data-tid') ?? null, t?.closest('.panel-wrap .device')?.getAttribute('data-dev') ?? null, mouseAt.x, mouseAt.y);
      break;
    }
    case '1': case 'q': case 'Q': showPanel('device'); break;
    case '2': case 'e': case 'E': showPanel('operator'); break;
  }
});
window.addEventListener('keyup', ev => {
  if (ev.key !== 'Tab' || !schem?.isPeeking) return;
  const tap = performance.now() - peekT0 < 220, wasOpen = schem.peekWasOpen;
  endPeek();
  if (tap) { if (wasOpen) schem.close(); else schem.open(); }
});
window.addEventListener('resize', applyMobileLayout);

/* ---------- 啟動 ---------- */
if (store.state.mode === 'sim') store.state.mode = 'wire';
// 還沒接過線的題目從「看動作」開始：線已接好，直接通電讓人操作
if (store.demo) { startSim(); hud.showTab('sim'); if (isMobile()) mobileSide = 'drawer'; }
applyMobileLayout();
render();
if (store.demo) toast(q.scene?.kind === 'meter' ? '線已經接好：先點 NFB 把手送電，再點 VS、AS 的旋鈕換檔看電表' : q.scene?.kind === 'ats' ? '線已經接好：點 ATS 盤上的 NFB1（市電）、NFB2（發電機）把手，看它怎麼自動切換' : '線已經接好：先點 NFB 把手送電，再按按鈕看動作', 'ok');
try { if (new URLSearchParams(location.search).has('drill')) openDrill(); } catch { /* ignore */ }
setInterval(() => { if (store.timerRunning()) hud.render(sim); }, 1000);
