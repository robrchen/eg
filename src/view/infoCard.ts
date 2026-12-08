import type { QuestionDef, Wire, DeviceInstance } from '../model/types';
import { defOf, KIND_NAME, KIND_NOTE, ROLE_COLOR, ROLE_NAME, specOf, LEAD_TB, DOOR_TB, isGroundWire } from '../library';
import { expandChainOf } from '../model/questions/common';
import type { Simulator } from '../engine/simulator';
import { buildDeviceDiagram } from './deviceDiagram';
import { preSource, spareTerminals } from '../model/preWired';

export interface CardEvents {
  terminalClick(tid: string): void;
  terminalHover(tid: string | null, x: number, y: number): void;
  togglePin(): void;
  /** 開器具設定視窗 */
  openSettings(): void;
  /** 第八題：開三用電表量測教學（VS／AS） */
  openProbe?(kind: 'VS' | 'AS'): void;
  canWire(): boolean;
}

export interface CardState {
  wires: Wire[];
  pending: string | null;
  targets: Set<string>;
  sim: Simulator | null;
}

const h = (tag: string, cls = '', html = ''): HTMLElement => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };

/** 附掛資訊卡：以大字顯示目前器具的端子圖與接線去向，端子可直接點選拉線 */
export class InfoCard {
  private devId: string | null = null;
  private pinned = false;
  private termBtns = new Map<string, HTMLButtonElement>();
  private toEls = new Map<string, HTMLElement>();

  constructor(private root: HTMLElement, private q: QuestionDef, private ev: CardEvents) {
    this.renderEmpty();
  }

  current(): string | null { return this.devId; }
  isPinned(): boolean { return this.pinned; }

  private renderEmpty(): void {
    this.root.innerHTML = `<div class="card-empty"><b>附掛資訊</b><br>滑鼠停在器具上，器具旁會滑出可接的端子；點端子開始拉線，移到另一器具點目標端子即完成。<br>這裡會同步列出該器具每個端子的去向。</div>`;
    this.termBtns.clear(); this.toEls.clear();
  }

  setDevice(devId: string | null, pinned: boolean): void {
    this.pinned = pinned;
    if (devId === this.devId) { this.updatePin(); return; }
    this.devId = devId;
    if (!devId) { this.renderEmpty(); return; }
    const d = this.q.devices.find(x => x.id === devId);
    if (!d) { this.renderEmpty(); return; }
    this.build(d);
  }

  private updatePin(): void {
    const b = this.root.querySelector<HTMLButtonElement>('.pin');
    if (b) { b.textContent = this.pinned ? '📌 已釘選' : '釘選'; b.classList.toggle('active', this.pinned); }
  }

  private build(d: DeviceInstance): void {
    const def = defOf(d.kind);
    this.termBtns.clear(); this.toEls.clear();
    this.root.replaceChildren();
    const head = h('div', 'card-head');
    head.append(h('span', 'id', d.label ?? d.id), h('span', 'kind', KIND_NAME[d.kind] + (d.desc ? ' · ' + d.desc : '')));
    const pin = h('button', 'btn small pin', this.pinned ? '📌 已釘選' : '釘選') as HTMLButtonElement;
    pin.classList.toggle('active', this.pinned);
    pin.onclick = () => this.ev.togglePin();
    const cfg = h('button', 'btn small cfg', '⚙ 設定') as HTMLButtonElement;
    cfg.title = '器具設定：標籤、用途、計時秒數、顏色（雙擊器具也可開）';
    cfg.onclick = () => this.ev.openSettings();
    head.append(cfg, pin);
    this.root.appendChild(head);
    const spec = specOf(d);
    if (spec) this.root.appendChild(h('div', 'card-note card-spec', `材料表規格：${spec}`));

    const spare = spareTerminals(this.q);
    const wireable = def.terminals.filter(t => t.wireable !== false && !d.display && !spare.has(`${d.id}.${t.id}`));
    const isTB = DOOR_TB.has(d.kind);

    if (!isTB) {
      const { root, buttons } = buildDeviceDiagram(def, {
        devId: d.id,
        displayOnly: !!d.display,
        skip: id => spare.has(`${d.id}.${id}`),
        tag: id => { const s = preSource(this.q, `${d.id}.${id}`); return s ? { label: s.label, role: s.role, title: `${d.id}.${id}　引接自 ${s.from}` } : null; },
        mirror: !!this.q.panels[d.panel].mirror,
        onClick: tid => { if (this.ev.canWire()) this.ev.terminalClick(tid); },
        onHover: (tid, x, y) => this.ev.terminalHover(tid, x, y),
      });
      for (const [tid, b] of buttons) this.termBtns.set(tid, b);
      this.root.appendChild(root);
    }

    // 角色圖例
    const roles = [...new Set(wireable.map(t => t.role))];
    if (roles.length) {
      const lg = h('div', 'card-legend');
      for (const r of roles) { const s = h('span', '', ROLE_NAME[r]); s.style.background = ROLE_COLOR[r]; lg.appendChild(s); }
      this.root.appendChild(lg);
    }

    // 接線去向清單
    const ul = h('ul', 'card-list');
    for (const t of wireable) {
      const tid = `${d.id}.${t.id}`;
      const li = h('li');
      const src = preSource(this.q, tid);
      const tag = h('span', 't', `${src?.label || t.label || '•'}${t.sub && !isTB ? `<small> ${t.sub}</small>` : ''}`);
      tag.style.background = ROLE_COLOR[src?.role ?? t.role];
      if (isTB) {
        tag.style.cursor = 'crosshair';
        tag.onclick = () => { if (this.ev.canWire()) this.ev.terminalClick(tid); };
        tag.onpointerenter = ev => this.ev.terminalHover(tid, ev.clientX, ev.clientY);
        tag.onpointerleave = () => this.ev.terminalHover(null, 0, 0);
        this.termBtns.set(tid, tag as HTMLButtonElement);
      }
      const to = h('span', 'to');
      this.toEls.set(tid, to);
      li.append(tag, to);
      ul.appendChild(li);
    }
    this.root.appendChild(ul);

    if (d.kind === 'TR') this.root.appendChild(h('div', 'card-note', '底座前視：上排 6 5 4 3、下排 7 8 1 2（OMRON P2CF-08 / PF083A）。2-7 電源，8 共用；8-5 Y 輸出（通電即閉、計時到打開），8-6 Δ 輸出（計時到閉合）。'));
    if (d.kind === 'TRF') this.root.appendChild(h('div', 'card-note', '斷電延遲（OFF-delay）：2-7 電源、8 共用；8-5 延時 b、8-6 延時 a。線圈得電接點立即切換，斷電後延遲設定秒數才復歸（停電期間照樣計時）。腳位為常見排列的假設。'));
    if (d.kind === 'KR') this.root.appendChild(h('div', 'card-note', '保持電驛（2c，11 腳）：SC（2-10）得電 → 設定並機械保持；RC（5-7）得電 → 復歸。停電不改變狀態。接點一：1 共用、4 a、3 b；接點二：11 共用、8 a、9 b。腳位為常見配置的假設。'));
    if (d.kind === 'GBAR' || d.kind === 'EBAR') {
      this.root.appendChild(h('div', 'card-note', '設備接地（題目說明二）：控制箱的接地線端子板 G 必須接至檢定崗位的接地極端子板 E；電動機外殼等設備的接地線接到 G 端子板。接地端子只能與接地端子相接，接上後自動畫成綠色接地線。'));
      // 本題的接地線：參考接線裡兩端都是接地的那幾步（端點與線徑）
      const gs = this.q.teacherSteps.filter(s => { const ws = expandChainOf(this.q.devices, s.chain, s.n); return ws.length > 0 && ws.every(w => isGroundWire(this.q, w)); });
      if (gs.length) {
        const box = h('div', 'card-note ground-list');
        box.appendChild(h('b', '', `本題的接地線（${gs.length} 條，都用綠線、兩端壓接端子；線徑不可以小代大）`));
        const ol = h('ol', '');
        for (const s of gs) ol.appendChild(h('li', '', `${s.text}　〔${s.chain.replace(/\s*>\s*/g, ' → ')}〕`));
        box.appendChild(ol);
        this.root.appendChild(box);
      }
    }
    if (d.kind === 'MC') this.root.appendChild(h('div', 'card-note', '線圈 A1 在右上（a右上之上）、A2 在左下（a左下之下）。左右側掛輔助接點塊各含 1a1b；每塊由上到下為 a、b、b、a（a 接點在外側、b 接點在中間）。副標為 IEC 編號，考場以現場器具標示為準。'));
    if (d.kind === 'THRY') this.root.appendChild(h('div', 'card-note', '1c 型：c 為共用點（95），b 常閉（96）接控制電源回路，a 常開（98）接蜂鳴器。'));
    if (['PT', 'CT', 'WH', 'VARH', 'PFM', 'VM', 'AM', 'VS', 'AS', 'DFL', 'TB3P', 'TBLD'].includes(d.kind) && KIND_NOTE[d.kind]) this.root.appendChild(h('div', 'card-note', KIND_NOTE[d.kind]!));
    if ((d.kind === 'VS' || d.kind === 'AS') && this.ev.openProbe) {
      const k = d.kind;
      const b = h('button', 'btn small', '🔧 三用電表怎麼量這顆開關的端子') as HTMLButtonElement;
      b.onclick = () => this.ev.openProbe!(k);
      const row = h('div', 'probe-entry'); row.appendChild(b);
      this.root.appendChild(row);
    }
    if (LEAD_TB.has(d.kind)) this.root.appendChild(h('div', 'card-note', '無編號端子台，考場已由器具本體引接（灰色虛線）。滑鼠停在端子上可看到它引接自哪個接點，等同用三用電表量通路。'));
    if (d.kind === 'RY') this.root.appendChild(h('div', 'card-note', '輔助電驛（2c，8 腳底座）：2-7 線圈；接點一 1 共用／4 a／3 b，接點二 8 共用／5 a／6 b。腳位為 MK2P 系列的常見排列。'));
    if (d.kind === 'MR') this.root.appendChild(h('div', 'card-note', '棘輪電驛（2c，8 腳底座）：線圈每得電一次接點翻轉一次並保持。1 共用／3 b（初始，第 1 台）／4 a（翻轉後，第 2 台）；8 共用／6 b／5 a。'));
    if (d.kind === 'LC') this.root.appendChild(h('div', 'card-note', '61F-G：S0-S2 電源；Tc 共用，Ta 於水到 E1 時閉合、降到 E2 以下才打開；E3 共用電極需接地。本體引線已配至 TB7，請在 TB7 接線。'));
    if (d.kind === 'THRY2') this.root.appendChild(h('div', 'card-note', '電磁開關附的積熱電驛：95(c) 共用、96(b) 常閉接線圈回路、98(a) 常開接蜂鳴器，直接在本體螺絲接線。'));
    if (d.kind === 'TRN') this.root.appendChild(h('div', 'card-note', '底座前視：上排 6 5 4 3、下排 7 8 1 2。2-7 電源；8 共用、8-5 限時 b（計時到才打開）、8-6 限時 a（計時到才閉合）。腳位為常見排列的假設。'));
    if (d.kind === 'TBL') this.root.appendChild(h('div', 'card-note', '有編號的引接端子台：ATS 盤的器具都已由考場配妥，引到盤內 TB2 再經導線管拉到這裡。每格的編號就是它引接自哪一條線，照編號接線即可。'));
    if (d.kind === 'ATS') this.root.appendChild(h('div', 'card-note', '自動切換開關：切換馬達 TM 得電就把機構轉到另一側。LSA 在常用側動作、LSB 在備用側動作：b 接點讓馬達轉到定位為止，a 接點點亮「供電中」指示燈。引線已配至 TB2 → TB1。'));
    if (d.kind === 'TRI') this.root.appendChild(h('div', 'card-note', '底座前視：上排 6 5 4 3、下排 7 8 1 2。2-7 電源；8 共用、8-5 限時 b（計時到才打開）、8-6 限時 a（計時到才閉合）；1-3 瞬時 a（一得電就閉合，用來自保）。瞬時接點腳位為假設。'));
    if (d.kind === 'RY3') this.root.appendChild(h('div', 'card-note', '輔助電驛 3c（11 腳）：線圈 2-10；接點一 1 共用／3 a／4 b；接點二 6 共用／7 a／5 b；接點三 11 共用／9 a／8 b。腳位為 MK3P 常見排列的假設。'));
    if (d.kind === 'PH') this.root.appendChild(h('div', 'card-note', '透過型光電開關：有電且光被遮住時 c-a 閉合。電源、接點、配線板接地都已引接到 TB5，請在 TB5 接線；配線板接地（G）要接到 G 端子板。'));
    if (d.kind === 'MCP') this.root.appendChild(h('div', 'card-note', '同電磁接觸器，但三個主接點（1-2、3-4、5-6）由考生配線：一個串在變壓器電源側（3.5mm² 黑），兩個把整流器的直流送到電動機（3.5mm² 藍）。三個主接點等效。'));
    if (d.kind === 'TRREC') this.root.appendChild(h('div', 'card-note', '變壓器 220V/24V＋橋式整流器：一次側引接至 TB6、直流輸出引接至 TB5，請在 TB6／TB5 接線。固定在底板，視為已接地。'));
    if (d.kind === 'CNT') this.root.appendChild(h('div', 'card-note', '計數器：AC 接電源；+12V 經 LS 接到 CNT（計數）、經限時電驛接點接到 RST（復歸）；計到設定值 c-a 閉合。8 條引線引接至 8P 小 TB，請在小 TB 接線；順序以崗位參考圖為準。'));
    if (d.kind === 'LS') this.root.appendChild(h('div', 'card-note', '柱塞型限制開關：c 共用、a 壓下時閉、b 壓下時開，引接至 3P 小 TB。通電測試按住＝壓下。'));
    if (d.kind === 'TB4W') this.root.appendChild(h('div', 'card-note', '電動機端子台：直流煞車的兩條線接到 U、W（哪一條接哪一邊都可以）。G 為電動機外殼接地，要自己用綠線接到 G 端子板。'));
    if (d.kind === 'TB2' || d.kind === 'TB4M') this.root.appendChild(h('div', 'card-note', '主電路端子台：U V W（X Y Z）已配妥並引到電動機。G 是電動機外殼接地：下排已引到電動機，上排要自己用綠線接到 G 端子板（電動機及控制箱均須施作設備接地）。'));
    if (d.kind === 'LC2') this.root.appendChild(h('div', 'card-note', '61F-G2（雙用型）：S0-S2 電源；U1（Tc1／Ta1／Tb1）在 E1 與 E3 相通時動作，U2（Tc2／Ta2）在 E4 與 E3 相通（異常水位）時動作；E3 需接地。本體引線已配至 TB5，請在 TB5 接線。'));
    if (d.kind === 'BS') this.root.appendChild(h('div', 'card-note', '水銀浮球開關（仰角式 1a）：浮起到向上仰角時閉合，落到向下仰角才打開。兩條引線不分極性，已配至 TB7：一條接 E3、另一條接 E1（BS1）或 E4（BS2）。通電測試可點浮球用手抬起／放下。'));
    if (d.kind === 'COS') this.root.appendChild(h('div', 'card-note', '二段式切換開關：M 接點（手動，b）與 A 接點（自動，a）各自兩端引接到 4P 小 TB（M M A A）；電路圖上的共用點要自己從 M 跨接到 A。'));
  }

  refresh(st: CardState): void {
    if (!this.devId) return;
    const d = this.q.devices.find(x => x.id === this.devId)!;
    const def = defOf(d.kind);
    const counts = new Map<string, number>();
    for (const w of st.wires) { counts.set(w.a, (counts.get(w.a) ?? 0) + 1); counts.set(w.b, (counts.get(w.b) ?? 0) + 1); }
    for (const t of def.terminals) {
      const tid = `${d.id}.${t.id}`;
      const b = this.termBtns.get(tid);
      const n = counts.get(tid) ?? 0;
      if (b) {
        b.classList.toggle('pending', st.pending === tid);
        b.classList.toggle('target', st.targets.has(tid) && st.pending !== tid);
        b.classList.toggle('full', n >= 2);
        b.classList.toggle('live', !!st.sim?.terminalPhase(tid));
        const occ = b.querySelector('.occ');
        if (occ) occ.innerHTML = '<i></i>'.repeat(n);
      }
      const to = this.toEls.get(tid);
      if (to) {
        const partners = st.wires.filter(w => w.a === tid || w.b === tid).map(w => (w.a === tid ? w.b : w.a));
        const pre = this.q.passThrough.find(p => (p.a === tid || p.b === tid) && !p.a.startsWith('TB3.'));
        const parts: string[] = [];
        if (pre) parts.push(`<span class="none">引接自 ${pre.a === tid ? pre.b : pre.a}</span>`);
        if (partners.length) parts.push(partners.map(p => `→ <b>${p}</b>`).join('　'));
        else if (!pre) parts.push('<span class="none">未接</span>');
        if (st.targets.has(tid)) parts.push('<span style="color:#42c48a">◀ 下一步</span>');
        to.innerHTML = parts.join('　');
      }
    }
  }
}
