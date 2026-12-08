import type { PanelId, QuestionDef } from '../model/types';
import type { Store, Mode } from '../store';
import type { Simulator } from '../engine/simulator';
import { meterText } from '../engine/grader';
import { SEL_POS } from '../library/meters';

export interface HudCallbacks {
  setMode(m: Mode): void;
  grade(): void;
  autoWire(): void;
  showImage(which: 'circuit' | 'layout'): void;
  showLibrary(): void;
  hoverWire(id: string | null): void;
  removeWire(id: string): void;
  focusWire(id: string): void;
  resetAll(): void;
  exportJSON(): void;
  importJSON(): void;
  toggleTimer(): void;
  simNfb(on: boolean, id?: string): void;
  simTrip(devId: string, on: boolean): void;
  simTimer(sec: number): void;
  powerDip(): void;
  questions: { id: string; title: string }[];
  switchQuestion(id: string): void;
  guideJump(step: number): void;
  toggleSound(): boolean;
  /** 主線路已接好？（題目沒有可切換的主線路就回 null） */
  mainDone(): boolean | null;
  toggleMain(): boolean;
  wireLocked(id: string): boolean;
  chainOn(): boolean;
  toggleChain(): boolean;
  showPanel(p: PanelId): void;
  showAll(): void;
  showSide(tab: 'card' | 'drawer'): void;
  undo(): void;
  openDrill(): void;
  /** 三用電表量切換開關（VS／AS）端子的教學；題目沒有切換開關就是 null */
  openProbe: (() => void) | null;
}

const h = (tag: string, cls = '', html = ''): HTMLElement => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const btn = (label: string, cls = '', on?: () => void): HTMLButtonElement => { const b = document.createElement('button'); b.className = 'btn ' + cls; b.innerHTML = label; if (on) b.onclick = on; return b; };

export class Hud {
  private timerEl!: HTMLElement;
  private timerBtn!: HTMLButtonElement;
  private modeBtns = new Map<Mode, HTMLButtonElement>();
  private wireList!: HTMLElement;
  private wireTab!: HTMLButtonElement;
  private guideMsg!: HTMLElement;
  private statusGrid!: HTMLElement;
  /** NFB 按鈕：一般題目一顆（id 為空）；第七題兩路電源各一顆 */
  private nfbBtns: [string | undefined, HTMLButtonElement][] = [];
  private tripBtns: [string, HTMLButtonElement][] = [];
  private timerLabel!: HTMLElement;
  /** 「主線路已接好」的切換鈕（選單一顆、導線分頁一顆），切換後一起更新文字 */
  private mainBtns: [HTMLElement, () => string][] = [];
  private toggleMain(): void { this.cb.toggleMain(); for (const [b, label] of this.mainBtns) { b.textContent = label(); b.classList.toggle('on', !!this.cb.mainDone()); } }
  private panes = new Map<string, HTMLElement>();
  private tabs = new Map<string, HTMLButtonElement>();
  private panelTabBtns: [string, HTMLButtonElement][] = [];   // 同一個 key 會有兩顆（工具列、手機版分頁列）
  private miniWires!: HTMLElement;
  private miniTimer!: HTMLElement;
  private miniMode!: HTMLElement;
  private miniNext!: HTMLElement;
  private soundBtn!: HTMLButtonElement;
  private demoBar!: HTMLElement;
  private demoOwn!: HTMLElement;
  private simHint!: HTMLElement;

  constructor(private q: QuestionDef, private store: Store, private cb: HudCallbacks) {
    this.buildToolbar(document.getElementById('toolbar')!);
    this.buildPanelTabs(document.getElementById('panel-tabs')!);
    this.buildDrawer(document.getElementById('drawer')!);
    this.buildSideMini(document.getElementById('side')!);
  }

  /** 右側面板縮合：只留一條窄帶顯示模式、導線數、計時、下一條線 */
  private buildSideMini(side: HTMLElement): void {
    const app = document.getElementById('app')!;
    const toggle = btn('⟩', 'side-toggle', () => setCollapsed(!app.classList.contains('side-collapsed')));
    toggle.title = '縮合／展開右側面板';
    const mini = h('div', 'side-mini');
    this.miniMode = h('div', 'mini-mode');
    this.miniWires = h('div', 'mini-wires');
    this.miniTimer = h('div', 'mini-timer');
    this.miniNext = h('div', 'mini-next');
    mini.append(this.miniMode, this.miniWires, this.miniTimer, this.miniNext);
    side.prepend(toggle, mini);
    const setCollapsed = (on: boolean) => {
      app.classList.toggle('side-collapsed', on);
      toggle.textContent = on ? '⟨' : '⟩';
      try { localStorage.setItem('yishipei:ui', JSON.stringify({ sideCollapsed: on })); } catch { /* ignore */ }
    };
    try { setCollapsed(!!JSON.parse(localStorage.getItem('yishipei:ui') ?? '{}').sideCollapsed); } catch { /* ignore */ }
  }

  private buildToolbar(root: HTMLElement): void {
    root.appendChild(h('span', 'title', this.q.title));
    const seg = h('div', 'seg');
    const tips: Record<Mode, string> = {
      demo: '線已經接好的示範：直接送電、操作器具，先弄懂這題怎麼動作',
      wire: '自己拉線', guide: '照參考接線一步一步接', sim: '用你自己接的線通電測試',
    };
    for (const [m, label] of [['demo', '看動作'], ['wire', '自由配線'], ['guide', '步驟引導'], ['sim', '通電測試']] as [Mode, string][]) {
      const b = document.createElement('button'); b.textContent = label; b.title = tips[m]; b.onclick = () => this.cb.setMode(m);
      this.modeBtns.set(m, b); seg.appendChild(b);
    }
    root.appendChild(seg);
    // 全景／器具板／操作面板：桌機放在工具列（省一列高度給畫布），手機版另有分頁列
    const view = h('div', 'seg view-seg');
    for (const [key, label, on] of [['all', '全景', () => this.cb.showAll()], ['device', '器具板', () => this.cb.showPanel('device')], ['operator', '操作面板', () => this.cb.showPanel('operator')]] as [string, string, () => void][]) {
      const b = document.createElement('button'); b.textContent = label; b.onclick = on; b.dataset.tab = key;
      this.panelTabBtns.push([key, b]); view.appendChild(b);
    }
    root.appendChild(view);
    const sb = btn('單線圖', 'small', () => this.cb.showImage('circuit')); sb.title = '叫出／收起單線圖（D）';
    root.appendChild(sb);
    const db = btn('練習', 'small drill-btn', () => this.cb.openDrill()); db.title = '手機練習：腳位 c／a／b、端子號（計時＋連勝）';
    root.appendChild(db);
    root.appendChild(h('span', 'spacer'));
    this.timerEl = h('span', 'timer', '90:00');
    this.timerBtn = btn('開始', 'small', () => this.cb.toggleTimer());
    root.append(this.timerEl, this.timerBtn);
    root.appendChild(btn('評審', 'primary', () => this.cb.grade()));
    // 選單
    const menu = h('div', 'menu');
    const mb = btn('☰', 'icon', () => menu.classList.toggle('open'));
    const dd = h('div', 'dropdown');
    const item = (label: string, on: () => void) => { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { menu.classList.remove('open'); on(); }; dd.appendChild(b); return b; };
    for (const qq of this.cb.questions) {
      const short = qq.title.split('：')[0];
      item(`${qq.id === this.q.id ? '● ' : '　'}${short}`, () => this.cb.switchQuestion(qq.id)).title = qq.title;
    }
    dd.appendChild(document.createElement('hr'));
    item('單線圖（控制電路圖）(D)', () => this.cb.showImage('circuit'));
    item('器具位置圖', () => this.cb.showImage('layout'));
    item('器具庫（所有器具腳位）', () => this.cb.showLibrary());
    item('練習模式（腳位 c／a／b、計時連勝）', () => this.cb.openDrill());
    if (this.cb.openProbe) item('三用電表量 VS／AS 的端子（教學）', () => this.cb.openProbe!());
    dd.appendChild(document.createElement('hr'));
    item('復原上一步 (Ctrl+Z)', () => this.cb.undo());
    item('匯出接線 JSON', () => this.cb.exportJSON());
    item('匯入接線 JSON', () => this.cb.importJSON());
    this.soundBtn = item('音效：開', () => { const on = this.cb.toggleSound(); this.soundBtn.textContent = `音效：${on ? '開' : '關'}`; });
    const chainBtn = item(`連續拉線：${this.cb.chainOn() ? '開' : '關'}`, () => { chainBtn.textContent = `連續拉線：${this.cb.toggleChain() ? '開' : '關'}`; });
    if (this.cb.mainDone() !== null) {
      const mainLabel = () => `主線路：${this.cb.mainDone() ? '已接好（只練控制）' : '自己接'}`;
      this.mainBtns.push([item(mainLabel(), () => this.toggleMain()), mainLabel]);
    }
    dd.appendChild(document.createElement('hr'));
    item('（開發）一鍵標準接線', () => this.cb.autoWire());
    const reset = item('全部重來', () => this.cb.resetAll()); reset.style.color = '#ff8080';
    menu.append(mb, dd);
    root.appendChild(menu);
    document.addEventListener('pointerdown', ev => { if (!menu.contains(ev.target as Node)) menu.classList.remove('open'); });
  }

  private buildPanelTabs(root: HTMLElement): void {
    // 器具板／操作面板分頁永遠顯示；資訊卡／清單只在手機版（側欄收進下方）才需要
    const mk = (key: string, label: string, on: () => void) => { const b = btn(label, 'small', on); b.dataset.tab = key; this.panelTabBtns.push([key, b]); root.appendChild(b); };
    mk('all', '全景', () => this.cb.showAll());
    mk('device', '器具板', () => this.cb.showPanel('device'));
    mk('operator', '操作面板', () => this.cb.showPanel('operator'));
    mk('card', '資訊卡', () => this.cb.showSide('card'));
    mk('drawer', '清單', () => this.cb.showSide('drawer'));
  }

  setMobileState(panel: PanelId | 'all', side: 'card' | 'drawer'): void {
    for (const [k, b] of this.panelTabBtns) b.classList.toggle('active', k === panel || k === side);
  }

  private buildDrawer(root: HTMLElement): void {
    const tabs = h('div', 'drawer-tabs');
    const body = h('div', 'drawer-body');
    const mk = (key: string, label: string) => {
      const b = document.createElement('button'); b.textContent = label; b.onclick = () => this.showTab(key);
      tabs.appendChild(b); this.tabs.set(key, b);
      const pane = h('div', 'pane'); body.appendChild(pane); this.panes.set(key, pane);
      return { b, pane };
    };
    // 導線
    const w = mk('wires', '導線');
    this.wireTab = w.b;
    this.wireList = h('ul', 'wire-list');
    w.pane.append(h('div', 'hint', '滑到清單項目會在面板上高亮該導線；點擊定位；✕ 刪除。面板上點導線選取後按 Delete 也可刪除。'));
    if (this.cb.mainDone() !== null) {
      // 主線路（變壓器電源側＋直流煞車）可切換成已接好，方便只測控制電路
      const row = h('div', 'row main-toggle');
      const label = () => (this.cb.mainDone() ? '主線路：已接好 🔒　→ 改成自己接' : '主線路：自己接　→ 改成已接好');
      const b = btn(label(), 'small', () => this.toggleMain());
      b.title = '已接好：變壓器電源側（黑）與直流煞車（藍）先幫你接上並鎖住，只練控制電路';
      this.mainBtns.push([b, label]);
      row.appendChild(b);
      w.pane.appendChild(row);
    }
    if (this.cb.openProbe) {
      // 第八題：考場的 VS／AS 端子沒有標示，接線前要先量
      const row = h('div', 'probe-entry');
      const b = btn('🔧 三用電表量 VS／AS 的端子', 'small', () => this.cb.openProbe!());
      b.title = '考場的切換開關引接到端子台，每一格是哪個端子沒有標示，接線前要自己用三用電表量';
      row.append(b, h('span', '', '考場沒有標示，接線前要自己量'));
      w.pane.appendChild(row);
    }
    w.pane.appendChild(this.wireList);
    // 通電
    const s = mk('sim', '通電');
    const sRow = h('div', 'row');
    const srcNfb = [...new Set((this.q.sources ?? []).flatMap(x => (x.nfb ? [x.nfb] : [])))];
    const split = srcNfb.length > 1;   // 第七題：NFB1（常用）、NFB2（備用）分開操作
    const meter = this.q.scene?.kind === 'meter';   // 第八題：儀表盤，沒有按鈕，操作的是 VS／AS 旋鈕
    const nfbIds: (string | undefined)[] = split ? srcNfb : [undefined];
    for (const id of nfbIds) {
      const b = btn(`投入 ${id ?? 'NFB'}`, '', () => this.cb.simNfb(b.dataset.on !== '1', id));
      this.nfbBtns.push([id, b]); sRow.appendChild(b);
    }
    for (const d of this.q.devices.filter(x => x.kind === 'THRY' || x.kind === 'THRY2')) {
      const b = btn(`${d.label ?? d.id} 跳脫`, '', () => this.cb.simTrip(d.id, b.dataset.on !== '1'));
      this.tripBtns.push([d.id, b]); sRow.appendChild(b);
    }
    if (!split) sRow.appendChild(btn('模擬瞬停 1 秒', '', () => this.cb.powerDip()));
    // 滑桿只調 Y-Δ 計時器；其他計時器（斷電延遲）用題目指定的秒數
    const yd = this.q.devices.find(d => d.kind === 'TR' || d.kind === 'TRI' || d.kind === 'TRN')?.id ?? 'TR';
    const fixed = this.q.devices.filter(d => d.timerSec !== undefined).map(d => `${d.id} ${d.timerSec} 秒`).join('、');
    this.timerLabel = h('label', 'inline', `${yd} 設定 ${this.store.state.timerSec} 秒`);
    const range = document.createElement('input');
    range.type = 'range'; range.min = '1'; range.max = '30'; range.value = String(this.store.state.timerSec);
    range.oninput = () => { this.cb.simTimer(Number(range.value)); this.timerLabel.textContent = `${yd} 設定 ${range.value} 秒`; };
    // 沒有計時器，或每一顆的秒數都由題目指定（滑桿調不到任何一顆）→ 不顯示滑桿
    if (!this.q.devices.some(d => (d.kind === 'TR' || d.kind === 'TRI' || d.kind === 'TRN') && d.timerSec === undefined)) { this.timerLabel.style.display = 'none'; range.style.display = 'none'; }
    this.statusGrid = h('div', 'status-grid');
    const pbs = this.q.devices.filter(d => d.kind === 'PB').map(d => d.id + (d.latch ? '（按一下自鎖）' : '')).join(' / ') + (this.q.devices.some(d => d.kind === 'COS') ? '；點 COS 旋鈕切換手動／自動' : '') + (this.q.devices.some(d => d.kind === 'BS') ? '；點浮球可用手抬起／放下' : '') + (this.q.scene?.kind === 'door' ? '；點箱外的光電開關切換有人／沒人；LS 由門自動帶動（可在場景關掉改成自己點）' : this.q.devices.some(d => d.kind === 'LS') ? '；按住 LS＝壓下柱塞（計數一次）' : '');
    // 看動作：這題的線已接好，說明怎麼操作、看懂之後從哪裡開始接
    this.demoBar = h('div', 'guide-step demo-bar', `<span class="n">看動作</span>　這題的線已經照參考接線<b>接好了</b>（鎖住不能改），先弄懂它怎麼動作再接線。
      <ol><li>${split ? '點 ATS 盤上的 <b>NFB1</b>（常用電源）、<b>NFB2</b>（備用電源）把手送電或停電' : '點器具板上的 <b>NFB 把手</b>送電'}</li><li>${split ? '看限時電驛、輔助電驛、ATS 和指示燈怎麼跟著動，下面的場景會畫出負載由哪一路供電' : meter ? '點操作面板上 <b>VS</b>、<b>AS</b> 的旋鈕換檔，看伏特計、安培計的指針；瓦時計、乏時計在器具板上方。下面的場景可以改負載的容量與功因' : '在操作面板按按鈕、切開關，看電驛、指示燈和下面的場景怎麼動'}</li><li>照下面的<b>動作檢查</b>一項一項做；勾「動作解說」會放慢並說明每一步的因果</li></ol>`);
    this.demoOwn = h('div', 'hint');
    const dRow = h('div', 'row');
    dRow.append(btn('看懂了，自己接線 ▶', 'small primary', () => this.cb.setMode('wire')), btn('照步驟引導接', 'small', () => this.cb.setMode('guide')));
    if (this.cb.openProbe) dRow.append(btn('🔧 學量 VS／AS 的端子', 'small', () => this.cb.openProbe!()));
    this.demoBar.append(this.demoOwn, dRow);
    this.simHint = h('div', 'hint', split
      ? `「看動作」或「通電測試」中，用 ATS 盤上的 NFB1（常用電源）、NFB2（備用電源）把手模擬停電、復電。${fixed ? `<br>${fixed}（為了好練習設得比考場短）。` : ''}`
      : meter ? '「看動作」或「通電測試」中，點操作面板上 VS、AS 的旋鈕換檔（OFF → 第一檔 → …）；NFB 可點器具板上的把手。電表讀值是依你的接線算出來的：極性或相序接錯，讀值就真的會錯。'
      : `「看動作」或「通電測試」中，在操作面板按 ${pbs}；NFB 可點器具板上的把手。${fixed ? `<br>${fixed}（依電路圖設定）。` : ''}`);
    s.pane.append(this.demoBar, this.simHint, sRow, this.timerLabel, range, this.statusGrid);
    // 引導
    const g = mk('guide', '引導');
    this.guideMsg = h('div', 'guide-step');
    const gRow = h('div', 'row');
    gRow.append(btn('◀ 上一步', 'small', () => this.cb.guideJump(this.store.state.guideStep - 1)), btn('下一步 ▶', 'small', () => this.cb.guideJump(this.store.state.guideStep + 1)));
    g.pane.append(this.guideMsg, gRow, h('div', 'hint', `依參考接線 ${this.q.teacherSteps.length} 步驗證接線；面板上紅色脈動圈是下一條線的兩端，資訊卡的端子也會標示「◀ 下一步」。接錯會拒絕並提示。`));
    // 說明
    const help = mk('help', '說明');
    help.pane.append(h('div', 'hint', `
      <b>看動作</b>：還沒接過線的題目會先進「看動作」——線已照參考接線接好並鎖住，直接送電、按按鈕，照通電分頁的「動作檢查」做一遍，弄懂動作再切到自由配線；你自己接的線不受影響。<br>
      <b>拉線</b>：點一個端子 → 再點另一端子（同一面板內）。器具板與操作面板之間必經 TB3 ↔ TB4 過門線（已配妥）。<br>
      <b>連續拉線</b>：接完一條，終點自動當下一條的起點，一路跳接下去；右鍵、Esc 或點空白處結束（☰ 選單可關）。<br>
      <b>磁吸</b>：拉線中游標靠近端子就會吸過去（綠圈＋提示框顯示是哪個端子），不必點中螺絲，全景下也能接。<br>
      <b>邊緣平移</b>：拉線中把滑鼠移到畫布邊緣，畫面會自動往那邊移動。<br>
      <b>單線圖進度</b>：圖上每段線跟著接線變色——灰色虛線未接、橘色接了一部分（旁邊標 2/4）、綠色全部接通、紅色接錯；點線段，盤面上亮出這個節點還沒接的端子。用同一器具的另一組等效接點也算對，符號旁會標「實接 a右」。通電測試時改顯示帶電與接點狀態。<br>
      <b>監看單線圖</b>：按住 Tab 單線圖半透明蓋在畫布上、放開消失；拉線中會對焦到這條線所在的節點，綠點是已接通、橘點是還沒接的。短按 Tab 開／關固定視窗。手機按住畫布左下角的「圖」。<br>
      <b>滑出接點</b>：滑鼠停在器具上，旁邊會滑出它可接的端子；點一個端子開始拉線，移開就收起；再滑到另一器具、點目標端子完成，面板自動收起。點器具本體可釘住不收。<br>
      <b>資訊卡</b>：側欄同步顯示該器具每個端子的去向，端子同樣可點。<br>
      <b>導覽</b>：滾輪／雙指縮放、拖曳平移、F 置中；Esc 取消拉線；Delete 刪除選取導線；Ctrl+Z 復原。<br>
      <b>端子容量</b>：每端子最多 2 條線。操作面板為開門後的背面（左右鏡射），燈／按鈕已引接到無編號小 TB。<br>
      <b>腳位</b>：以 OMRON 實物為基礎（MC J7KN＋側掛 1a1b 接點塊、TR H3CR-G8L 於 P2CF-08 底座、TH-RY 1c）。考場以現場標示為準，可在 devices.ts 調整。`));
    root.append(tabs, body);
    this.showTab('wires');
  }

  /** 在某個分頁掛上獨立的區塊（不會被 render() 重建，例：動作解說時間軸） */
  mount(paneKey: string, el: HTMLElement): void { this.panes.get(paneKey)?.appendChild(el); }
  /** 放在分頁最上面（場景放在通電分頁的控制列之前；通電分頁最上面固定是「看動作」的說明） */
  mountTop(paneKey: string, el: HTMLElement): void { if (paneKey === 'sim') this.demoBar.after(el); else this.panes.get(paneKey)?.prepend(el); }

  showTab(key: string): void {
    for (const [k, b] of this.tabs) b.classList.toggle('active', k === key);
    for (const [k, p] of this.panes) p.classList.toggle('active', k === key);
  }

  render(sim: Simulator | null): void {
    const s = this.store.state;
    for (const [m, b] of this.modeBtns) b.classList.toggle('active', s.mode === m);
    const remain = Math.max(0, this.q.minutes * 60000 - this.store.elapsedMs());
    const mm = Math.floor(remain / 60000), ss = Math.floor((remain % 60000) / 1000);
    this.timerEl.textContent = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
    this.timerEl.classList.toggle('low', remain < 10 * 60000);
    this.timerBtn.textContent = this.store.timerRunning() ? '暫停' : (this.store.elapsedMs() ? '繼續' : '開始');

    this.wireTab.textContent = `導線 ${s.wires.length}`;
    this.miniWires.innerHTML = `<b>${s.wires.length}</b><small>線</small>`;
    this.miniTimer.textContent = this.timerEl.textContent;
    this.miniTimer.classList.toggle('low', remain < 10 * 60000);
    this.miniMode.textContent = { demo: '示範', wire: '配線', guide: '引導', sim: '通電' }[s.mode];
    const demo = s.mode === 'demo';
    this.demoBar.hidden = !demo;
    if (demo) { const n = this.store.ownCount; this.demoOwn.textContent = n ? `你自己接的 ${n} 條線還在，切回「自由配線」就會回來。` : ''; }
    if (s.mode !== 'guide') this.miniNext.textContent = '';
    this.wireList.replaceChildren();
    if (!s.wires.length) this.wireList.appendChild(h('li', '', '<span class="tag">尚無導線</span>'));
    for (const w of s.wires) {
      const li = document.createElement('li');
      li.className = w.id === s.selectedWire ? 'sel' : '';
      li.innerHTML = `<span><span class="tag">${w.panel === 'device' ? '器' : '操'}</span><b>${w.a}</b> ↔ <b>${w.b}</b></span>`;
      if (this.cb.wireLocked(w.id)) {
        const lock = h('span', 'lock', '🔒'); lock.title = s.mode === 'demo' ? '看動作：參考接線（鎖住）' : '預先接好的主線路（鎖住）';
        li.appendChild(lock);
      } else {
        const del = h('span', 'del', '✕'); del.title = '刪除';
        del.onclick = ev => { ev.stopPropagation(); this.cb.removeWire(w.id); };
        li.appendChild(del);
      }
      li.onclick = () => this.cb.focusWire(w.id);
      li.onpointerenter = () => this.cb.hoverWire(w.id);
      li.onpointerleave = () => this.cb.hoverWire(null);
      this.wireList.appendChild(li);
    }

    const step = this.q.teacherSteps[s.guideStep];
    if (!step) this.guideMsg.innerHTML = `<span class="n">完成！</span> ${this.q.teacherSteps.length} 步驟全部接完，切到「通電測試」試功能，或按「評審」。`;
    else this.guideMsg.innerHTML = `<span class="n">步驟 ${step.n} / ${this.q.teacherSteps.length}</span>　${step.text}<div class="next" data-next></div>`;

    if (sim) {
      for (const [id, b] of this.nfbBtns) {
        const on = id ? sim.nfbIs(id) : sim.nfbOn;
        b.dataset.on = on ? '1' : '0';
        b.textContent = `${on ? '切離' : '投入'} ${id ?? 'NFB'}`;
        b.classList.toggle('active', on);
      }
      for (const [id, b] of this.tripBtns) {
        const tripped = !!sim.state.get(id)?.tripped;
        const name = this.q.devices.find(d => d.id === id)?.label ?? id;
        b.dataset.on = tripped ? '1' : '0';
        b.textContent = tripped ? `${name} 復歸` : `${name} 跳脫`;
        b.classList.toggle('danger', tripped);
      }
      const snap = sim.snapshot();
      this.statusGrid.replaceChildren();
      for (const d of this.q.devices) {
        if (!['MC', 'TR', 'TRF', 'KR', 'BZ', 'PL', 'RY', 'MR', 'LC', 'COS', 'FS', 'LC2', 'BS', 'MCP', 'CNT', 'TB4W', 'TRI', 'TRN', 'RY3', 'PH', 'ATS', 'PT', 'VM', 'AM', 'WH', 'VARH', 'PFM', 'VS', 'AS'].includes(d.kind)) continue;
        if (d.kind === 'VM' || d.kind === 'AM' || d.kind === 'WH' || d.kind === 'VARH' || d.kind === 'PFM') {
          const v = sim.meters().values[d.id] ?? 0;
          this.statusGrid.appendChild(h('div', `cell ${Math.abs(v) > .05 ? 'on' : ''}`, `${d.label ?? d.id} ${meterText(this.q, d.id, v)}`));
          continue;
        }
        if (d.kind === 'VS' || d.kind === 'AS') {
          const pos = sim.state.get(d.id)?.pos ?? 0;
          this.statusGrid.appendChild(h('div', `cell ${pos ? 'on' : ''}`, `${d.label ?? d.id} ${SEL_POS[d.kind][pos]}`));
          continue;
        }
        const cls = d.kind === 'PL' ? `lamp${d.color === '#2ecc71' ? 'G' : d.color === '#f1c40f' ? 'Y' : d.color === '#f4f4f2' ? 'W' : 'R'}` : d.kind === 'BZ' ? 'bz' : '';
        const name = d.label ?? d.id;
        const label = d.kind === 'KR' ? `KR ${snap[d.id] ? '正' : '反'}`
          : d.kind === 'MR' ? `${name} → ${snap[d.id] ? '2' : '1'}`
          : d.kind === 'LC' ? `${name} ${snap[d.id] ? '滿水' : ''}`
          : d.kind === 'COS' ? `${name} ${snap[d.id] ? '自動' : '手動'}`
          : d.kind === 'LC2' ? `${name} ${snap[`${d.id}.U2`] ? '異常水位' : snap[d.id] ? '高水位' : ''}`
          : d.kind === 'BS' ? `${name} ${snap[d.id] ? '浮起' : '落下'}`
          : d.kind === 'CNT' ? `${name} ${sim.state.get(d.id)?.count ?? 0}/${sim.presetOf(d)}`
          : d.kind === 'TB4W' ? '直流煞車'
          : d.kind === 'PH' ? `${name} ${snap[d.id] ? '有人' : ''}`
          : d.kind === 'ATS' ? `${name} ${snap[`${d.id}.A`] ? '常用側' : snap[`${d.id}.B`] ? '備用側' : '切換中'}`
          : d.kind === 'FS' ? `${name} ${snap[d.id] ? '有水' : '無水'}`
          : name;
        this.statusGrid.appendChild(h('div', `cell ${cls} ${(d.kind === 'TB4W' ? snap[`${d.id}.brake`] : snap[d.id]) ? 'on' : ''}`, label));
      }
      for (const id of sim.meters().ctOpen) { const c = h('div', 'cell on', `${id} 二次側開路！`); c.style.cssText = 'grid-column: span 3; background:#6b2323; border-color:#ff5c5c'; this.statusGrid.appendChild(c); }
      if (sim.shortCircuit) { const c = h('div', 'cell on', '短路！D-F 燒斷'); c.style.cssText = 'grid-column: span 3; background:#6b2323; border-color:#ff5c5c'; this.statusGrid.appendChild(c); }
    } else {
      this.statusGrid.replaceChildren(h('div', 'hint', '尚未通電。切到「看動作」（參考接線）或「通電測試」（你接的線）。'));
    }
  }

  setGuideNext(html: string, short = ''): void {
    const n = this.guideMsg.querySelector('[data-next]');
    if (n) n.innerHTML = html;
    this.miniNext.textContent = short;
  }
}
