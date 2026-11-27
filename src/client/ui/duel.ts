// Duel mode on screen: the hand tray, building a play (cards → targets), the draft, reaction prompts and card casts.
// Reads state and legal actions only (CLAUDE.md rule 1): every choice offered comes from legalActions().
import { GATE, absOf, seatOf } from '../../core/board.ts';
import type { Action, GameEvent, GameState, Pick } from '../../core/types.ts';
import { DUEL_CARDS as C, type CardDef } from '../../core/variants/duel/cards.ts';
import { WAIT } from '../../session.ts';
import type { BoardRenderer, Spot } from '../render/renderer.ts';
import { DUEL_SKIN, KIND_COLOR, KIND_LABEL } from '../render/skins.ts';
import { esc } from './dom.ts';
import '../duel.css';

export interface DuelHost {
  me(): number; // the player this browser plays (-1 = watching)
  send(a: Action): void;
  say(html: string): void;
  board(): BoardRenderer;
  name(p: number): string;
  color(p: number): string;
  anchor(p: number): [number, number]; // on-screen spot standing for a player (their panel avatar, or their corner of the board)
  refresh(): void;
}

type Play = Extract<Action, { type: 'play' }>;
type XY = [number, number];
const sorted = (xs: string[]) => [...xs].sort().join();
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const T = (ms: number) => (matchMedia('(prefers-reduced-motion: reduce)').matches ? ms * 0.3 : ms);
const mid = (el: Element): XY => {
  const r = el.getBoundingClientRect();
  return [r.x + r.width / 2, r.y + r.height / 2];
};
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

const illustrated = new Set(['phakhien', 'tichluc', 'giaitru', 'morong', 'ne', 'hoandoi', 'xichchan', 'songma', 'dobay', 'phandon']);
const kindArt = { hex: 'phakhien', buff: 'tichluc', react: 'phandon', trap: 'dobay', legend: 'songma' };
export function cardHtml(id: string, extra = '', draftCount?: number) {
  const c: CardDef | undefined = C[id];
  if (!c) return `<div class="dcard back ${extra}"></div>`;
  const pt = c.kind === 'trap' ? '✦' : c.point;
  const tag = draftCount === undefined ? 'div' : 'button';
  const draftAttr = draftCount === undefined ? '' : ` type="button" data-id="${id}"`;
  return `<${tag}${draftAttr} class="dcard ${extra}" data-kind="${c.kind}" style="--k:${KIND_COLOR[c.kind]}" title="${esc(c.name)} — ${esc(c.desc)}">
    <span class="pt">${pt}</span><img class="art" alt="" src="/art/hac-an/${illustrated.has(id) ? id : kindArt[c.kind]}.webp">
    ${illustrated.has(id) ? '' : `<span class="card-symbol" aria-hidden="true">${DUEL_SKIN[id]}</span>`}
    <span class="nm">${esc(c.name)}</span><span class="ds">${esc(c.desc)}</span>
    <span class="kd">${KIND_LABEL[c.kind]}${c.combo ? ' ★' : ''}</span>
    ${draftCount === undefined ? '' : `<b class="left">×${draftCount}</b>`}</${tag}>`;
}

export class DuelUI {
  private tray: HTMLElement;
  private draftEl: HTMLElement;
  private reactEl: HTMLElement;
  private castEl: HTMLElement;
  private stageEl: HTMLElement; // the play being resolved, big in the middle
  private flyEl: HTMLElement; // loose cards in flight, landing rings
  private markEl: HTMLElement; // rings on what the staged play aims at (under the stage)
  private st?: { by: number; picks: Pick[]; hit: number[] };
  private marks: HTMLElement[] = [];
  private reactKey = '';
  private closed = ''; // reaction window already answered here
  private host: DuelHost;
  private root: HTMLElement;
  private s?: GameState;
  private acts: Action[] = [];
  private sel: number[] = []; // selected hand indices; -1 = the legend
  private aim?: { cands: Play[]; slots: [string, number][]; i: number; picked: Map<string, number[]> };
  private autoDraft = false;
  private focus = ''; // draft on a small screen: the card shown large before picking it

  constructor(root: HTMLElement, host: DuelHost) {
    this.host = host;
    this.root = root;
    const make = (cls: string) => Object.assign(document.createElement('div'), { className: cls, hidden: true });
    this.tray = make('duel-tray');
    this.draftEl = make('duel-draft');
    this.reactEl = make('duel-react');
    this.castEl = make('duel-cast');
    this.stageEl = make('duel-stage');
    this.flyEl = Object.assign(document.createElement('div'), { className: 'duel-fly' });
    this.markEl = Object.assign(document.createElement('div'), { className: 'duel-fly marks' });
    this.reactEl.hidden = false;
    root.querySelector('.dock')!.after(this.tray);
    root.append(this.draftEl, this.markEl, this.stageEl, this.castEl, this.flyEl);
  }

  destroy() {
    [this.tray, this.draftEl, this.markEl, this.stageEl, this.castEl, this.flyEl].forEach(e => e.remove());
  }

  get targeting() {
    return !!this.aim;
  }

  /** Redraw. `acts` = what this browser may do right now (empty when it's someone else's decision). */
  render(s: GameState, acts: Action[]) {
    this.s = s;
    this.acts = acts;
    if (!acts.some(a => a.type === 'play')) (this.sel = []), (this.aim = undefined);
    this.drawDraft();
    this.drawReact();
    this.drawTray();
  }

  /** Board picking while a play is being aimed (called by the screen's input refresh). */
  applyTargeting() {
    if (!this.aim || !this.s) return;
    const s = this.s;
    const board = this.host.board();
    board.setPickable([]);
    board.setSquares([]);
    const { cands, slots, i, picked } = this.aim;
    const [name, j] = slots[i];
    const left = cands.filter(c => this.fits(c, picked));
    const values = [...new Set(left.map(c => c.picks.find(p => p.card === name)!.t[j]))];
    if (values.length === 1) return this.choose(values[0]);
    const aim = C[name].aim;
    const card = `<b>${esc(C[name].name)}</b>`;
    const horseSlot = (aim !== 'square' && aim !== 'trap' && aim !== 'player' && j === 0) || aim === 'ownFoe' || aim === 'any2';
    if (horseSlot) {
      this.host.say(`${DUEL_SKIN[name]} ${card}: chọn ngựa ${aim === 'ownFoe' && j === 1 ? 'địch' : ''} (Esc để huỷ)`);
      board.setPickable(values, v => this.choose(v));
    } else if (aim === 'player') {
      this.host.say(`${DUEL_SKIN[name]} ${card}: chọn đối thủ ${values.map(q => `<button class="btn ghost duel-who" data-q="${q}" style="--c:${this.host.color(q)}">${this.host.name(q)}</button>`).join(' ')}`);
      document.querySelectorAll<HTMLButtonElement>('.duel-who').forEach(b => (b.onclick = () => this.choose(+b.dataset.q!)));
    } else {
      // squares: traps, Lốc Xoáy, Dò Bẫy, or a distance / destination shown as the square it leads to
      const h = s.horses[picked.get(name)?.[0] ?? -1];
      const toAbs = (v: number) => {
        if (aim === 'ownN') return absOf(seatOf(s, h.owner), h.pos - v);
        if (aim === 'anyN') return absOf(seatOf(s, h.owner), Math.min(GATE, h.pos + v));
        if (aim === 'ownDest') return absOf(seatOf(s, h.owner), v);
        return v;
      };
      const back = new Map(values.map(v => [toAbs(v), v]));
      this.host.say(`${DUEL_SKIN[name]} ${card}: chọn ô ${C[name].kind === 'trap' ? 'đặt bẫy' : ''} (Esc để huỷ)`);
      board.setSquares([...back.keys()], a => this.choose(back.get(a)!));
    }
  }

  cancel() {
    this.sel = [];
    this.aim = undefined;
    this.host.board().setSquares([]);
    this.host.refresh();
  }

  private fits(c: Play, picked: Map<string, number[]>) {
    for (const [name, t] of picked) {
      const p = c.picks.find(x => x.card === name)!;
      if (t.some((v, j) => p.t[j] !== v)) return false;
    }
    return true;
  }

  private choose(v: number) {
    const a = this.aim!;
    const [name] = a.slots[a.i];
    a.picked.set(name, [...(a.picked.get(name) ?? []), v]);
    a.i++;
    if (a.i < a.slots.length) return this.host.refresh();
    const play = a.cands.find(c => this.fits(c, a.picked))!;
    this.aim = undefined;
    this.sel = [];
    this.host.board().setSquares([]);
    this.host.send(play);
  }

  // ---------- tray ----------

  private hand(): string[] {
    const s = this.s!, me = this.host.me();
    return me >= 0 ? s.players[me].cards : [];
  }

  private selectedCards(): string[] {
    const s = this.s!, me = this.host.me();
    return this.sel.map(i => (i < 0 ? s.duel!.legend[me] : this.hand()[i]));
  }

  private matches(): Play[] {
    const want = sorted(this.selectedCards());
    return this.acts.filter((a): a is Play => a.type === 'play' && sorted(a.picks.map(p => p.card)) === want);
  }

  private drawTray() {
    const s = this.s!, d = s.duel!, me = this.host.me();
    if (me < 0 || s.phase === 'draft') return void (this.tray.hidden = true);
    this.tray.hidden = false;
    const plays = this.acts.filter((a): a is Play => a.type === 'play');
    const usable = new Set(plays.flatMap(a => a.picks.map(p => p.card)));
    const discarding = this.acts[0]?.type === 'discard';
    const myMove = s.phase === 'move' && s.turn === me && this.acts.length > 0;
    const cards = this.hand().map((c, i) => cardHtml(c, `${this.sel.includes(i) ? 'sel' : ''} ${usable.has(c) || discarding ? 'can' : ''}`).replace('<div class="dcard', `<div data-i="${i}" data-id="${c}" class="dcard`));
    if (d.legend[me]) cards.push(cardHtml(d.legend[me], `legend ${this.sel.includes(-1) ? 'sel' : ''} ${usable.has(d.legend[me]) ? 'can' : ''}`).replace('<div class="dcard', `<div data-i="-1" data-id="${d.legend[me]}" class="dcard`));
    const matches = this.sel.length ? this.matches() : [];
    let hint = '';
    if (discarding) hint = 'Quá 6 lá: chọn 1 lá để bỏ';
    else if (this.sel.length === 1) {
      const c = C[this.selectedCards()[0]];
      hint = `<b>${esc(c.name)}</b> — ${esc(c.desc)}`;
    } else if (this.sel.length > 1) hint = matches.length ? `Combo ${this.sel.length} lá` : `Combo ${this.sel.length} lá cần đổ ra ${this.sel.length}, gồm lá ★ (Mở Rộng ghép được 1 lá có số ô)`;
    else if (myMove && d.plays > 0 && !d.sealed[me]) hint = plays.length ? `Mặt <b>${s.dice}</b>: chọn lá sáng để đánh, hoặc đi ngựa` : `Mặt <b>${s.dice}</b>: không có lá đánh được`;
    else if (d.sealed[me]) hint = '🔒 Bị Phong Ấn: chưa được đánh bài';
    this.tray.innerHTML = `
      <div class="duel-info"><span data-deck title="Bộ bài">🂠 ${d.decks[me].length}</span><span title="Đã bỏ">♻ ${d.discards[me].length}</span>
        <span class="duel-hint" title="${esc(hint.replace(/<[^>]+>/g, ''))}">${hint}</span>
        ${matches.length && !this.aim ? '<button class="btn" data-go>Đánh</button>' : ''}${this.sel.length ? '<button class="btn ghost" data-x>Huỷ</button>' : ''}</div>
      <div class="duel-hand ${(myMove && plays.length) || discarding ? 'live' : ''}">${cards.join('')}</div>`;
    this.tray.querySelectorAll<HTMLElement>('.dcard').forEach(el => {
      const i = +el.dataset.i!;
      el.onclick = () => {
        if (discarding) return this.host.send({ type: 'discard', card: this.hand()[i] });
        if (!myMove || !plays.length) return;
        this.aim = undefined;
        this.host.board().setSquares([]);
        this.sel = this.sel.includes(i) ? this.sel.filter(x => x !== i) : [...this.sel, i];
        // a single card that is legal on its own: start aiming right away
        if (this.sel.length === 1 && this.matches().length && !this.comboPossible()) return this.start();
        this.host.refresh();
      };
    });
    this.tray.querySelector<HTMLButtonElement>('[data-go]')?.addEventListener('click', () => this.start());
    this.tray.querySelector<HTMLButtonElement>('[data-x]')?.addEventListener('click', () => this.cancel());
  }

  /** Could more cards join the current selection into a legal combo? */
  private comboPossible() {
    const have = this.selectedCards();
    return this.acts.some(a => a.type === 'play' && a.picks.length > have.length && have.every(c => a.picks.some(p => p.card === c)));
  }

  private start() {
    const cands = this.matches();
    if (!cands.length) return;
    const first = cands[0];
    const names = [...new Set(first.picks.map(p => p.card))];
    const slots: [string, number][] = names.flatMap(n => first.picks.find(p => p.card === n)!.t.map((_, j) => [n, j] as [string, number]));
    if (!slots.length) return this.host.send(first);
    this.aim = { cands, slots, i: 0, picked: new Map() };
    this.host.refresh();
  }

  // ---------- draft ----------

  private drawDraft() {
    const s = this.s!, d = s.duel!, me = this.host.me();
    this.draftEl.hidden = s.phase !== 'draft';
    if (this.draftEl.hidden) return;
    const mine = this.acts[0]?.type === 'pick';
    if (mine && this.autoDraft) return void setTimeout(() => this.host.send({ type: 'pick', card: '' }), 150);
    const groups = [1, 2, 3, 4, 5, 6, 0].map(f => {
      const ids = Object.keys(C).filter(id => C[id].copies > 0 && C[id].point === f);
      return `<section><h4>${f ? `Mặt ${f}` : 'Bẫy (mọi mặt)'}</h4><div class="row">${ids
        .map(id => cardHtml(id, d.pool[id] ? (mine ? 'can' : '') : 'gone', d.pool[id] ?? 0))
        .join('')}</div></section>`;
    });
    const lists = s.players
      .map((p, i) => `<li style="--c:${this.host.color(i)}" class="${s.turn === i ? 'now' : ''}"><b>${esc(p.name)}</b> ${d.lists[i].length}/12 <span>${d.lists[i].map(c => DUEL_SKIN[c]).join('')}</span></li>`)
      .join('');
    this.draftEl.innerHTML = `
      <div class="draft-box">
        <header><h2>Chọn bài</h2><p>${mine ? `Tới lượt bạn chọn (${Math.round(WAIT.pick / 1000)} giây)` : `${this.host.name(s.turn)} đang chọn…`}</p>
          ${me >= 0 ? `<button class="btn ghost" data-auto>${this.autoDraft ? 'Tự chọn: bật' : 'Tự chọn phần còn lại'}</button>` : ''}</header>
        <ul class="draft-lists">${lists}</ul>
        <div class="draft-pool">${groups.join('')}</div>
        ${this.focus ? `<div class="draft-focus">${cardHtml(this.focus, 'big')}<div class="row">
          ${mine && d.pool[this.focus] ? '<button class="btn" data-take>Chọn lá này</button>' : ''}<button class="btn ghost" data-close>Đóng</button></div></div>` : ''}
      </div>`;
    this.draftEl.querySelectorAll<HTMLElement>('.draft-pool .dcard').forEach(el => {
      const id = el.dataset.id!;
      el.onclick = () => {
        if (matchMedia('(max-width: 760px)').matches) return (this.focus = id), this.drawDraft();
        if (mine && d.pool[id] > 0) this.host.send({ type: 'pick', card: id });
      };
    });
    this.draftEl.querySelector<HTMLButtonElement>('[data-take]')?.addEventListener('click', () => {
      const id = this.focus;
      this.focus = '';
      this.host.send({ type: 'pick', card: id });
    });
    this.draftEl.querySelector<HTMLButtonElement>('[data-close]')?.addEventListener('click', () => ((this.focus = ''), this.drawDraft()));
    this.draftEl.querySelector<HTMLButtonElement>('[data-auto]')?.addEventListener('click', () => {
      this.autoDraft = !this.autoDraft;
      this.host.refresh();
    });
  }

  // ---------- reactions ----------

  /** The prompt under the staged attack: your counters, or who is deciding. Rebuilt only when the window changes (keeps the timer running). */
  private drawReact() {
    const s = this.s!, d = s.duel!, me = this.host.me();
    const id = this.windowId();
    const mine = this.acts[0]?.type === 'react';
    const key = id && id !== this.closed && (mine || s.turn !== me) ? `${id}:${mine}` : ''; // your own window shows once its choices are live
    if (key === this.reactKey) return;
    this.reactKey = key;
    this.reactEl.innerHTML = '';
    if (!key) return;
    const p = d.pending!;
    if (!this.st) this.stage(p.by, p.picks, p.face, [], p.queue); // joined mid-window: no flight, just show it
    const opts = this.acts.filter(a => a.type === 'react' && a.card) as { type: 'react'; card: string }[];
    this.reactEl.innerHTML = mine
      ? `<p class="ask">Chặn đòn này bằng:</p>
        <div class="row">${opts.map(o => cardHtml(o.card, 'can').replace('<div class="dcard', `<div data-c="${o.card}" role="button" tabindex="0" class="dcard`)).join('')}</div>
        <button class="btn ghost" data-skip>Chịu đòn</button><div class="timer" style="--t:${WAIT.react}ms"></div>`
      : `<p class="ask">${this.host.name(s.turn)} đang chọn có phản đòn không…</p><div class="timer" style="--t:${WAIT.react}ms"></div>`;
    this.reactEl.querySelectorAll<HTMLElement>('[data-c]').forEach(el => {
      const go = () => (this.closeWindow(), this.host.send({ type: 'react', card: el.dataset.c! }));
      el.onclick = go;
      el.onkeydown = e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), go());
    });
    this.reactEl.querySelector<HTMLButtonElement>('[data-skip]')?.addEventListener('click', () => (this.closeWindow(), this.host.send({ type: 'react', card: '' })));
  }

  /** Identifies the open reaction window (whose answer, to which play); '' when none is open. */
  private windowId() {
    const s = this.s!, p = s.duel!.pending;
    return s.phase === 'react' && p ? `${s.turn}|${p.by}|${p.picks.map(x => x.card + x.t).join()}` : '';
  }

  /** The window was answered: drop the prompt and keep it closed while the answer travels. */
  private closeWindow() {
    this.closed = this.windowId();
    this.reactKey = '';
    this.reactEl.innerHTML = '';
  }

  // ---------- card flights (event playback) ----------

  /** A play is waiting on the stage (reaction window, or not launched at its targets yet). */
  get staged() {
    return !!this.st;
  }

  /** Where the hand's cards are on screen right now. Call before the hand is redrawn without them. */
  private handSpots(ids: string[]): (XY | null)[] {
    const used = new Set<Element>();
    const els = [...this.tray.querySelectorAll<HTMLElement>('.duel-hand .dcard')];
    return ids.map(id => {
      const el = els.find(x => !used.has(x) && x.dataset.id === id);
      if (!el) return null;
      used.add(el);
      return mid(el);
    });
  }

  /** A loose card over everything: a wrapper that flies, the card inside flips. */
  private ghost(id: string, w: number, at: XY) {
    const g = document.createElement('div');
    g.className = 'ghost';
    g.style.cssText = `left:${at[0]}px;top:${at[1]}px;--w:${w}px`;
    g.innerHTML = cardHtml(id);
    this.flyEl.append(g);
    return g;
  }

  private async fly(g: HTMLElement, from: XY, to: XY, ms: number, s0 = 1, s1 = 1, fade = false) {
    g.style.left = `${to[0]}px`;
    g.style.top = `${to[1]}px`;
    await g.animate(
      [{ transform: `translate(${from[0] - to[0]}px, ${from[1] - to[1]}px) scale(${s0})` }, { transform: `scale(${s1})`, opacity: fade ? 0 : 1 }],
      { duration: T(ms), easing: 'cubic-bezier(.3, .75, .3, 1)', fill: 'forwards' },
    ).finished;
  }

  /** Turn a face-down ghost face up. */
  private async flip(g: HTMLElement, id: string) {
    const card = () => g.firstElementChild as HTMLElement;
    await card().animate([{ transform: 'rotateY(0)' }, { transform: 'rotateY(90deg)' }], { duration: T(130), fill: 'forwards' }).finished;
    g.innerHTML = cardHtml(id);
    await card().animate([{ transform: 'rotateY(-90deg)' }, { transform: 'rotateY(0)' }], { duration: T(130) }).finished;
  }

  /** Expanding ring where a card lands. */
  private ring(at: XY, color: string) {
    const r = document.createElement('div');
    r.className = 'duel-ring';
    r.style.cssText = `left:${at[0]}px;top:${at[1]}px;--c:${color}`;
    this.flyEl.append(r);
    r.animate([{ transform: 'scale(.2)', opacity: 1 }, { transform: 'scale(1.6)', opacity: 0 }], { duration: T(520), easing: 'ease-out' }).finished.then(() => r.remove());
  }

  /** Board spots a pick aims at (empty for cards without a target). */
  private spotsOf(pk: Pick): Spot[] {
    const s = this.s!;
    switch (C[pk.card]?.aim ?? 'square') { // '?' = someone else's face-down trap
      case 'none': return [];
      case 'player': return [{ seat: seatOf(s, pk.t[0]) }];
      case 'square': case 'trap': return [{ abs: pk.t[0] }];
      case 'ownFoe': case 'any2': return [{ horse: pk.t[0] }, { horse: pk.t[1] }];
      default: return [{ horse: pk.t[0] }];
    }
  }

  /** Put a play on the stage: big readable cards in the middle, rings on what they aim at. */
  private stage(by: number, picks: Pick[], face: number, hit: number[], wait: number[]) {
    const me = this.host.me(), s = this.s!;
    const ids = picks.map(p => p.card);
    const legend = C[ids[0]]?.kind === 'legend';
    const trap = ids.every(id => !C[id] || C[id].kind === 'trap');
    const who = by === me ? 'Bạn' : this.host.name(by);
    const names = (ps: number[]) => ps.map(q => (q === me ? 'bạn' : this.host.name(q))).join(', ');
    const title = legend ? `${who} tung lá huyền thoại` : trap ? `${who} đặt một bẫy úp` : `${who} đánh ${ids.length > 1 ? `combo ${ids.length} lá` : 'lá'} · mặt ${face}`;
    let sub = '';
    if (hit.includes(me)) sub = wait.includes(me) ? '<b class="warn">⚔️ Bạn bị tấn công!</b> Bạn có lá Phản đúng mặt: chọn bên dưới để chặn.' : `<b class="warn">⚔️ Bạn bị tấn công!</b> Bạn không có lá Phản mặt ${face}, không chặn được.`;
    else if (legend) sub = 'Lá huyền thoại không thể bị phản.';
    else if (hit.length) sub = `Nhắm vào ${names(hit)}${wait.length ? ` · chờ ${names(wait)} phản…` : ' · không ai phản được'}`;
    this.st = { by, picks, hit };
    this.stageEl.hidden = false;
    this.stageEl.style.setProperty('--c', this.host.color(by));
    const b = this.root.querySelector('.board-slot')?.getBoundingClientRect(); // over the board, not the side rail
    if (b?.width) Object.assign(this.stageEl.style, { left: `${b.x + b.width / 2}px`, top: `${b.y + b.height * 0.45}px` });
    const room = Math.min(b?.width || innerWidth, innerWidth) - 32; // a 6-card combo still fits: cards shrink and overlap
    this.stageEl.style.setProperty('--w', `${Math.round(Math.min(200, innerWidth * 0.22, room / (ids.length * 0.84 + 0.16)))}px`);
    this.stageEl.classList.toggle('hit-me', hit.includes(me));
    this.stageEl.innerHTML = `<p class="say">${title}</p><div class="row">${ids.map(id => cardHtml(id, 'big')).join('')}</div>${sub ? `<p class="sub">${sub}</p>` : ''}`;
    this.stageEl.append(this.reactEl);
    // rings on the targets: red on enemy horses, gold on your own / squares
    this.marks.forEach(m => m.remove());
    this.marks = picks.flatMap(pk => this.spotsOf(pk)).filter(sp => !('seat' in sp)).map(sp => {
      const m = document.createElement('div');
      const foe = 'horse' in sp && s.horses[sp.horse].owner !== by;
      m.className = `duel-mark ${foe ? 'foe' : ''} ${'horse' in sp && s.horses[sp.horse].owner === me && foe ? 'me' : ''}`;
      const [x, y] = this.host.board().spot(sp);
      m.style.cssText = `left:${x}px;top:${y}px`;
      this.markEl.append(m);
      return m;
    });
  }

  private unstage() {
    this.st = undefined;
    this.stageEl.hidden = true;
    this.stageEl.classList.remove('hit-me');
    this.marks.forEach(m => m.remove());
    this.marks = [];
  }

  /** A card is played: it flies out of the hand to the stage, holds so it can be read, then (no reaction window) hits its targets. */
  async played(e: Extract<GameEvent, { t: 'play' }>) {
    const me = this.host.me();
    const from = this.handSpots(e.picks.map(p => p.card)).map(x => (e.player === me && x) || this.host.anchor(e.player)); // before the hand is redrawn
    this.stage(e.player, e.picks, e.face, e.hit, e.wait);
    const cards = [...this.stageEl.querySelectorAll<HTMLElement>('.row .dcard')];
    if (e.hit.includes(me)) this.alarm();
    await Promise.all(
      cards.map((c, i) => {
        const [x, y] = mid(c);
        return c.animate(
          [{ transform: `translate(${from[i][0] - x}px, ${from[i][1] - y}px) scale(.3) rotate(-10deg)`, opacity: 0.4 }, { transform: 'none', opacity: 1 }],
          { duration: T(460), delay: T(i * 70), easing: 'cubic-bezier(.2, 1.25, .4, 1)', fill: 'backwards' },
        ).finished;
      }),
    );
    await wait(T(e.hit.includes(me) ? 1300 : 850)); // time to read the card
    if (!e.wait.length) await this.launch();
  }

  /** Staged cards fly to what they aim at and burst there; the board then plays the effect itself. */
  async launch() {
    const st = this.st;
    if (!st) return;
    const board = this.host.board(), s = this.s!;
    const spots = st.picks.map(pk => this.spotsOf(pk));
    const fallback = spots.find(x => x.length) ?? (st.hit.length ? st.hit.map(q => ({ seat: seatOf(s, q) })) : [{ seat: seatOf(s, st.by) }]);
    const cards = [...this.stageEl.querySelectorAll<HTMLElement>('.row .dcard')];
    const ghosts = cards.map((c, i) => [this.ghost(st.picks[i].card, c.getBoundingClientRect().width, mid(c)), mid(c)] as const);
    this.unstage();
    await Promise.all(
      ghosts.map(async ([g, from], i) => {
        const to = (spots[i].length ? spots[i] : fallback).map(sp => board.spot(sp));
        await wait(T(i * 60));
        await this.fly(g, from, to[0], 420, 1, 0.22, true);
        g.remove();
        const color = C[st.picks[i].card]?.kind === 'hex' ? '#ff5d6c' : '#fae6b1';
        to.forEach(p => this.ring(p, color));
      }),
    );
  }

  /** The reacting card flies in and smashes the staged play. */
  async reacted(e: Extract<GameEvent, { t: 'react' }>) {
    const me = this.host.me();
    const from = (e.player === me && this.handSpots([e.card])[0]) || this.host.anchor(e.player);
    const st = this.st;
    if (!st) return this.cast([e.card], e.player, `${this.host.name(e.player)} phản đòn!`);
    this.closeWindow();
    const say = this.stageEl.querySelector('.say')!;
    say.innerHTML = `${e.player === me ? 'Bạn' : this.host.name(e.player)} phản bằng <b>${esc(C[e.card]?.name ?? '')}</b>!`;
    this.stageEl.querySelector('.sub')?.remove();
    const row = this.stageEl.querySelector<HTMLElement>('.row')!;
    const w = row.querySelector('.dcard')!.getBoundingClientRect().width;
    const g = this.ghost(e.card, w, mid(row));
    await this.fly(g, from, mid(row), 380, 0.35, 1.08);
    row.classList.add('broken'); // the attack cracks and greys out
    row.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(9px)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(0)' }], { duration: T(320) });
    await wait(T(750));
    // where the broken attack goes: back at the attacker (Phản Đòn), into the reactor's hand (Chiếm Đoạt), or nowhere
    const to = e.card === 'phandon' ? this.host.anchor(st.by) : e.card === 'chiemdoat' ? this.host.anchor(e.player) : null;
    const cards = [...row.querySelectorAll<HTMLElement>('.dcard')].map((c, i) => [this.ghost(st.picks[i].card, c.getBoundingClientRect().width, mid(c)), mid(c)] as const);
    cards.forEach(([gh]) => gh.classList.add('broken'));
    this.unstage();
    await Promise.all([
      this.fly(g, mid(row), mid(row), 300, 1.08, 0.9, true).then(() => g.remove()),
      ...cards.map(([gh, at]) => this.fly(gh, at, to ?? [at[0], at[1] + 40], to ? 480 : 320, 1, to ? 0.2 : 0.85, true).then(() => gh.remove())),
    ]);
  }

  /** A reaction window closed with no reaction. */
  async braced(e: Extract<GameEvent, { t: 'brace' }>) {
    if (!this.st) return;
    this.closeWindow();
    const sub = this.stageEl.querySelector('.sub') ?? this.stageEl.appendChild(Object.assign(document.createElement('p'), { className: 'sub' }));
    sub.innerHTML = `${e.player === this.host.me() ? 'Bạn' : this.host.name(e.player)} chịu đòn`;
    await wait(T(450));
  }

  /** Drawing: your card flies from the deck into the hand and turns face up; others' cards fly to their seat. */
  async drew(e: Extract<GameEvent, { t: 'draw' }>) {
    const me = this.host.me();
    if (e.player !== me) {
      const at = this.host.anchor(e.player);
      const g = this.ghost('', 46, [at[0], at[1] - 40]);
      await this.fly(g, [at[0], at[1] - 40], at, 260, 0.6, 0.9, true);
      return g.remove();
    }
    const deck = this.tray.querySelector('[data-deck]');
    const last = [...this.tray.querySelectorAll('.duel-hand .dcard')].at(-1);
    if (!deck || this.tray.hidden) return;
    const from = mid(deck);
    const r = last?.getBoundingClientRect();
    const to: XY = r ? [r.right + r.width * 0.3, r.y + r.height / 2] : mid(this.tray);
    const g = this.ghost('', r?.width ?? 92, from);
    await this.fly(g, from, to, 380, 0.4, 1);
    await this.flip(g, e.card);
    g.remove();
  }

  /** Discarding: the card drops out of your hand (others: a card back fades at their seat). */
  async discarded(e: Extract<GameEvent, { t: 'discard' }>) {
    const me = this.host.me();
    const from = (e.player === me && this.handSpots([e.card])[0]) || this.host.anchor(e.player);
    const g = this.ghost(e.card, e.player === me ? 92 : 60, from);
    await this.fly(g, from, [from[0], from[1] + 60], 380, 1, 0.7, true);
    g.remove();
  }

  /** A card changes hands (Bẫy Đoạt Hồn, Chiếm Đoạt). */
  async stole(e: Extract<GameEvent, { t: 'steal' }>) {
    const from = this.host.anchor(e.from), to = this.host.anchor(e.to);
    const g = this.ghost(e.card, 60, from);
    await this.fly(g, from, to, 420, 0.9, 0.7, true);
    g.remove();
  }

  /** A trap goes off: its card turns face up over the square so everyone can read what hit. */
  async sprung(e: Extract<GameEvent, { t: 'spring' }>) {
    const [x, y] = this.host.board().spot({ abs: e.abs });
    const w = Math.min(170, innerWidth * 0.36), h = (w * 88) / 63;
    const at: XY = [clamp(x, w / 2 + 8, innerWidth - w / 2 - 8), clamp(y - h * 0.6, h / 2 + 8, innerHeight - h / 2 - 8)];
    const g = this.ghost('', w, at);
    g.classList.add('trap');
    await this.fly(g, [x, y], at, 300, 0.2, 1);
    await this.flip(g, e.kind);
    await wait(T(950));
    await this.fly(g, at, [x, y], 300, 1, 0.2, true);
    g.remove();
  }

  /** Red pulse round the screen edge: one of your horses is being attacked. */
  private alarm() {
    const a = document.createElement('div');
    a.className = 'duel-alarm';
    this.flyEl.append(a);
    a.animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }, { opacity: 0 }], { duration: T(1600) }).finished.then(() => a.remove());
  }

  /** Big cards in the middle of the screen (a new legend). */
  async cast(ids: string[], who: number, label: string) {
    this.castEl.hidden = false;
    this.castEl.style.setProperty('--c', this.host.color(who));
    this.castEl.innerHTML = `<p>${label}</p><div class="row">${ids.map(id => cardHtml(id, 'big')).join('')}</div>`;
    this.castEl.classList.remove('go');
    void this.castEl.offsetWidth;
    this.castEl.classList.add('go');
    await wait(T(1400));
    this.castEl.hidden = true;
  }
}
