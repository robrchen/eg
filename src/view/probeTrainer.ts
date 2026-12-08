import { defOf } from '../library';
import { SEL_POS } from '../library/meters';
import { bestProbe, conducts, positionCount, possible, sameLayout, shuffled, type Fact } from '../model/switchProbe';
import { openModal } from './report';
import { sfx } from './sfx';

/**
 * 三用電表量測教學：伏特計／安培計切換開關（VS／AS）引接到端子台的每一格，考場沒有標示，要自己用 Ω 檔量。
 * 這裡每次把端子隨機排到各格，轉旋鈕、放兩支測試棒量通不通；
 * 「顯示推論」開著時每一格下面列出它還可能是誰（跟著量測結果縮小），關掉就自己判斷再對答案。
 */

type Kind = 'VS' | 'AS';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag: string, attrs: Record<string, string | number> = {}, cls = '', txt = ''): SVGElement => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (cls) e.setAttribute('class', cls);
  if (txt) e.textContent = txt;
  return e;
};
const h = (tag: string, cls = '', html = ''): HTMLElement => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const NUM = ['①', '②', '③', '④', '⑤', '⑥'];

/** 檔位字在旋鈕周圍的角度（0＝正上方，順時針為正），和盤面上的切換開關一致 */
const ANGLE = [-66, -22, 22, 66];
/** 對調也算對的端子：伏特計沒有極性 */
const FREE: Record<Kind, string[]> = { VS: ['V1', 'V2'], AS: [] };
const ROLE: Record<string, string> = { R: '接 P1', S: '接 P2', T: '接 P3', V1: '往伏特計', V2: '往伏特計' };
const AS_ROLE: Record<string, string> = { R: 'R 相電流', T: 'T 相電流', A1: '往安培計', A2: '共同回線' };

interface Step { html: string; need: string[] }
/** 量法：每一步要確定哪些端子（確定了就打勾） */
const STEPS: Record<Kind, Step[]> = {
  VS: [
    { html: '切到 <b>RS</b> 檔：五格裡有兩對相通，<b>跟誰都不通</b>的那一格是 <b>T</b>（這一檔用不到 T）', need: ['T'] },
    { html: '切到 <b>ST</b> 檔：跟誰都不通的是 <b>R</b>', need: ['R'] },
    { html: '切到 <b>TR</b> 檔：跟誰都不通的是 <b>S</b>', need: ['S'] },
    { html: '剩下兩格接伏特計：回 <b>RS</b> 檔，跟 R 通的是 <b>V1</b>、跟 S 通的是 <b>V2</b>（伏特計沒有極性，這兩格對調也可以）', need: ['V1', 'V2'] },
  ],
  AS: [
    { html: '<b>OFF</b> 檔：兩只比流器都被短接到共同回線，有三格互相通；<b>跟誰都不通</b>的是 <b>A1</b>（往安培計）', need: ['A1'] },
    { html: '切到 <b>S</b> 檔：兩相電流都送進安培計，三格互相通；跟誰都不通的是 <b>A2</b>（共同回線）', need: ['A2'] },
    { html: '切到 <b>R</b> 檔：跟 A1 通的是 <b>R</b>、跟 A2 通的是 <b>T</b>（T 檔會反過來，可以拿來驗證）', need: ['R', 'T'] },
  ],
};

const W = 470, H = 318;

export function openProbeTrainer(start: Kind = 'VS'): void {
  let kind: Kind = start;
  let def = defOf(kind);
  let secret = shuffled(def);
  let pos = 0;
  let probes: { red: number | null; black: number | null } = { red: null, black: null };
  let facts: Fact[] = [];
  let infer = true;
  let answers: (string | null)[] = secret.map(() => null);
  let verdict: boolean[] | null = null;      // 對答案後每一格對不對
  let revealed = false;
  let hint: { pos: number; a: number; b: number } | null = null;

  const wrap = h('div', 'probe');
  const n = () => secret.length;
  const tx = (i: number) => 262 + (i - (n() - 1) / 2) * (n() > 4 ? 76 : 86);
  const TY = 250;

  const reset = (k: Kind = kind): void => {
    kind = k; def = defOf(kind); secret = shuffled(def); pos = 0;
    probes = { red: null, black: null }; facts = [];
    answers = secret.map(() => null); verdict = null; revealed = false; hint = null;
    render();
  };

  /** 兩支測試棒都放好就記一筆（同一檔同一對只記一次） */
  const record = (beep: boolean): void => {
    const { red, black } = probes;
    if (red === null || black === null || red === black) return;
    const a = Math.min(red, black), b = Math.max(red, black);
    const on = conducts(def, pos, secret[a], secret[b]);
    if (!facts.some(f => f.pos === pos && f.a === a && f.b === b)) facts.push({ pos, a, b, on });
    if (beep) { if (on) sfx.beep(); else sfx.click(); }
    if (hint && hint.pos === pos && hint.a === a && hint.b === b) hint = null;
  };

  const setPos = (p: number): void => { pos = p; sfx.pick(); record(true); render(); };
  const tapTerminal = (i: number): void => {
    // 黑棒當固定的那一支：第一下放黑棒，之後每點一格就是把紅棒移過去；點有測試棒的那一格＝拿起來
    if (probes.red === i) probes.red = null;
    else if (probes.black === i) probes.black = null;
    else if (probes.black === null) probes.black = i;
    else probes.red = i;
    record(true);
    render();
  };

  function render(): void {
    const names = SEL_POS[kind];
    const { options, solved } = possible(def, facts);
    const show = infer || revealed;
    const label = (i: number): string | null => (revealed ? secret[i] : infer && options[i].length === 1 ? options[i][0] : null);
    const known = new Set(secret.map((_, i) => (infer && options[i].length === 1 ? options[i][0] : '')).filter(Boolean));
    const reading = probes.red !== null && probes.black !== null
      ? conducts(def, pos, secret[probes.red], secret[probes.black]) : null;

    wrap.replaceChildren();

    /* ---- 標題與切換 ---- */
    const head = h('div', 'probe-head');
    head.appendChild(h('h3', '', '三用電表量測：切換開關的端子'));
    const seg = h('div', 'seg');
    for (const k of ['VS', 'AS'] as Kind[]) {
      const b = h('button', k === kind ? 'active' : '', k === 'VS' ? 'VS 伏特計切換開關' : 'AS 安培計切換開關') as HTMLButtonElement;
      b.onclick = () => { if (k !== kind) reset(k); };
      seg.appendChild(b);
    }
    head.appendChild(seg);
    wrap.appendChild(head);
    wrap.appendChild(h('div', 'probe-why', `考場的 ${kind} 引接到端子台，<b>每一格是哪個端子沒有標示</b>，接線前要自己量出來做記號。量的時候 NFB 切離、端子台上還沒接線（接了線會經過別的回路相通，量不準）；三用電表撥到 <b>Ω×1 或蜂鳴檔</b>，先把兩支測試棒碰在一起確認會歸零。`));

    const body = h('div', 'probe-body');
    wrap.appendChild(body);

    /* ---- 左：電表、切換開關、端子台 ---- */
    const rig = h('div', 'probe-rig');
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}` });
    svg.innerHTML = `<defs>
      <linearGradient id="pb-meter" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f2b632"/><stop offset="1" stop-color="#c98a12"/></linearGradient>
      <linearGradient id="pb-face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3f47"/><stop offset="1" stop-color="#23272d"/></linearGradient>
      <linearGradient id="pb-plate" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#eef0f3"/><stop offset="1" stop-color="#c9ced6"/></linearGradient>
      <radialGradient id="pb-knob" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#565c66"/><stop offset="1" stop-color="#15181c"/></radialGradient>
      <linearGradient id="pb-tb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b4048"/><stop offset="1" stop-color="#1f2328"/></linearGradient>
      <radialGradient id="pb-screw" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#f4f6f8"/><stop offset="1" stop-color="#8b929c"/></radialGradient>
    </defs>`;

    // 三用電表
    const meter = s('g');
    meter.appendChild(s('rect', { x: 12, y: 10, width: 132, height: 158, rx: 14, fill: 'url(#pb-meter)' }));
    meter.appendChild(s('rect', { x: 22, y: 20, width: 112, height: 138, rx: 8, fill: 'url(#pb-face)' }));
    meter.appendChild(s('rect', { x: 30, y: 28, width: 96, height: 44, rx: 4 }, 'pb-lcd' + (reading ? ' on' : '')));
    meter.appendChild(s('text', { x: 120, y: 67 }, 'pb-read', reading === null ? '– – –' : reading ? '0.0' : 'O.L'));
    meter.appendChild(s('text', { x: 35, y: 39 }, 'pb-unit', reading ? 'Ω　♪ 嗶' : reading === false ? 'Ω　不通（∞）' : 'Ω'));
    meter.appendChild(s('circle', { cx: 78, cy: 106, r: 22, fill: 'url(#pb-knob)' }));
    meter.appendChild(s('rect', { x: 76, y: 86, width: 4, height: 22, rx: 2, fill: '#f2b632', transform: 'rotate(-40 78 106)' }));
    meter.appendChild(s('text', { x: 46, y: 92 }, 'pb-dial', 'Ω'));
    meter.appendChild(s('text', { x: 110, y: 92 }, 'pb-dial', 'V'));
    meter.appendChild(s('circle', { cx: 56, cy: 146, r: 5.5, fill: '#111' }));
    meter.appendChild(s('circle', { cx: 100, cy: 146, r: 5.5, fill: '#c0392b' }));
    meter.appendChild(s('text', { x: 56, y: 136 }, 'pb-jack', 'COM'));
    meter.appendChild(s('text', { x: 100, y: 136 }, 'pb-jack', 'VΩ'));
    svg.appendChild(meter);

    // 切換開關
    const sw = s('g');
    const cx = 372, cy = 100, r = 30;
    sw.appendChild(s('rect', { x: 296, y: 10, width: 152, height: 158, rx: 10, fill: 'url(#pb-plate)' }));
    sw.appendChild(s('text', { x: 318, y: 158 }, 'pb-swname', kind));
    names.forEach((nm, i) => {
      const a = ANGLE[i] * Math.PI / 180;
      const lx = cx + Math.sin(a) * (r + 22), ly = cy - Math.cos(a) * (r + 22) + 5;
      const t = s('text', { x: lx, y: ly }, 'pb-pos' + (i === pos ? ' on' : '') + (hint && hint.pos === i && i !== pos ? ' hint' : ''), nm);
      t.addEventListener('click', () => setPos(i));
      sw.appendChild(t);
    });
    const knob = s('g', {}, 'pb-knob');
    knob.appendChild(s('circle', { cx, cy, r, fill: 'url(#pb-knob)' }));
    const rot = s('g', { transform: `rotate(${ANGLE[pos]} ${cx} ${cy})` });
    rot.appendChild(s('rect', { x: cx - 6, y: cy - r - 3, width: 12, height: r * 2 + 6, rx: 6, fill: '#0e1013' }));
    rot.appendChild(s('rect', { x: cx - 1.6, y: cy - r - 1, width: 3.2, height: 14, rx: 1.6, fill: '#f4f6f8' }));
    knob.appendChild(rot);
    knob.addEventListener('click', () => setPos((pos + 1) % positionCount(def)));
    sw.appendChild(knob);
    sw.appendChild(s('title', {}, '', '點旋鈕或檔位字換檔'));
    svg.appendChild(sw);

    // 引接線：從開關背後集成一束再散到端子台，看不出哪一條接哪一格（所以才要量）
    const bx = 372, by = 168, jy = 206;
    svg.appendChild(s('path', { d: `M${bx},${by} C${bx},${by + 20} ${tx((n() - 1) / 2)},${jy - 20} ${tx((n() - 1) / 2)},${jy}` }, 'pb-cable'));
    for (let i = 0; i < n(); i++) svg.appendChild(s('path', { d: `M${tx((n() - 1) / 2)},${jy} C${tx((n() - 1) / 2)},${jy + 14} ${tx(i)},${TY - 30} ${tx(i)},${TY - 18}` }, 'pb-lead'));

    // 端子台
    const span = tx(n() - 1) - tx(0);
    svg.appendChild(s('rect', { x: tx(0) - 30, y: TY - 22, width: span + 60, height: 44, rx: 5, fill: 'url(#pb-tb)' }));
    for (let i = 0; i < n(); i++) {
      const g = s('g', {}, 'pb-term' + (hint && hint.pos === pos && (hint.a === i || hint.b === i) ? ' hint' : '')
        + (verdict ? (verdict[i] ? ' ok' : ' bad') : ''));
      g.appendChild(s('rect', { x: tx(i) - 17, y: TY - 17, width: 34, height: 34, rx: 4 }, 'pb-pocket'));
      g.appendChild(s('circle', { cx: tx(i), cy: TY, r: 10, fill: 'url(#pb-screw)' }));
      g.appendChild(s('rect', { x: tx(i) - 7, y: TY - 1.3, width: 14, height: 2.6, rx: 1.3, fill: '#5d646e' }));
      g.appendChild(s('circle', { cx: tx(i), cy: TY, r: 15 }, 'pb-ring'));
      g.appendChild(s('text', { x: tx(i) - 15, y: TY - 27 }, 'pb-num', NUM[i]));
      const lb = label(i);
      if (lb) g.appendChild(s('text', { x: tx(i), y: TY + 44 }, 'pb-label', lb));
      else if (show) g.appendChild(s('text', { x: tx(i), y: TY + 42 }, 'pb-cand', options[i].join(' ')));
      g.addEventListener('click', () => tapTerminal(i));
      svg.appendChild(g);
    }

    // 測試棒：放好的畫在端子上，沒放的收在電表下面
    const probe = (which: 'red' | 'black'): void => {
      const slot = probes[which];
      const jx = which === 'red' ? 100 : 56, col = which === 'red' ? '#d6453a' : '#1b1e22';
      const lean = which === 'red' ? 9 : -9;
      const tip = slot === null ? { x: which === 'red' ? 112 : 44, y: 226 } : { x: tx(slot) + (which === 'red' ? 3 : -3), y: TY - 3 };
      const top = { x: tip.x + lean, y: tip.y - 46 };
      svg.appendChild(s('path', { d: `M${jx},151 C${jx},${200} ${top.x + lean * 3},${top.y - 40} ${top.x},${top.y}`, stroke: col }, 'pb-wire'));
      svg.appendChild(s('line', { x1: tip.x, y1: tip.y, x2: tip.x + lean * .35, y2: tip.y - 16 }, 'pb-tip'));
      svg.appendChild(s('line', { x1: tip.x + lean * .35, y1: tip.y - 16, x2: top.x, y2: top.y, stroke: col }, 'pb-handle'));
    };
    probe('black'); probe('red');
    const stage = h('div', 'probe-stage');
    stage.appendChild(svg);
    rig.appendChild(stage);

    // 自己判斷：每一格一個下拉選單
    if (!infer && !revealed) {
      for (let i = 0; i < n(); i++) {
        const sel = document.createElement('select');
        sel.className = 'probe-ans' + (verdict ? (verdict[i] ? ' ok' : ' bad') : '');
        sel.style.left = `${tx(i) / W * 100}%`; sel.style.top = `${(TY + 30) / H * 100}%`;
        sel.append(new Option('？', ''), ...secret.slice().sort().map(t => new Option(t, t)));
        sel.value = answers[i] ?? '';
        sel.onchange = () => { answers[i] = sel.value || null; verdict = null; render(); };
        stage.appendChild(sel);
      }
    }
    rig.appendChild(h('div', 'probe-tip', '點端子放測試棒：第一下放<b>黑棒</b>（固定不動），之後每點一格就是把<b>紅棒</b>移過去；點有測試棒的那一格可以把它拿起來。點旋鈕或檔位字換檔——<b>測試棒不用拿開，直接轉旋鈕</b>看哪一檔會叫，最省事。'));
    body.appendChild(rig);

    /* ---- 右：量法、紀錄 ---- */
    const side = h('div', 'probe-side');
    side.appendChild(h('div', 'probe-sub', `量法（${kind}）`));
    const ol = h('ol', 'probe-steps');
    for (const st of STEPS[kind]) {
      const done = infer && st.need.every(t => known.has(t));
      ol.appendChild(h('li', done ? 'done' : '', st.html));
    }
    side.appendChild(ol);
    if (kind === 'AS') side.appendChild(h('div', 'probe-note', '不管哪一檔，R、T 兩格一定通到 A1 或 A2——比流器二次側才不會開路。量到有哪一檔 R 或 T 跟誰都不通，就是開關壞了或量錯格。'));

    side.appendChild(h('div', 'probe-sub', `量測紀錄（${facts.length} 次）`));
    const log = h('div', 'probe-log');
    if (!facts.length) log.appendChild(h('div', 'probe-empty', '還沒量。把兩支測試棒放到任兩格上就會記下來。'));
    names.forEach((nm, p) => {
      const fs = facts.filter(f => f.pos === p);
      if (!fs.length) return;
      const row = h('div', 'probe-row' + (p === pos ? ' cur' : ''));
      row.appendChild(h('span', 'pos', `${nm} 檔`));
      for (const f of fs) row.appendChild(h('span', 'chip ' + (f.on ? 'on' : 'off'), `${NUM[f.a]}–${NUM[f.b]} ${f.on ? '通' : '不通'}`));
      log.appendChild(row);
    });
    side.appendChild(log);
    body.appendChild(side);

    /* ---- 下：提示、對答案 ---- */
    const foot = h('div', 'probe-foot');
    const btn = (text: string, cls: string, on: () => void): HTMLButtonElement => { const b = h('button', 'btn small ' + cls, text) as HTMLButtonElement; b.onclick = on; return b; };
    const msg = h('div', 'probe-msg');
    const roleOf = (t: string) => (kind === 'AS' ? AS_ROLE[t] : ROLE[t]);
    const answerLine = () => secret.map((t, i) => `${NUM[i]} <b>${t}</b>（${roleOf(t)}）`).join('、');
    if (revealed) msg.innerHTML = `答案：${answerLine()}`;
    else if (verdict) {
      msg.innerHTML = verdict.every(Boolean)
        ? `<span class="ok">✔ 全對！</span>量了 ${facts.length} 次。${answerLine()}`
        : `<span class="bad">✘ 紅框的格子不對。</span>再量幾次確認，或按「看答案」。`;
    } else if (infer && solved) {
      msg.innerHTML = `<span class="ok">✔ ${n()} 格都確定了</span>（量了 ${facts.length} 次）：${answerLine()}。考場就照這樣在端子台上做記號再接線；模擬器盤面上的 ${kind === 'VS' ? 'TB9' : 'TB10'} 已經幫你標好了。`;
    } else if (hint) {
      msg.innerHTML = `提示：${hint.pos !== pos ? `旋鈕切到 <b>${names[hint.pos]}</b> 檔，` : ''}量 <b>${NUM[hint.a]}</b> 和 <b>${NUM[hint.b]}</b>（黃圈）。`;
    } else if (infer) {
      msg.innerHTML = '每一格下面的小字是它<b>還可能是誰</b>，量得越多刪得越多；只剩一個就確定了。';
    } else {
      msg.innerHTML = '自己判斷：量完在每一格下面選它是哪個端子，再按「對答案」。';
    }
    foot.appendChild(msg);
    const row = h('div', 'probe-btns');
    const hintBtn = btn('提示下一步量哪裡', '', () => {
      hint = bestProbe(def, facts, pos);
      if (!hint) sfx.step();
      render();
    });
    hintBtn.disabled = solved || revealed;
    row.appendChild(hintBtn);
    if (!infer && !revealed) {
      const chk = btn('對答案', 'primary', () => {
        const ok = sameLayout(answers, secret, FREE[kind]);
        const norm = (t: string | null) => (t && FREE[kind].includes(t) ? FREE[kind][0] : t);
        verdict = secret.map((t, i) => norm(answers[i]) === norm(t) && answers.filter(a => a === answers[i]).length === 1);
        if (ok) { verdict = secret.map(() => true); sfx.step(); } else sfx.error();
        render();
      });
      chk.disabled = answers.some(a => !a);
      row.appendChild(chk);
    }
    if (!revealed && !(infer && solved)) row.appendChild(btn('看答案', '', () => { revealed = true; render(); }));
    row.appendChild(btn('換一組重量', '', () => reset()));
    const lab = h('label', 'probe-opt');
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = infer;
    cb.onchange = () => { infer = cb.checked; verdict = null; render(); };
    lab.append(cb, document.createTextNode(' 顯示推論（關掉就自己判斷）'));
    row.appendChild(lab);
    foot.appendChild(row);
    wrap.appendChild(foot);
  }

  render();
  openModal(wrap);
}
