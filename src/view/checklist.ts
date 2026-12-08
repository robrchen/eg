/**
 * 動作檢查清單（通電分頁）：把題目的評審劇本寫成看得懂的操作步驟——
 * 照著在盤面上做一遍（投入 NFB、按按鈕、切開關），對照每一步「應該看到」的結果，先弄懂這題怎麼動作。
 * 只是說明文字，不會自己操作；點步驟會把鏡頭帶到那個器具。
 */
import type { QuestionDef, SimAction } from '../model/types';
import { SEL_POS } from '../library/meters';

export interface ChecklistEvents {
  /** 找到這個器具（鏡頭帶過去、閃一下） */
  locate(dev: string): void;
  /** 回到初始狀態（重新開始通電） */
  restart(): void;
}

/** 一個步驟的說明；等待太短（只是讓電驛動作完）就不列 */
export function stepText(q: QuestionDef, st: SimAction): { kind: 'do' | 'see'; text: string; dev?: string } | null {
  const inst = (id: string) => q.devices.find(d => d.id === id);
  const name = (id: string) => inst(id)?.label ?? id;
  switch (st.do) {
    case 'nfb': {
      const id = st.device ?? 'NFB', what = st.device ? inst(st.device)?.desc : undefined;
      return { kind: 'do', text: `${st.on ? '投入' : '切離'} ${name(id)}${what ? `（${what}）` : '（點器具板上的把手）'}`, dev: id };
    }
    case 'press': {
      const d = inst(st.device);
      const verb = d?.kind === 'LS' ? '壓一下' : d?.latch ? '按一下' : st.ms >= 1500 ? `按住 ${Math.round(st.ms / 1000)} 秒` : '按';
      return { kind: 'do', text: `${verb} ${name(st.device)}${d?.latch ? '（自鎖，再按一下解除）' : ''}`, dev: st.device };
    }
    case 'wait': return st.ms >= 1000 ? { kind: 'do', text: `等 ${Math.round(st.ms / 100) / 10} 秒` } : null;
    case 'trip': return { kind: 'do', text: st.on ? `${name(st.device)} 跳脫（按紅色「過載」鈕，模擬過載）` : `${name(st.device)} 復歸（按藍色「復歸」鈕）`, dev: st.device };
    case 'set': {
      const k = inst(st.device)?.kind;
      const to = k === 'COS' ? (st.on ? '切到自動 A' : '切到手動 M') : k === 'FS' ? (st.on ? '有水（浮起）' : '無水（落下）') : k === 'PH' ? (st.on ? '有人' : '沒人') : k === 'BS' ? (st.on ? '抬起' : '放下') : st.on ? '動作' : '復歸';
      return { kind: 'do', text: `${name(st.device)} ${to}`, dev: st.device };
    }
    case 'sel': return { kind: 'do', text: `${name(st.device)} 切到 ${SEL_POS[inst(st.device)?.kind as 'VS' | 'AS']?.[st.pos] ?? st.pos}（點旋鈕換檔）`, dev: st.device };
    case 'level': return { kind: 'do', text: `水位調到 ${Math.round(st.value * 100)}%（場景裡的水位鈕）` };
    case 'expect': return { kind: 'see', text: st.note };
  }
}

export function buildChecklist(q: QuestionDef, ev: ChecklistEvents): HTMLElement {
  const root = document.createElement('div');
  root.className = 'checklist';
  const head = document.createElement('div');
  head.className = 'row cl-head';
  const title = document.createElement('b'); title.textContent = `動作檢查（${q.scenarios.length} 項）`;
  const rs = document.createElement('button'); rs.className = 'btn small'; rs.textContent = '↺ 回到初始狀態';
  rs.title = '重新開始通電：NFB 切離、所有電驛與計數復歸';
  rs.onclick = () => ev.restart();
  head.append(title, rs);
  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.innerHTML = '照著在盤面上做一遍，對照 <span class="cl-see-mark">✔</span> 應該看到的結果。每一項都從初始狀態開始，做下一項前先按「回到初始狀態」。點步驟可以找到那個器具。';
  root.append(head, hint);
  q.scenarios.forEach((sc, i) => {
    const det = document.createElement('details');
    det.open = i === 0;
    const sum = document.createElement('summary'); sum.textContent = `${i + 1}. ${sc.name}`;
    const ul = document.createElement('ul');
    for (const st of sc.steps) {
      const t = stepText(q, st); if (!t) continue;
      const li = document.createElement('li');
      li.className = t.kind;
      li.textContent = t.text;
      const dev = t.dev;
      if (dev) { li.classList.add('loc'); li.onclick = () => ev.locate(dev); }
      ul.appendChild(li);
    }
    det.append(sum, ul);
    root.appendChild(det);
  });
  return root;
}
