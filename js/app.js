/* FlashISO 27001 — flashcards with spaced repetition (Leitner), progress in localStorage. */
(function () {
  'use strict';

  const STORE_KEY = 'flashiso27001:v1';
  const MIN = 60 * 1000;
  const DAY = 24 * 60 * MIN;
  // Intensive schedule (few days until the deadline): wait before the next review for each
  // Leitner box (box 0 = never seen). A miss sends the card back to box 1 and makes it due now.
  const INTERVALS = { 1: 10 * MIN, 2: 60 * MIN, 3: 4 * 60 * MIN, 4: 12 * 60 * MIN, 5: DAY };
  const INTERVAL_LABELS = { 1: '10 min', 2: '1 h', 3: '4 h', 4: '12 h', 5: '1 dia' };
  const DEFAULT_DEADLINE = '2026-12-20';
  const MAX_BOX = 5;
  const MASTERED_BOX = 4;
  const FORMAT_LABELS = { qa: 'Pergunta e resposta', mc: 'Múltipla escolha', tf: 'Verdadeiro ou falso', cloze: 'Complete a lacuna' };

  const DECKS = (window.DECKS || []).slice().sort((a, b) => a.doc.localeCompare(b.doc, 'pt', { numeric: true }));
  const CARDS = [];
  const CARD_BY_ID = {};
  const DECK_BY_DOC = {};
  DECKS.forEach((d) => {
    DECK_BY_DOC[d.doc] = d;
    d.cards.forEach((c) => {
      const card = Object.assign({}, c, { doc: d.doc });
      CARDS.push(card);
      CARD_BY_ID[card.id] = card;
    });
  });

  const app = document.getElementById('app');
  const topStats = document.getElementById('topStats');

  /* ---------- Persistence ---------- */

  function defaultState() {
    return {
      cards: {},
      days: {},
      selected: DECKS.map((d) => d.doc),
      settings: { mode: 'pass', sessionSize: 30, newPerSession: 20, deadline: DEFAULT_DEADLINE, formats: { qa: true, mc: true, tf: true, cloze: true } },
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return defaultState();
      const s = JSON.parse(raw);
      const d = defaultState();
      return {
        cards: s.cards || {},
        days: s.days || {},
        selected: Array.isArray(s.selected) ? s.selected.filter((x) => DECK_BY_DOC[x]) : d.selected,
        settings: Object.assign({}, d.settings, s.settings, {
          formats: Object.assign({}, d.settings.formats, s.settings && s.settings.formats),
        }),
      };
    } catch (e) {
      return defaultState();
    }
  }

  let state = loadState();
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* storage full or disabled */ }
  }

  /* ---------- Helpers ---------- */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function daysLeft() {
    // Days left counting today, until the end of the deadline day.
    const [y, m, d] = (state.settings.deadline || DEFAULT_DEADLINE).split('-').map(Number);
    const end = new Date(y, m - 1, d);
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return Math.max(0, Math.round((end - start) / DAY) + 1);
  }
  function fmtDate(iso) {
    const [y, m, d] = iso.split('-');
    return d + '/' + m + '/' + y;
  }
  function normalize(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }
  function progressOf(id) { return state.cards[id] || { box: 0, due: 0, right: 0, wrong: 0 }; }
  function isDue(id, now) {
    const p = state.cards[id];
    return !!p && p.box > 0 && p.due <= now;
  }

  // A card counts as an error while its last graded answer was wrong.
  function isError(id) {
    const p = state.cards[id];
    return !!p && p.box > 0 && (p.lastOk === false || (p.lastOk === undefined && p.wrong > 0 && p.box === 1));
  }
  function isPass() { return state.settings.mode === 'pass'; }

  function deckStats(cards) {
    const now = Date.now();
    const s = { total: cards.length, new: 0, learning: 0, mastered: 0, due: 0, errors: 0, boxes: [0, 0, 0, 0, 0, 0] };
    cards.forEach((c) => {
      const p = progressOf(c.id);
      s.boxes[p.box]++;
      if (p.box === 0) s.new++;
      else if (p.box >= MASTERED_BOX) s.mastered++;
      else s.learning++;
      if (isDue(c.id, now)) s.due++;
      if (isError(c.id)) s.errors++;
    });
    return s;
  }

  function streak() {
    let n = 0;
    const d = new Date();
    const key = (x) => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
    if (!state.days[key(d)]) d.setDate(d.getDate() - 1); // today not studied yet: streak still alive from yesterday
    while (state.days[key(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  function renderTopStats() {
    const s = deckStats(CARDS);
    const t = state.days[today()] || { answered: 0, correct: 0 };
    topStats.innerHTML =
      (isPass() ? '<span>Erros: <b>' + s.errors + '</b></span>' : '<span>Para revisar: <b>' + s.due + '</b></span>') +
      '<span>Dominados: <b>' + s.mastered + '/' + s.total + '</b></span>' +
      '<span>Hoje: <b>' + t.answered + '</b></span>' +
      '<span>Sequência: <b>' + streak() + ' dia(s)</b></span>';
  }

  function barHtml(s) {
    if (!s.total) return '<div class="bar"></div>';
    let html = '<div class="bar" title="Novos ' + s.new + ' · Aprendendo ' + s.learning + ' · Dominados ' + s.mastered + '">';
    for (let b = 1; b <= MAX_BOX; b++) {
      if (s.boxes[b]) html += '<span style="width:' + (s.boxes[b] / s.total * 100) + '%;background:var(--box' + b + ')"></span>';
    }
    return html + '</div>';
  }

  /* ---------- Home ---------- */

  function setView(v) {
    view = v;
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
  }

  function renderHome() {
    session = null;
    setView('home');
    renderTopStats();
    if (!DECKS.length) {
      app.innerHTML = '<div class="panel empty"><h1>Nenhum baralho encontrado</h1><p class="muted">Gere o arquivo <code>data/cards.js</code> com <code>node scripts/build-data.mjs</code>.</p></div>';
      return;
    }
    const selCards = CARDS.filter((c) => state.selected.includes(c.doc));
    const all = deckStats(CARDS);
    const sel = deckStats(selCards);
    const plan = buildQueue('normal');
    const errs = buildQueue('errors');
    const t = state.days[today()] || { answered: 0, correct: 0 };
    const pass = isPass();
    const reviewDay = pass && daysLeft() <= 1;

    let html = '';
    html += '<section class="panel hero">';
    html += '<div><h1>Políticas do SGSI AvantSoft</h1>';
    html += '<div class="mode-switch" role="radiogroup" aria-label="Modo de estudo">';
    html += '<button class="' + (pass ? 'on' : '') + '" data-act="mode" data-mode="pass" role="radio" aria-checked="' + pass + '">Primeira passada</button>';
    html += '<button class="' + (!pass ? 'on' : '') + '" data-act="mode" data-mode="intensive" role="radio" aria-checked="' + !pass + '">Intensivo</button>';
    html += '</div>';
    html += '<p class="lead">' + DECKS.length + ' documentos · ' + all.total + ' cartões. ' + (pass
      ? 'Primeira passada: só cartões novos, sem revisões, para ver todos uma vez. No último dia, revise só os que você errou.'
      : 'Intensivo: errou, o cartão volta na hora; acertou, volta em 10 min, 1 h, 4 h, 12 h e 1 dia.') + '</p>';
    html += '<div class="summary-grid">';
    html += pass ? stat(all.errors, 'erros para revisar') : stat(all.due, 'para revisar agora');
    html += stat(all.new, 'nunca vistos');
    html += stat(all.mastered, 'dominados');
    html += stat(t.answered ? Math.round(t.correct / t.answered * 100) + '%' : '–', 'acertos hoje (' + t.answered + ')');
    html += '</div>';
    html += goalHtml(all, t);
    html += '</div>';
    html += '<div class="hero-actions">';
    const errBtn = (primary) => '<button class="btn' + (primary ? ' btn-primary' : '') + '" data-act="errors">Revisar erros (' + errs.length + ')</button>';
    if (pass && reviewDay && errs.length) html += errBtn(true);
    if (plan.length) {
      html += '<button class="btn' + (pass && reviewDay && errs.length ? '' : ' btn-primary') + '" data-act="study">' + (pass ? 'Ver novos' : 'Estudar') + ' (' + plan.length + ' cartões)</button>';
    }
    if (pass && !reviewDay && errs.length) html += errBtn(!plan.length);
    if (!plan.length && !(pass && errs.length)) {
      html += '<button class="btn btn-primary" data-act="extra">Revisão extra</button>';
      html += '<div class="notice">' + (pass ? 'Você já viu todos os cartões selecionados e não há erros pendentes.' : 'Nada pendente nos baralhos selecionados. Volte mais tarde ou faça uma revisão extra.') + '</div>';
    }
    html += '<span class="muted" style="font-size:13px;text-align:center">' + state.selected.length + ' de ' + DECKS.length + ' baralhos selecionados · ' + sel.total + ' cartões</span>';
    html += '</div></section>';

    html += '<div class="toolbar"><h2>Baralhos</h2><div class="right">';
    html += '<button class="btn btn-sm btn-ghost" data-act="all">Selecionar todos</button>';
    html += '<button class="btn btn-sm btn-ghost" data-act="none">Limpar seleção</button>';
    html += '</div></div>';

    html += '<div class="deck-list">';
    DECKS.forEach((d) => {
      const s = deckStats(d.cards.map((c) => CARD_BY_ID[c.id]));
      const on = state.selected.includes(d.doc);
      html += '<div class="panel deck' + (on ? ' selected' : '') + '" data-doc="' + esc(d.doc) + '">';
      html += '<div class="deck-head"><input type="checkbox" ' + (on ? 'checked' : '') + ' tabindex="-1" aria-label="Selecionar ' + esc(d.doc) + '">';
      html += '<div><div class="deck-code">' + esc(d.doc) + (d.version ? ' · v' + esc(d.version) : '') + '</div>';
      html += '<div class="deck-title">' + esc(d.title) + '</div></div></div>';
      html += barHtml(s);
      html += '<div class="deck-meta"><span>' + s.total + ' cartões · ' + s.mastered + ' dominados</span><span>' + (s.due ? '<b>' + s.due + ' p/ revisar</b>' : s.new + ' novos') + '</span></div>';
      html += '</div>';
    });
    html += '</div>';

    html += '<div class="legend">';
    html += '<span><i style="background:var(--box0)"></i>Novo</span>';
    for (let b = 1; b <= MAX_BOX; b++) html += '<span><i style="background:var(--box' + b + ')"></i>Caixa ' + b + ' (' + INTERVAL_LABELS[b] + ')</span>';
    html += '</div>';

    const st = state.settings;
    html += '<h2>Configurações</h2><div class="panel settings">';
    html += '<label>Cartões por sessão <select data-set="sessionSize">' + [10, 20, 30, 50, 100].map((n) => '<option' + (n === st.sessionSize ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label>';
    if (!isPass()) html += '<label>Novos por sessão <select data-set="newPerSession">' + [5, 10, 20, 30, 50, 100].map((n) => '<option' + (n === st.newPerSession ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label>';
    html += '<label>Prazo <input type="date" data-deadline value="' + esc(st.deadline || DEFAULT_DEADLINE) + '"></label>';
    Object.keys(FORMAT_LABELS).forEach((f) => {
      html += '<label><input type="checkbox" data-format="' + f + '"' + (st.formats[f] ? ' checked' : '') + '> ' + FORMAT_LABELS[f] + '</label>';
    });
    html += '</div>';

    html += '<h2>Progresso</h2><div class="panel settings"><span class="muted" style="font-size:14px">O progresso fica salvo só neste navegador. Exporte para levar a outro computador.</span><div class="toolbar"><div class="left">';
    html += '<button class="btn btn-sm" data-act="export">Exportar</button>';
    html += '<label class="btn btn-sm" style="cursor:pointer">Importar<input type="file" accept="application/json" data-act="import" hidden></label>';
    html += '<button class="btn btn-sm btn-bad" data-act="reset">Zerar progresso</button>';
    html += '</div></div></div>';

    app.innerHTML = html;
  }

  function goalHtml(all, t) {
    if (isPass()) return passGoalHtml(all, t);
    const left = daysLeft();
    const deadline = fmtDate(state.settings.deadline || DEFAULT_DEADLINE);
    const seenToday = t.fresh || 0;
    if (!all.new) return '<div class="goal">Todos os ' + all.total + ' cartões já foram vistos. Agora é revisar até zerar os pendentes.</div>';
    if (!left) return '<div class="goal">O prazo (' + deadline + ') já passou. Ainda faltam <b>' + all.new + '</b> cartões nunca vistos.</div>';
    // Cards still unseen at the start of today, spread over the days left.
    const perDay = Math.ceil((all.new + seenToday) / left);
    const todo = Math.max(0, perDay - seenToday);
    return '<div class="goal">Meta até <b>' + deadline + '</b> (' + left + (left === 1 ? ' dia' : ' dias') + ', contando hoje): ver os <b>' + all.new + '</b> cartões restantes. ' +
      (todo ? 'Hoje faltam <b>' + todo + '</b> novos (' + seenToday + ' de ' + perDay + ' feitos).' : 'Meta de novos de hoje cumprida (' + seenToday + '). Agora, revise os pendentes.') +
      '</div>';
  }

  function passGoalHtml(all, t) {
    const left = daysLeft();
    const iso = state.settings.deadline || DEFAULT_DEADLINE;
    const deadline = fmtDate(iso);
    const seenToday = t.fresh || 0;
    if (!left) return '<div class="goal">O prazo (' + deadline + ') já passou. Faltam <b>' + all.new + '</b> cartões nunca vistos e <b>' + all.errors + '</b> erros.</div>';
    if (left === 1) {
      return '<div class="goal">Hoje (' + deadline + ') é o dia de revisar os erros: <b>' + all.errors + '</b> cartões.' +
        (all.new ? ' Ainda há <b>' + all.new + '</b> nunca vistos; veja-os depois dos erros, se der tempo.' : '') + '</div>';
    }
    // New cards go until the day before the deadline; the deadline day is for reviewing errors.
    const newDays = left - 1;
    const [y, m, d] = iso.split('-').map(Number);
    const eve = new Date(y, m - 1, d - 1);
    const eveStr = String(eve.getDate()).padStart(2, '0') + '/' + String(eve.getMonth() + 1).padStart(2, '0');
    if (!all.new) return '<div class="goal">Você já viu todos os ' + all.total + ' cartões. Revise os <b>' + all.errors + '</b> erros até ' + deadline + '.</div>';
    const perDay = Math.ceil((all.new + seenToday) / newDays);
    const todo = Math.max(0, perDay - seenToday);
    return '<div class="goal">Ver os <b>' + all.new + '</b> cartões restantes até <b>' + eveStr + '</b> e revisar os erros em <b>' + deadline + '</b>. ' +
      (todo ? 'Hoje faltam <b>' + todo + '</b> novos (' + seenToday + ' de ' + perDay + ' feitos).' : 'Meta de hoje cumprida (' + seenToday + ' novos).') +
      '</div>';
  }

  function stat(n, label) {
    return '<div class="stat"><div class="stat-num">' + n + '</div><div class="stat-label">' + esc(label) + '</div></div>';
  }

  /* ---------- Session ---------- */

  let session = null;
  let view = 'home';

  function buildQueue(kind) {
    const now = Date.now();
    const pool = CARDS.filter((c) => state.selected.includes(c.doc));
    const size = state.settings.sessionSize;
    if (kind === 'errors') return shuffle(pool.filter((c) => isError(c.id))).slice(0, size).map((c) => c.id);
    if (kind === 'extra') {
      // Weakest cards first, random among equals.
      return shuffle(pool).sort((a, b) => progressOf(a.id).box - progressOf(b.id).box).slice(0, size).map((c) => c.id);
    }
    const pass = isPass();
    // First pass: new cards only, no scheduled reviews.
    const due = pass ? [] : pool.filter((c) => isDue(c.id, now)).sort((a, b) => progressOf(a.id).due - progressOf(b.id).due);
    const fresh = pool.filter((c) => progressOf(c.id).box === 0);
    const picked = due.slice(0, size);
    const room = pass ? size : Math.min(size - picked.length, state.settings.newPerSession);
    // New cards: keep document order inside each deck but interleave decks.
    const byDeck = {};
    fresh.forEach((c) => { (byDeck[c.doc] = byDeck[c.doc] || []).push(c); });
    const lanes = shuffle(Object.values(byDeck));
    const newOnes = [];
    while (newOnes.length < room && lanes.some((l) => l.length)) {
      lanes.forEach((l) => { if (l.length && newOnes.length < room) newOnes.push(l.shift()); });
    }
    return shuffle(picked.concat(newOnes)).map((c) => c.id);
  }

  function startSession(kind) {
    const queue = buildQueue(kind);
    if (!queue.length) { renderHome(); return; }
    session = { kind, queue, pos: 0, total: queue.length, answered: 0, correct: 0, missed: [], firstSeen: {}, requeued: {}, current: null };
    nextCard();
  }

  function availableFormats(card) {
    const f = state.settings.formats;
    const out = [];
    if (f.qa) out.push('qa');
    if (f.mc && Array.isArray(card.choices) && card.choices.length >= 3) out.push('mc');
    if (f.tf && card.tf && typeof card.tf.s === 'string') out.push('tf');
    if (f.cloze && card.cloze && card.cloze.text && card.cloze.text.includes('___')) out.push('cloze');
    return out.length ? out : ['qa'];
  }

  function nextCard() {
    if (session.pos >= session.queue.length) { renderDone(); return; }
    const card = CARD_BY_ID[session.queue[session.pos]];
    let formats = availableFormats(card);
    if (session.current && session.current.id === card.id && formats.length > 1) {
      formats = formats.filter((f) => f !== session.current.format);
    } else if (session.lastFormat && formats.length > 1 && Math.random() < 0.5) {
      // Nudge variety: avoid repeating the previous format half of the time.
      formats = formats.filter((f) => f !== session.lastFormat);
    }
    const prev = session.formatsUsed && session.formatsUsed[card.id];
    if (prev && formats.length > 1) formats = formats.filter((f) => f !== prev);
    const format = formats[Math.floor(Math.random() * formats.length)];
    session.formatsUsed = session.formatsUsed || {};
    session.formatsUsed[card.id] = format;
    session.lastFormat = format;
    session.current = { id: card.id, format, answered: false, revealed: false };
    if (format === 'mc') session.current.options = shuffle([card.a].concat(card.choices.slice(0, 3)));
    renderCard();
  }

  function cardHeader(card, format) {
    const d = DECK_BY_DOC[card.doc];
    const p = progressOf(card.id);
    return '<div class="card-tags">' +
      '<span class="tag tag-accent">' + esc(card.doc) + '</span>' +
      '<span class="tag">' + esc(d.title) + '</span>' +
      '<span class="tag">' + FORMAT_LABELS[format] + '</span>' +
      '<span class="tag tag-box">' + (p.box ? 'Caixa ' + p.box : 'Novo') + '</span>' +
      '</div>';
  }

  function sourceHtml(card) {
    const d = DECK_BY_DOC[card.doc];
    return '<div class="source">' +
      '<div class="source-ref">' + esc(card.doc) + ' – ' + esc(d.title) + '</div>' +
      '<div class="source-loc">§ ' + esc(card.section) + ' · Página ' + esc(card.page) + '</div>' +
      (card.quote ? '<blockquote>“' + esc(card.quote) + '”</blockquote>' : '') +
      '<div class="source-file">Arquivo: ' + esc(d.file || '') + '</div>' +
      '</div>';
  }

  function renderCard() {
    const cur = session.current;
    const card = CARD_BY_ID[cur.id];
    const pct = session.pos / session.queue.length * 100;
    let html = '<div class="study-top">';
    html += '<button class="btn btn-sm btn-ghost" data-act="home">← Sair</button>';
    html += '<div class="progress"><span style="width:' + pct + '%"></span></div>';
    html += '<span class="progress-label">' + (session.pos + 1) + ' / ' + session.queue.length + '</span>';
    html += '</div>';

    html += '<article class="panel card">' + cardHeader(card, cur.format);

    if (cur.format === 'qa') {
      html += '<p class="card-q">' + esc(card.q) + '</p>';
      if (!cur.revealed) {
        html += '<p class="card-hint">Responda mentalmente e depois confira.</p>';
        html += '<div class="actions"><button class="btn btn-primary" data-act="reveal">Mostrar resposta <span class="kbd">Espaço</span></button></div>';
      } else if (!cur.answered) {
        html += feedbackHtml(card, null);
        html += '<div class="actions">';
        html += '<button class="btn btn-bad" data-act="rate" data-ok="0">Errei <span class="kbd">1</span></button>';
        html += '<button class="btn btn-good" data-act="rate" data-ok="1">Acertei <span class="kbd">2</span></button>';
        html += '</div>';
      }
    } else if (cur.format === 'mc') {
      html += '<p class="card-q">' + esc(card.q) + '</p><div class="choices">';
      cur.options.forEach((opt, i) => {
        let cls = 'choice';
        if (cur.answered) {
          if (opt === card.a) cls += ' correct';
          else if (i === cur.pick) cls += ' wrong';
        }
        html += '<button class="' + cls + '" data-act="pick" data-i="' + i + '"' + (cur.answered ? ' disabled' : '') + '><span class="n">' + (i + 1) + '</span><span>' + esc(opt) + '</span></button>';
      });
      html += '</div>';
    } else if (cur.format === 'tf') {
      html += '<p class="card-hint">Esta afirmação está de acordo com a política?</p>';
      html += '<p class="card-q">' + esc(card.tf.s) + '</p><div class="tf">';
      [[true, 'Verdadeiro', 'V'], [false, 'Falso', 'F']].forEach(([v, label, k]) => {
        let cls = 'choice';
        if (cur.answered) {
          if (v === card.tf.v) cls += ' correct';
          else if (v === cur.pick) cls += ' wrong';
        }
        html += '<button class="' + cls + '" data-act="tf" data-v="' + v + '"' + (cur.answered ? ' disabled' : '') + '>' + label + ' <span class="kbd">' + k + '</span></button>';
      });
      html += '</div>';
    } else if (cur.format === 'cloze') {
      const parts = card.cloze.text.split('___');
      html += '<p class="card-hint">Complete a lacuna.</p>';
      html += '<p class="card-q">' + esc(parts[0]) + '<span class="blank">' + (cur.answered ? esc(card.cloze.a) : '') + '</span>' + esc(parts.slice(1).join('___')) + '</p>';
      if (!cur.answered) {
        html += '<form class="cloze-input" data-act="cloze"><input type="text" autocomplete="off" placeholder="Sua resposta" aria-label="Sua resposta"><button class="btn btn-primary" type="submit">Conferir</button></form>';
        html += '<div class="actions"><button class="btn btn-ghost" data-act="cloze-skip">Não sei</button></div>';
      }
    }

    if (cur.answered) {
      html += feedbackHtml(card, cur.ok);
      html += '<div class="actions">';
      if (cur.format === 'cloze' && !cur.ok && cur.typed) {
        html += '<button class="btn btn-ghost" data-act="override">Contar como certo (digitei diferente)</button>';
      }
      html += '<button class="btn btn-primary" data-act="next">Próximo <span class="kbd">Enter</span></button></div>';
    }
    html += '</article>';
    app.innerHTML = html;

    const input = app.querySelector('.cloze-input input');
    if (input) input.focus();
    const nextBtn = app.querySelector('[data-act="next"]');
    if (nextBtn) nextBtn.focus();
  }

  function feedbackHtml(card, ok) {
    let html = '<div class="feedback' + (ok === true ? ' ok' : ok === false ? ' ko' : '') + '">';
    if (ok !== null) html += '<div class="feedback-title">' + (ok ? 'Correto!' : 'Não foi dessa vez') + '</div>';
    const cur = session.current;
    if (cur.format === 'cloze' && cur.typed && !ok) html += '<div class="muted">Você escreveu: “' + esc(cur.typed) + '”</div>';
    if (cur.format !== 'qa' && cur.format !== 'mc') html += '<div class="muted">' + esc(card.q) + '</div>';
    html += '<div class="answer"><b>Resposta:</b> ' + esc(card.a) + '</div>';
    html += sourceHtml(card);
    return html + '</div>';
  }

  function grade(ok) {
    const cur = session.current;
    if (cur.answered) return;
    cur.answered = true;
    cur.ok = ok;
    cur.first = applyResult(cur.id, ok);
    renderCard();
  }

  function applyResult(id, ok) {
    const firstTime = !session.firstSeen[id];
    session.firstSeen[id] = true;
    // Daily stats count every answer.
    const t = state.days[today()] || { answered: 0, correct: 0 };
    t.answered++;
    if (ok) t.correct++;
    state.days[today()] = t;

    if (firstTime) {
      session.answered++;
      if (ok) session.correct++;
      const p = Object.assign({ box: 0, due: 0, right: 0, wrong: 0 }, state.cards[id]);
      if (!p.right && !p.wrong) t.fresh = (t.fresh || 0) + 1;
      if (ok) {
        p.right++;
        p.box = Math.min(MAX_BOX, p.box + 1);
        p.due = Date.now() + INTERVALS[p.box];
      } else {
        p.wrong++;
        p.box = 1;
        p.due = Date.now();
      }
      p.last = Date.now();
      p.lastOk = ok;
      state.cards[id] = p;
      if (!ok) session.missed.push(id);
    }
    const wasFirst = firstTime;
    // In the first pass a miss is only recorded (for the error review), not repeated now.
    const repeatNow = !(isPass() && session.kind === 'normal');
    if (!ok && repeatNow && !session.requeued[id]) {
      // See it again later in this same session, in another format.
      session.requeued[id] = true;
      const at = Math.min(session.queue.length, session.pos + 4);
      session.queue.splice(at, 0, id);
    }
    save();
    return wasFirst;
  }

  function overrideCloze() {
    const cur = session.current;
    const id = cur.id;
    // Undo the wrong grading of this attempt.
    const t = state.days[today()];
    if (t) t.correct++;
    const p = state.cards[id];
    if (cur.first && p) {
      session.missed = session.missed.filter((x) => x !== id);
      session.correct++;
      p.wrong = Math.max(0, p.wrong - 1);
      p.right++;
      p.lastOk = true;
      p.box = Math.min(MAX_BOX, (p.prevBox || 0) + 1);
      p.due = Date.now() + INTERVALS[p.box];
    }
    if (session.requeued[id]) {
      const idx = session.queue.indexOf(id, session.pos + 1);
      if (idx > -1) session.queue.splice(idx, 1);
      delete session.requeued[id];
    }
    cur.ok = true;
    save();
    renderCard();
  }

  function checkCloze(value) {
    const card = CARD_BY_ID[session.current.id];
    const typed = value.trim();
    if (!typed) return;
    session.current.typed = typed;
    const a = normalize(card.cloze.a);
    const b = normalize(typed);
    let ok = a === b;
    if (!ok) {
      const da = a.replace(/[^0-9]/g, '');
      const db = b.replace(/[^0-9]/g, '');
      if (da && da === db) ok = true; // "12" == "doze (12)"
    }
    if (!ok && b.length >= 4 && a.includes(b) && b.length >= a.length * 0.6) ok = true;
    // Remember the box before grading so an override can restore it.
    const p = state.cards[card.id];
    if (p) p.prevBox = p.box; else state.cards[card.id] = { box: 0, due: 0, right: 0, wrong: 0, prevBox: 0 };
    grade(ok);
  }

  function renderDone() {
    const pct = session.answered ? Math.round(session.correct / session.answered * 100) : 0;
    let html = '<section class="panel done">';
    html += '<div class="big">' + pct + '%</div>';
    html += '<h1>Sessão concluída</h1>';
    html += '<p class="lead">' + session.correct + ' de ' + session.answered + ' cartões certos na primeira tentativa.</p>';
    html += '<div class="actions" style="justify-content:center">';
    html += '<button class="btn" data-act="home">Voltar ao início</button>';
    const moreNew = buildQueue('normal').length;
    const moreErr = buildQueue('errors').length;
    if (moreNew) html += '<button class="btn btn-primary" data-act="study">Mais uma sessão</button>';
    if (moreErr && (isPass() || session.kind === 'errors')) html += '<button class="btn' + (moreNew ? '' : ' btn-primary') + '" data-act="errors">Revisar erros (' + moreErr + ')</button>';
    if (!moreNew && !(moreErr && (isPass() || session.kind === 'errors'))) html += '<button class="btn btn-primary" data-act="extra">Revisão extra</button>';
    html += '</div>';
    if (session.missed.length) {
      html += '<div class="missed"><h2>Para reforçar</h2>';
      session.missed.forEach((id) => {
        const c = CARD_BY_ID[id];
        html += '<div><div><b>' + esc(c.q) + '</b></div><div>' + esc(c.a) + '</div>' + sourceHtml(c) + '</div>';
      });
      html += '</div>';
    }
    html += '</section>';
    session = null;
    app.innerHTML = html;
    renderTopStats();
  }

  /* ---------- Cola da auditoria ---------- */

  const COLA = window.COLA || null;
  let colaFlash = null;

  function colaDeck() {
    if (!COLA) return [];
    return COLA.items.map((it) => Object.assign({ dev: false }, it))
      .concat((COLA.dev || []).map((it) => Object.assign({ dev: true }, it)));
  }

  function refsHtml(item) {
    const refs = (item.refs || []).map((id) => CARD_BY_ID[id]).filter(Boolean);
    let html = '';
    if (refs.length) {
      html += '<details class="refs"><summary>Base na política (' + refs.length + ')</summary>';
      refs.forEach((c) => {
        const d = DECK_BY_DOC[c.doc];
        html += '<div class="ref"><div class="source-ref">' + esc(c.doc) + ' – ' + esc(d.title) + '</div>' +
          '<div class="source-loc">§ ' + esc(c.section) + ' · Página ' + esc(c.page) + '</div>' +
          '<blockquote>“' + esc(c.quote) + '”</blockquote></div>';
      });
      html += '</details>';
    }
    if (item.nota) html += '<div class="cola-nota"><b>Atenção:</b> ' + esc(item.nota) + '</div>';
    return html;
  }

  function renderCola() {
    session = null;
    setView('cola');
    renderTopStats();
    if (!COLA) { app.innerHTML = '<div class="panel empty"><h1>Cola não encontrada</h1></div>'; return; }
    if (!colaFlash) colaFlash = { order: colaDeck().map((_, i) => i), pos: 0, open: false };
    const deck = colaDeck();
    let html = '<section class="panel cola-intro">';
    html += '<h1>' + esc(COLA.title) + '</h1>';
    html += '<p class="lead">' + esc(COLA.intro) + '</p>';
    html += '<h2>Como responder</h2><ul class="cola-how">' + COLA.how.map((h) => '<li>' + esc(h) + '</li>').join('') + '</ul>';
    html += '</section>';

    html += '<h2>Treinar as perguntas</h2><div id="colaFlash"></div>';

    html += '<h2>O que ele costuma perguntar</h2><ol class="cola-list">';
    COLA.items.forEach((it) => {
      html += '<li class="panel cola-item"><div class="cola-q">' + esc(it.q) + '</div><div class="cola-a">' + esc(it.a) + '</div>' + refsHtml(it) + '</li>';
    });
    html += '</ol>';
    if (COLA.dev && COLA.dev.length) {
      html += '<h2>Pra quem é dev</h2><ul class="cola-list cola-dev">';
      COLA.dev.forEach((it) => {
        html += '<li class="panel cola-item"><div class="cola-q">' + esc(it.q) + '</div><div class="cola-a">' + esc(it.a) + '</div>' + refsHtml(it) + '</li>';
      });
      html += '</ul>';
    }
    if (COLA.outro) html += '<p class="cola-outro">' + esc(COLA.outro) + '</p>';
    html += '<p class="muted" style="font-size:13px">Fonte: cola da auditoria, preparada pela gestão do SGSI. Os trechos em “Base na política” vêm dos PDFs.</p>';
    app.innerHTML = html;
    renderColaFlash(deck);
  }

  function renderColaFlash(deck) {
    deck = deck || colaDeck();
    const box = document.getElementById('colaFlash');
    if (!box) return;
    const f = colaFlash;
    const it = deck[f.order[f.pos]];
    let html = '<article class="panel card cola-card">';
    html += '<div class="card-tags"><span class="tag tag-accent">Fonte: cola da auditoria</span>' + (it.dev ? '<span class="tag">Dev</span>' : '') +
      '<span class="tag tag-box">' + (f.pos + 1) + ' / ' + deck.length + '</span></div>';
    html += '<p class="card-q">' + esc(it.q) + '</p>';
    if (!f.open) {
      html += '<p class="card-hint">Responda em voz alta, como se fosse para o auditor, e depois confira.</p>';
      html += '<div class="actions"><button class="btn btn-primary" data-act="cola-flip">Mostrar resposta <span class="kbd">Espaço</span></button></div>';
    } else {
      html += '<div class="feedback"><div class="answer">' + esc(it.a) + '</div>' + refsHtml(it) + '</div>';
    }
    html += '<div class="actions">';
    html += '<button class="btn btn-ghost" data-act="cola-prev"' + (f.pos === 0 ? ' disabled' : '') + '>← Anterior</button>';
    html += '<button class="btn btn-ghost" data-act="cola-shuffle">Embaralhar</button>';
    html += '<button class="btn' + (f.open ? ' btn-primary' : '') + '" data-act="cola-next"' + (f.pos === deck.length - 1 ? ' disabled' : '') + '>Próxima →</button>';
    html += '</div></article>';
    box.innerHTML = html;
  }

  function colaMove(delta) {
    const n = colaDeck().length;
    const pos = colaFlash.pos + delta;
    if (pos < 0 || pos >= n) return;
    colaFlash.pos = pos;
    colaFlash.open = false;
    renderColaFlash();
  }

  /* ---------- Events ---------- */

  app.addEventListener('click', (e) => {
    const deck = e.target.closest('.deck');
    if (deck) {
      const doc = deck.dataset.doc;
      state.selected = state.selected.includes(doc) ? state.selected.filter((x) => x !== doc) : state.selected.concat(doc);
      save();
      renderHome();
      return;
    }
    const el = e.target.closest('[data-act]');
    if (!el || el.tagName === 'FORM' || el.tagName === 'INPUT') return;
    const act = el.dataset.act;
    if (act === 'study') startSession('normal');
    else if (act === 'extra') startSession('extra');
    else if (act === 'errors') startSession('errors');
    else if (act === 'cola-flip') { colaFlash.open = true; renderColaFlash(); }
    else if (act === 'cola-next') colaMove(1);
    else if (act === 'cola-prev') colaMove(-1);
    else if (act === 'cola-shuffle') { colaFlash = { order: shuffle(colaDeck().map((_, i) => i)), pos: 0, open: false }; renderColaFlash(); }
    else if (act === 'mode') { state.settings.mode = el.dataset.mode; save(); renderHome(); }
    else if (act === 'home') renderHome();
    else if (act === 'all') { state.selected = DECKS.map((d) => d.doc); save(); renderHome(); }
    else if (act === 'none') { state.selected = []; save(); renderHome(); }
    else if (act === 'reveal') { session.current.revealed = true; renderCard(); }
    else if (act === 'rate') grade(el.dataset.ok === '1');
    else if (act === 'pick') {
      const i = Number(el.dataset.i);
      session.current.pick = i;
      grade(session.current.options[i] === CARD_BY_ID[session.current.id].a);
    } else if (act === 'tf') {
      const v = el.dataset.v === 'true';
      session.current.pick = v;
      grade(v === CARD_BY_ID[session.current.id].tf.v);
    } else if (act === 'cloze-skip') { session.current.typed = ''; grade(false); }
    else if (act === 'override') overrideCloze();
    else if (act === 'next') { session.pos++; nextCard(); }
    else if (act === 'export') exportProgress();
    else if (act === 'reset') {
      if (confirm('Zerar todo o progresso salvo neste navegador? Isso não pode ser desfeito.')) {
        const keep = state.settings;
        state = defaultState();
        state.settings = keep;
        save();
        renderHome();
      }
    }
  });

  app.addEventListener('submit', (e) => {
    const form = e.target.closest('form[data-act="cloze"]');
    if (!form) return;
    e.preventDefault();
    checkCloze(form.querySelector('input').value);
  });

  app.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.deadline !== undefined) {
      if (t.value) { state.settings.deadline = t.value; save(); renderHome(); }
    } else if (t.dataset.set) {
      state.settings[t.dataset.set] = Number(t.value);
      save();
      renderHome();
    } else if (t.dataset.format) {
      state.settings.formats[t.dataset.format] = t.checked;
      save();
    } else if (t.dataset.act === 'import' && t.files && t.files[0]) {
      importProgress(t.files[0]);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (view === 'cola' && colaFlash && !(e.target.tagName === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey)) {
      const k = e.key;
      if ((k === ' ' || k === 'Enter') && !colaFlash.open && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'SUMMARY') { e.preventDefault(); colaFlash.open = true; renderColaFlash(); }
      else if (k === 'ArrowRight') colaMove(1);
      else if (k === 'ArrowLeft') colaMove(-1);
      return;
    }
    if (!session || !session.current) return;
    if (e.target.tagName === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey) return;
    const cur = session.current;
    const k = e.key.toLowerCase();
    if (cur.answered) {
      if (k === 'enter' || k === ' ') { e.preventDefault(); session.pos++; nextCard(); }
      return;
    }
    if (cur.format === 'qa') {
      if (!cur.revealed && (k === ' ' || k === 'enter')) { e.preventDefault(); cur.revealed = true; renderCard(); }
      else if (cur.revealed && (k === '1' || k === '2')) grade(k === '2');
    } else if (cur.format === 'mc' && /^[1-4]$/.test(k)) {
      const i = Number(k) - 1;
      if (cur.options[i] !== undefined) { cur.pick = i; grade(cur.options[i] === CARD_BY_ID[cur.id].a); }
    } else if (cur.format === 'tf' && (k === 'v' || k === 'f')) {
      cur.pick = k === 'v';
      grade(cur.pick === CARD_BY_ID[cur.id].tf.v);
    }
  });

  document.getElementById('homeBtn').addEventListener('click', () => renderHome());
  document.querySelectorAll('.nav-btn').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.view === 'cola') renderCola(); else renderHome();
  }));

  function exportProgress() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'flashiso27001-progresso-' + today() + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function importProgress(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const s = JSON.parse(reader.result);
        if (!s || typeof s.cards !== 'object') throw new Error('formato inválido');
        localStorage.setItem(STORE_KEY, JSON.stringify(s));
        state = loadState();
        renderHome();
        alert('Progresso importado.');
      } catch (err) {
        alert('Não foi possível importar: ' + err.message);
      }
    };
    reader.readAsText(file);
  }

  if (location.hash === '#cola') renderCola(); else renderHome();
})();
