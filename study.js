/* study.js — the study centre
   #/today                      check-in, today's tasks, Ebbinghaus review nodes, stage plan, today's French egg
   #/study                      continue the unfinished group, or start the next new group
   #/study/new/<book>/<n>       a new group of 10 words from one leçon
   #/study/review               words whose review is due (Ebbinghaus nodes: day 0, 1, 2, 4, 7, 15, 30)

   One group of words, six ways to study it. The mode can be switched at any moment: the progress belongs to the
   group (nh:grp), not to the mode. A word counts as mastered after 2 right answers in any mode (1 for a review). */
(function () {
  'use strict';
  let NH = null;
  const NODES = [0, 1, 2, 4, 7, 15, 30];          // days after the first learning day
  const NODE_LABEL = ['当天', '第 1 天', '第 2 天', '第 4 天', '第 7 天', '第 15 天', '第 30 天'];
  const NODE_EN = ['Same day', 'Day 1', 'Day 2', 'Day 4', 'Day 7', 'Day 15', 'Day 30'];
  const GROUP = 10;
  const ART = /^(un|une|le|la|l'|les|des|se|s')\s*/i;
  const eh = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- the plan: themes and difficulty, in order ---------- */
  const STAGES = [
    { id: 's1', zh: '日常寒暄', en: 'Greetings & everyday talk', fr: 'Salutations et présentations',
      dz: '问候、自我介绍、家人和街区。先能开口，再谈别的。', de: 'Say hello, introduce yourself, talk about family and neighbourhood.', l: [['nlf', 100], ['nlf', 101], ['nlf', 102]] },
    { id: 's2', zh: '衣食住行', en: 'Food, clothes, home & getting around', fr: 'La vie quotidienne',
      dz: '吃饭买菜、城市交通、衣服颜色、住处家具。', de: 'Eating and shopping, the city and transport, clothes, the home.', l: [['nlf', 103], ['nlf', 104], ['nlf', 105], ['nlf', 107]] },
    { id: 's3', zh: '身体、假期与工作学习', en: 'Body, holidays, work & study', fr: 'Corps, vacances, travail',
      dz: '外貌性格、健康运动、假期、工作和学习。A1 的最后一段。', de: 'Looks and character, health, holidays, work and study: the last stretch of A1.', l: [['nlf', 106], ['nlf', 108], ['nlf', 109], ['nlf', 110]] },
    { id: 's4', zh: '社会与文化（A2）', en: 'Society & culture (A2)', fr: 'Société et culture',
      dz: '文化爱好、回忆、科技、媒体、旅行、求职、自然。', de: 'Culture, memories, technology, media, travel, jobs, nature.', book: 'nlf-a2' },
    { id: 's5', zh: '观点表达（B1/B2）', en: 'Expressing opinions (B1/B2)', fr: 'Exprimer son opinion',
      dz: '情感、社会、艺术、法语世界和习语：能表达看法、讨论话题。', de: 'Feelings, society, arts, the francophone world and idioms: giving views and discussing topics.', book: 'nlf-b' },
  ];

  /* ---------- Ebbinghaus store ---------- */
  const shift = (ds, n) => { const d = new Date(ds + 'T12:00'); d.setDate(d.getDate() + n); return NH.dayStr(d); };
  const EBB = {
    all() { return NH.store.get('ebb', {}); },
    save(db) { NH.store.set('ebb', db); },
    // a word enters the schedule the day it is mastered: first review the same day, then day 1, 2, 4, 7, 15, 30
    add(id) {
      const db = this.all(); if (db[id]) return;
      const t = NH.dayStr();
      db[id] = { learned: t, anchor: t, stage: 0, due: t, last: t, lapses: 0, hist: [] };
      this.save(db);
    },
    review(id, ok) {
      const db = this.all(), e = db[id]; if (!e) return;
      const t = NH.dayStr();
      e.hist = [...(e.hist || []).slice(-11), { d: t, s: e.stage, ok: ok ? 1 : 0 }];
      e.last = t;
      if (ok) {
        e.stage++;
        if (e.stage >= NODES.length) { e.stage = NODES.length; e.due = ''; e.done = t; }   // crossed the day-30 node
        else { const due = shift(e.anchor, NODES[e.stage]); e.due = due > t ? due : shift(t, 1); }
      } else {
        e.lapses = (e.lapses || 0) + 1; e.stage = 1; e.anchor = t; e.due = shift(t, 1); delete e.done;   // forgotten: back to day 1
      }
      this.save(db);
    },
    due() { const t = NH.dayStr(); return Object.entries(this.all()).filter(([id, e]) => !e.done && e.due && e.due <= t && item(id)).map(([id, e]) => ({ id, ...e })); },
  };

  /* ---------- words ---------- */
  const cache = new Map();
  const wid = (b, n, fr) => `${b}|${n}|${fr}`;
  function item(id) {
    if (cache.has(id)) return cache.get(id);
    const [book, n, ...r] = id.split('|'), fr = r.join('|');
    const b = NH.findBook(book), f = b && NH.findLecon(b, +n), v = f && f.lecon.vocab.find(x => x.fr === fr);
    const it = v ? { id, book, n: +n, v, lecon: f.lecon } : null;
    cache.set(id, it); return it;
  }
  function stageLecons(s) {
    if (s.l) return s.l;
    const b = NH.findBook(s.book); return b ? b.units.flatMap(u => u.lecons.map(l => [s.book, l.n])) : [];
  }
  const planLecons = () => STAGES.flatMap(s => stageLecons(s).map(([b, n]) => ({ s, book: b, n })));
  function leconInfo(book, n) { const b = NH.findBook(book), f = b && NH.findLecon(b, n); return f ? { b, u: f.unit, l: f.lecon } : null; }
  const leconName = (book, n) => { const i = leconInfo(book, n); if (!i) return ''; return NH.L() === 'en' ? (i.l.en || i.l.title) : `${i.l.title} · ${i.l.zh}`; };
  function unlearned(book, n) {
    const i = leconInfo(book, n); if (!i) return [];
    const db = EBB.all(), m = NH.MASTER.get(book, n), seen = new Set();
    return i.l.vocab.filter(v => { const id = wid(book, n, v.fr); if (db[id] || seen.has(v.fr)) return false; seen.add(v.fr); return true; })
      .sort((a, b) => (m.w[a.fr] ? 1 : 0) - (m.w[b.fr] ? 1 : 0));   // words already written right in Dictation come last
  }
  const nextLecon = () => planLecons().find(x => unlearned(x.book, x.n).length);
  function newGroup(book, n) {
    const ws = unlearned(book, n).slice(0, GROUP);
    if (!ws.length) return null;
    return { kind: 'new', book, n, ids: ws.map(v => wid(book, n, v.fr)), pts: {}, md: {}, miss: {}, cleared: {}, mode: 'f2z', cur: null, created: NH.dayStr() };
  }
  function reviewGroup() {
    const due = EBB.due().sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : b.stage - a.stage)).slice(0, GROUP);
    if (!due.length) return null;
    return { kind: 'review', ids: due.map(e => e.id), pts: {}, md: {}, miss: {}, cleared: {}, mode: 'f2z', cur: null, created: NH.dayStr() };
  }
  const loadGroup = () => { const g = NH.store.get('grp', null); return g && g.ids && g.ids.some(i => !g.cleared[i] && item(i)) ? g : null; };
  const saveGroup = g => NH.store.set('grp', g, true);

  /* ---------- the day ---------- */
  function stats() {
    const t = NH.dayStr(), db = EBB.all(), ent = Object.entries(db);
    const learned = ent.filter(([, e]) => e.learned === t).length;
    const reviewed = ent.reduce((n, [, e]) => n + (e.hist || []).filter(h => h.d === t).length, 0);
    const due = EBB.due();
    const byStage = NODES.map((_, k) => ent.filter(([, e]) => !e.done && e.stage === k).length);
    const mastered = ent.filter(([, e]) => e.done).length;
    const target = NH.store.get('dailyNew', GROUP);
    const total = target + due.length + reviewed, done = Math.min(learned, target) + reviewed;
    return { learned, reviewed, due: due.length, dueList: due, byStage, mastered, all: ent.length, target, pct: total ? Math.min(1, done / total) : 0, xp: NH.XP.today().xp, goal: NH.XP.goal(), streak: NH.XP.streak() };
  }

  /* ---------- today's egg ---------- */
  const dayNo = ds => { const [y, m, d] = ds.split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, d) / 864e5); };
  const eggOf = ds => { const E = window.EGGS || []; return E.length ? E[dayNo(ds) % E.length] : null; };
  const EGG_KIND = { expr: ['地道表达', 'Idiom'], slang: ['口语缩略 · 热词', 'Slang & texting'], culture: ['文化冷知识', 'Culture'] };
  const tt = (zh, en) => NH.L() === 'en' ? eh(en || zh) : NH.L() === 'zhen' && en ? `${eh(zh)}<small class="en-gloss" lang="en">${eh(en)}</small>` : eh(zh);
  function eggHTML(e, label) {
    if (!e) return '';
    const k = EGG_KIND[e.k] || EGG_KIND.expr, say = e.fr.replace(/\s*[·\/].*$/, '');
    return `<article class="st-egg">
      <div class="st-egg-tag"><span>${NH.bi(k[0], k[1])}</span>${label ? `<span class="st-egg-d">${label}</span>` : ''}</div>
      <p class="st-egg-fr" lang="fr">${e.ns ? '' : `${NH.playBtn(e.k === 'culture' ? e.fr : say)} ${NH.slowBtn(e.k === 'culture' ? e.fr : say)} `}<b>${eh(e.fr)}</b></p>
      <p class="st-egg-zh">${tt(e.zh, e.en)}</p>
      <p class="st-egg-note">${tt(e.nz, e.ne)}</p>
      ${e.ex ? `<p class="st-egg-ex" lang="fr">${NH.playBtn(e.ex[0])} ${eh(e.ex[0])} ${e.r ? NH.regTag(e.r) : ''}<small>${eh(NH.L() === 'en' ? e.ex[2] : e.ex[1])}</small></p>` : ''}
    </article>`;
  }
  function newsHTML() {
    const N = window.EGG_NEWS || [], t = NH.dayStr();
    const cur = N.filter(b => b.w <= t).sort((a, b) => (a.w < b.w ? 1 : -1))[0];
    if (!cur || t > shift(cur.w, 20)) return '';
    const old = t >= shift(cur.w, 7);
    return `<section class="st-sec"><div class="st-sec-h"><h2>${NH.bi('本周时事短句', 'This week in the news')}</h2><span>${old ? NH.bi('上周的', 'Last week') : ''} ${tt(cur.topic[0], cur.topic[1])}</span></div>
      <div class="st-news">${cur.items.map(x => `<p><span class="st-news-fr" lang="fr">${NH.playBtn(x.fr)} ${NH.slowBtn(x.fr)} <b>${eh(x.fr)}</b></span><span>${tt(x.zh, x.en)}</span>${x.note ? `<small>${tt(x.note[0], x.note[1])}</small>` : ''}</p>`).join('')}</div></section>`;
  }

  /* ---------- the study centre page ---------- */
  function viewToday() {
    const bi = NH.bi, main = NH.main, s = stats(), t = NH.dayStr(), g = loadGroup();
    document.title = bi('今日学习', 'Today') + bi(' · 你好法语', ' · Hello French');
    const next = nextLecon(), log = NH.XP.log(), goal = NH.XP.goal();
    const week = Array.from({ length: 7 }, (_, k) => { const d = shift(t, k - 6), x = (log[d] || {}).xp || 0; return { d, x, st: x >= goal ? 'full' : x > 0 ? 'part' : '' }; });
    const dow = ['日', '一', '二', '三', '四', '五', '六'], dowEn = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
    const C = 2 * Math.PI * 44;
    const checked = s.xp >= s.goal;
    const msg = checked ? bi(`今天已经打卡。连续 ${s.streak} 天，继续保持。`, `Checked in today. ${s.streak}-day streak, keep it up.`)
      : s.learned + s.reviewed > 0 ? bi(`已经开始了：再拿 ${s.goal - s.xp} 分就打卡成功。`, `Good start: ${s.goal - s.xp} more points to check in.`)
      : s.streak ? bi(`连续 ${s.streak} 天了，今天也别断。`, `${s.streak} days in a row. Keep it going today.`)
      : bi('从 10 个词开始，今天就是第一天。', 'Start with 10 words. Today is day one.');
    const stagePct = st => { const ls = stageLecons(st); let a = 0, b = 0, db = EBB.all(); ls.forEach(([bk, n]) => { const i = leconInfo(bk, n); if (!i) return; i.l.vocab.forEach(v => { b++; if (db[wid(bk, n, v.fr)]) a++; }); }); return { a, b }; };
    let curStage = next ? next.s.id : null;
    main.innerHTML = `
      <p class="kicker" lang="fr">Aujourd'hui · ${t}</p>
      <h1 class="st-h1">${bi('今日学习', 'Today')}</h1>
      <section class="st-hero">
        <div class="st-streak"><b>${s.streak}</b><span>${bi('连续打卡（天）', 'Day streak')}</span>
          <div class="st-week">${week.map(w => { const dd = new Date(w.d + 'T12:00').getDay(); return `<i class="${w.st} ${w.d === t ? 'today' : ''}" title="${w.d} · ${w.x}"><em>${NH.L() === 'en' ? dowEn[dd] : dow[dd]}</em></i>`; }).join('')}</div>
        </div>
        <div class="st-ring"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44" class="bg"/><circle cx="50" cy="50" r="44" class="fg" stroke-dasharray="${C * s.pct} ${C}" transform="rotate(-90 50 50)"/></svg>
          <div><b>${Math.round(s.pct * 100)}%</b><span>${bi('今日任务', 'Today')}</span></div></div>
        <div class="st-nums">
          <p><b>${s.learned}</b><span>${bi('今日已学', 'Learned today')}</span></p>
          <p><b>${s.due}</b><span>${bi('待复习', 'To review')}</span></p>
          <p><b>${s.xp}<small>/${s.goal}</small></b><span>${bi('今日积分', 'Points')}</span></p>
        </div>
        <p class="st-msg">${msg}</p>
        <div class="st-bar big"><i style="width:${Math.round(s.pct * 100)}%"></i></div>
        <div class="st-cta">
          ${g ? `<a class="btn" href="#/study">${bi('继续上次的一组', 'Continue the last group')} (${g.ids.filter(i => g.cleared[i]).length}/${g.ids.length})</a>` : ''}
          ${s.due && !(g && g.kind === 'review') ? `<a class="btn ${g ? 'ghost' : ''}" href="#/study/review">${bi(`复习到期的词 · ${Math.min(s.due, GROUP)}`, `Review due words · ${Math.min(s.due, GROUP)}`)}</a>` : ''}
          ${next && !(g && g.kind === 'new') ? `<a class="btn ${g || s.due ? 'ghost' : ''}" href="#/study/new/${next.book}/${next.n}">${bi('学新词：下一组', 'Learn new words: next group')} · <span lang="fr">${eh(next.s ? leconName(next.book, next.n) : '')}</span></a>` : ''}
          ${!g && !s.due && !next ? `<span class="notice">${bi('所有词都学过了，之后只剩复习。', 'Every word has been learned. Only reviews are left.')}</span>` : ''}
        </div>
      </section>

      <section class="st-sec"><div class="st-sec-h"><h2>${bi('艾宾浩斯复习节点', 'Review schedule (Ebbinghaus)')}</h2><span>${bi('学会的词按 当天 · 1 · 2 · 4 · 7 · 15 · 30 天回来复习', 'Learned words come back on day 0, 1, 2, 4, 7, 15 and 30')}</span></div>
        <div class="st-nodes">${NODES.map((d, k) => { const dueN = s.dueList.filter(e => e.stage === k).length; return `<div class="st-node ${dueN ? 'due' : ''}"><em>${bi(NODE_LABEL[k], NODE_EN[k])}</em><b>${s.byStage[k]}</b><small>${dueN ? bi(`${dueN} 个到期`, `${dueN} due`) : bi('个词', 'words')}</small></div>`; }).join('')}
          <div class="st-node done"><em>${bi('已掌握', 'Mastered')}</em><b>${s.mastered}</b><small>${bi('过了第 30 天', 'past day 30')}</small></div></div>
        <p class="st-note">${bi('复习答对：进入下一个节点；一次没错才算数。忘了：回到第 1 天重新来。', 'A right answer moves the word to the next node. A mistake sends it back to day 1.')}</p>
      </section>

      <section class="st-sec"><div class="st-sec-h"><h2>${bi('今日法语彩蛋', 'Today\'s French egg')}</h2><span>${bi('每天一个：地道表达、口语缩略、文化冷知识', 'One a day: idioms, slang and culture')}</span></div>
        <div id="st-egg">${eggHTML(eggOf(t))}</div>
        <div class="toolbar"><button class="btn ghost small" id="st-egg-more">${bi('再看一个', 'Another one')}</button></div>
      </section>
      ${newsHTML()}

      <section class="st-sec"><div class="st-sec-h"><h2>${bi('学习计划', 'Study plan')}</h2><span>${bi('按主题和难度，一阶段一阶段地走', 'Stage by stage, by theme and difficulty')}</span></div>
        <div class="st-plan">${STAGES.map((st, k) => {
          const p = stagePct(st), cur = st.id === curStage;
          return `<article class="st-stage ${cur ? 'cur' : ''} ${p.a && p.a === p.b ? 'done' : ''}">
            <header><span class="st-no">${k + 1}</span><div><h3>${bi(st.zh, st.en)} <small lang="fr">${eh(st.fr)}</small></h3><p>${bi(st.dz, st.de)}</p></div>
              <span class="st-cnt">${p.a}/${p.b}</span></header>
            <div class="st-bar"><i style="width:${p.b ? p.a / p.b * 100 : 0}%"></i></div>
            <ul class="st-units">${stageLecons(st).map(([bk, n]) => { const i = leconInfo(bk, n); if (!i) return ''; const db = EBB.all(), a = i.l.vocab.filter(v => db[wid(bk, n, v.fr)]).length, b = i.l.vocab.length;
              return `<li><span class="st-uname"><span lang="fr">${eh(i.l.title)}</span><small>${eh(NH.L() === 'en' ? (i.l.en || '') : (i.l.zh || ''))}</small></span><span class="st-ucnt">${a}/${b}</span>
                ${a < b ? `<a class="btn ghost small" href="#/study/new/${bk}/${n}">${bi('学一组', 'Study')}</a>` : `<span class="st-ok">✓</span>`}</li>`; }).join('')}</ul>
          </article>`; }).join('')}</div>
      </section>`;
    let shown = dayNo(t);
    $('#st-egg-more').onclick = () => { const E = window.EGGS || []; if (!E.length) return; shown = (shown + 1) % E.length; $('#st-egg').innerHTML = eggHTML(E[shown % E.length]); };
    function $(sel) { return main.querySelector(sel); }
  }

  /* ---------- a study session ---------- */
  const MODES = [
    ['f2z', '看法语选中文', 'French → meaning'],
    ['z2f', '看中文写法语', 'Meaning → French'],
    ['listen', '听音选词', 'Listen & pick'],
    ['cloze', '例句填空', 'Fill the gap'],
    ['cover', '遮挡释义', 'Cover & recall'],
    ['flip', '翻转闪卡', 'Flashcards'],
  ];
  const poolCache = {};
  function bookVocab(book) {
    if (poolCache[book]) return poolCache[book];
    const b = NH.findBook(book); const out = [];
    if (b) for (const u of b.units) for (const l of u.lecons) for (const v of l.vocab) out.push({ v, n: l.n });
    return poolCache[book] = out;
  }
  // wrong answers that look like the right one: same leçon and the same kind of word first
  function distractors(it, key, k = 3) {
    const all = bookVocab(it.book), seen = new Set([key(it.v)]), out = [];
    const rank = x => (x.n === it.n ? 0 : 2) + (x.v.pos === it.v.pos ? 0 : 1);
    for (const x of NH.shuffle(all).sort((a, b) => rank(a) - rank(b))) {
      const t = key(x.v); if (!t || seen.has(t)) continue; seen.add(t); out.push(x.v); if (out.length === k) break;
    }
    return out;
  }
  const meanText = v => NH.Gt(v);
  const deepOf = fr => (window.DEEP && DEEP[fr]) || (window.DEEP_EN && DEEP_EN[fr]) || null;
  const exTr = v => v.ex ? (NH.L() === 'en' ? v.ex[2] : v.ex[1]) : '';
  const genderWord = pos => { const g = NH.gender(pos); return g === 'm' ? NH.bi('阳性', 'masculine') : g === 'f' ? NH.bi('阴性', 'feminine') : ''; };

  function clozeOf(it) {
    const v = it.v; if (!v.ex || !v.ex[0]) return null;
    const s = v.ex[0], reEsc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), cands = new Set();
    for (const a of NH.forms(v.fr).accept) {
      const c = a.replace(/\s*\(.*?\)\s*/g, ' ').replace(ART, '').replace(/[?!.,]+$/, '').trim();
      if (c.length > 1) cands.add(c);
    }
    const hit = (c, tail) => {
      const m = s.match(new RegExp(`(^|[^\\p{L}])(${reEsc(c)}${tail})(?![\\p{L}])`, 'iu'));
      if (!m) return null;
      const i = m.index + m[1].length; return { a: s.slice(i, i + m[2].length), pre: s.slice(0, i), post: s.slice(i + m[2].length) };
    };
    for (const c of [...cands].sort((a, b) => b.length - a.length)) { const r = hit(c, '(?:e|es|s|x)?'); if (r) return r; }
    if (/^v/.test(v.pos)) for (const c of cands) {
      const stem = c.replace(/(er|ir|re)$/i, ''); if (stem.length < 3) continue;
      const r = hit(stem, '\\p{L}*'); if (r) return r;
    }
    return null;
  }

  function checkTyped(it, typed) {
    const v = it.v, acc = NH.forms(v.fr).accept, t = NH.norm(typed);
    if (!t) return { kind: 'empty' };
    const accN = acc.map(NH.norm);
    if (accN.includes(t)) return { ok: true };
    if (accN.map(NH.strip).includes(NH.strip(t))) return NH.settings.lenient ? { ok: true } : { ok: false, kind: 'accent' };
    const core = s => NH.strip(NH.norm(s)).replace(ART, '').trim();
    if (new Set(acc.map(core)).has(core(typed))) return { ok: false, kind: ART.test(t) ? 'gender' : 'article' };
    return { ok: false, kind: 'bad' };
  }

  let teardown = null;
  function session(g) {
    const bi = NH.bi, main = NH.main, ids = g.ids.filter(i => item(i));
    const need = g.kind === 'new' ? 2 : 1;
    let mode = g.mode || 'f2z', cur = g.cur && ids.includes(g.cur) ? g.cur : null, last = null, answered = false, flipped = false, dir = NH.store.get('stdir', 'fr2zh');
    const left = () => ids.filter(i => !g.cleared[i]);
    const save = () => { g.mode = mode; g.cur = cur; saveGroup(g); };
    const pick = () => {
      const rest = left(); if (!rest.length) return null;
      const pool = rest.length > 1 ? rest.filter(i => i !== last) : rest;
      const min = Math.min(...pool.map(i => g.pts[i] || 0));
      return NH.shuffle(pool.filter(i => (g.pts[i] || 0) === min))[0];
    };
    function settle(i) {
      if (g.kind === 'new') { EBB.add(i); NH.XP.gain(3, bi('新掌握一个词', 'New word mastered')); }
      else { EBB.review(i, !g.miss[i]); NH.XP.gain(2, bi('复习通过', 'Review passed')); }
    }
    // an answer in any mode adds to the same progress
    function credit(i, ok, how) {
      answered = true;
      if (!g.cleared[i]) {
        g.md[i] = g.md[i] || {};
        if (ok) { g.pts[i] = Math.min(3, (g.pts[i] || 0) + 1); if (!g.md[i][how]) { g.md[i][how] = 1; NH.XP.gain(1, bi('学习', 'Study')); } }
        else { g.pts[i] = Math.max(0, (g.pts[i] || 0) - 1); g.miss[i] = (g.miss[i] || 0) + 1; }
        if (ok && g.pts[i] >= need) { g.cleared[i] = 1; settle(i); }
      }
      save(); paintTop();
    }
    const dots = i => Array.from({ length: need }, (_, k) => (k < (g.pts[i] || 0) ? '●' : '○')).join('');
    const topHTML = () => {
      const done = ids.filter(i => g.cleared[i]).length;
      return `<div class="st-bar"><i style="width:${ids.length ? done / ids.length * 100 : 0}%"></i></div>
        <p class="st-sub">${bi(`本组 ${ids.length} 个词，已掌握 ${done} 个`, `${done} of ${ids.length} words mastered`)} · ${g.kind === 'new' ? bi('每个词在任何模式里答对 2 次就算掌握', 'A word is mastered after 2 right answers, in any mode') : bi('答对 1 次过关；一次没错就进入下一个复习节点', 'One right answer clears it; no mistakes moves it to the next node')}</p>
        <div class="st-chips">${ids.map(i => { const it = item(i); return `<button class="st-chip ${g.cleared[i] ? 'on' : ''} ${i === cur ? 'cur' : ''}" data-id="${eh(i)}"><span lang="fr">${eh(it.v.fr)}</span><i>${dots(i)}</i></button>`; }).join('')}</div>`;
    };
    function paintTop() { const el = main.querySelector('#st-top'); if (el) { el.innerHTML = topHTML(); bindChips(); } }
    function bindChips() {
      main.querySelectorAll('.st-chip').forEach(b => b.onclick = () => { cur = b.dataset.id; answered = false; flipped = false; save(); paintTop(); card(); });
    }
    function frow(it, big) {
      const say = NH.forms(it.v.fr).say;
      return `<div class="st-fr${NH.gx(it.v.pos)}" lang="fr">${NH.playBtn(say, 'big')} ${NH.slowBtn(say, 'big')} ${NH.artHint(it.v)}<b>${NH.frHTML(it.v.fr)}</b></div>`;
    }
    const posLine = it => `<div class="st-pos"><span class="pos ${NH.gender(it.v.pos) ? 'g-' + NH.gender(it.v.pos) : ''}">${eh(it.v.pos)}</span>${it.v.g ? ' · ' + eh(NH.tr(it.v.g)) : ''}</div>`;
    function detail(it) {
      const v = it.v, d = deepOf(v.fr), x = window.DEEPX && DEEPX[v.fr], say = NH.forms(v.fr).say;
      return `<div class="st-detail">
        <div class="st-mean">${NH.MEAN(v)}</div>
        ${d && d.ipa ? `<p class="st-ipa" lang="fr">${eh(d.ipa)} ${NH.playBtn(say)} ${NH.slowBtn(say)}</p>` : ''}
        ${x && x.fd ? `<p class="st-fd" lang="fr">${eh(x.fd)}</p>` : ''}
        ${v.ex ? `<p class="st-ex" lang="fr">${NH.playBtn(v.ex[0])} ${eh(v.ex[0])}${x && x.rg && x.rg[0] ? ' ' + NH.regTag(x.rg[0]) : ''}<small>${eh(exTr(v))}</small></p>` : ''}
        ${NH.tipBox(NH.wordTip(it.n, v))}
        ${NH.hasDeep(v.fr) ? `<button class="deep-btn" data-deep="${eh(v.fr)}">${bi('看详解', 'In-depth card')}</button>` : ''}
      </div>`;
    }
    const nextBtn = () => `<div class="st-next"><button class="btn" id="st-next">${bi('下一个', 'Next')} <kbd>Enter</kbd></button></div>`;
    function after(box, it, ok, msg) {
      box.querySelector('.st-fb') && (box.querySelector('.st-fb').innerHTML = `<p class="st-res ${ok ? 'ok' : 'bad'}">${ok ? '✓' : '✗'} ${msg || (ok ? bi('答对了', 'Correct') : bi('再看一眼', 'Look again'))}</p>${detail(it)}${nextBtn()}`);
      const nb = box.querySelector('#st-next'); if (nb) nb.onclick = go;
    }
    function go() {
      last = cur; answered = false; flipped = false;
      cur = pick();
      if (!cur) return finish();
      save(); paintTop(); card();
    }
    function rateRow() {
      return `<div class="st-rate" id="st-rate" hidden>${[[0, '忘了', 'Forgot', 'r0'], [1, '模糊', 'Hazy', 'r1'], [2, '记得', 'Got it', 'r2']].map(([r, zh, en, c]) => `<button class="btn ${c}" data-r="${r}"><b>${bi(zh, en)}</b><kbd>${r + 1}</kbd></button>`).join('')}</div>`;
    }
    function rated(r, it, how) {
      if (r === 2) { credit(it.id, true, how); go(); }
      else if (r === 0) { credit(it.id, false, how); go(); }
      else { last = cur; answered = false; flipped = false; const rest = left().filter(i => i !== cur); cur = rest.length ? NH.shuffle(rest)[0] : cur; save(); paintTop(); card(); }
    }

    /* --- the six modes --- */
    const R = {
      f2z(box, it) {
        const opts = NH.shuffle([it.v, ...distractors(it, meanText)]);
        box.innerHTML = `${frow(it)}${posLine(it)}<p class="st-q">${bi('它是什么意思？', 'What does it mean?')}</p>
          <div class="st-opts">${opts.map((o, k) => `<button class="st-opt" data-k="${k}"><kbd>${k + 1}</kbd><span>${eh(meanText(o))}</span></button>`).join('')}</div><div class="st-fb"></div>`;
        const click = k => {
          if (answered) return; const ok = opts[k] === it.v;
          box.querySelectorAll('.st-opt').forEach((b, j) => { b.disabled = true; b.classList.toggle('ok', opts[j] === it.v); if (j === k && !ok) b.classList.add('bad'); });
          credit(it.id, ok, 'f2z'); after(box, it, ok);
        };
        box.querySelectorAll('.st-opt').forEach(b => b.onclick = () => click(+b.dataset.k));
        box._key = e => { if (/^[1-4]$/.test(e.key) && +e.key <= opts.length) { e.preventDefault(); click(+e.key - 1); } };
        setTimeout(() => NH.TTS.say(NH.forms(it.v.fr).say), 120);
      },
      z2f(box, it) {
        box.innerHTML = `<div class="st-prompt"><div class="st-mean big">${NH.MEAN(it.v)}</div>${posLine(it)}</div>
          <p class="st-q">${bi('写出法语。名词要连冠词一起写（un / une / le / la / l\'），这样才能检查阴阳性。', 'Write the French. Include the article (un / une / le / la / l\') so the gender gets checked.')}</p>
          <div class="st-input"><input id="st-in" lang="fr" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${bi('在这里写法语…', 'Write in French…')}"><button class="btn" id="st-ok">${bi('检查', 'Check')}</button></div>
          <div class="toolbar"><button class="btn ghost small" id="st-give">${bi('不会，看答案', 'I don\'t know')}</button></div><div class="st-fb"></div>`;
        const inp = box.querySelector('#st-in');
        const finish1 = (ok, kind) => {
          inp.disabled = true; box.querySelector('#st-ok').disabled = true; box.querySelector('#st-give').hidden = true;
          const g1 = genderWord(it.v.pos), ans = NH.forms(it.v.fr).accept[0];
          const msgs = {
            article: bi('单词对了，但名词要连冠词一起写，并想清楚阴阳性。', 'Right word, but write the article too and think about its gender.'),
            gender: bi('单词对了，阴阳性错了。', 'Right word, wrong gender.'),
            accent: bi('差一个重音符号。', 'Check the accent.'), bad: bi('不对。', 'Not quite.'), give: bi('没关系，看一遍答案。', 'No problem, here is the answer.'),
          };
          const m = ok ? bi('答对了，包括阴阳性。', 'Correct, gender included.') : `${msgs[kind] || msgs.bad} <b lang="fr">${eh(ans)}</b>${g1 ? ` <small>(${g1})</small>` : ''}`;
          credit(it.id, ok, 'z2f'); after(box, it, ok, m); NH.TTS.say(NH.forms(it.v.fr).say);
        };
        const submit = () => { const r = checkTyped(it, inp.value); if (r.kind === 'empty') return; finish1(!!r.ok, r.kind); };
        box.querySelector('#st-ok').onclick = submit;
        box.querySelector('#st-give').onclick = () => finish1(false, 'give');
        inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (answered) go(); else submit(); } };
        setTimeout(() => inp.focus(), 50);
      },
      listen(box, it) {
        const say = NH.forms(it.v.fr).say, label = v => v.fr, opts = NH.shuffle([it.v, ...distractors(it, label)]);
        box.innerHTML = `<div class="st-listen">${NH.playBtn(say, 'huge')}${NH.slowBtn(say, 'big')}</div><p class="st-q">${bi('听一听，是哪个词？', 'Listen. Which word is it?')}</p>
          <div class="st-opts fr">${opts.map((o, k) => `<button class="st-opt" data-k="${k}"><kbd>${k + 1}</kbd><span lang="fr">${eh(label(o))}</span></button>`).join('')}</div><div class="st-fb"></div>`;
        const click = k => {
          if (answered) return; const ok = opts[k] === it.v;
          box.querySelectorAll('.st-opt').forEach((b, j) => { b.disabled = true; b.classList.toggle('ok', opts[j] === it.v); if (j === k && !ok) b.classList.add('bad'); });
          credit(it.id, ok, 'listen'); after(box, it, ok);
        };
        box.querySelectorAll('.st-opt').forEach(b => b.onclick = () => click(+b.dataset.k));
        box._key = e => { if (/^[1-4]$/.test(e.key) && +e.key <= opts.length) { e.preventDefault(); click(+e.key - 1); } else if (e.key === ' ') { e.preventDefault(); NH.TTS.say(say); } };
        setTimeout(() => NH.TTS.say(say), 150);
      },
      cloze(box, it) {
        const c = clozeOf(it);
        if (!c) { R.f2z(box, it); box.insertAdjacentHTML('afterbegin', `<p class="st-tiny">${bi('这个词的例句没法挖空，换成选意思。', 'No gap can be made from this word\'s example, so here is a meaning question.')}</p>`); return; }
        const v = it.v, x = window.DEEPX && DEEPX[v.fr];
        box.innerHTML = `<p class="st-cloze" lang="fr">${eh(c.pre)}<span class="st-gap" id="st-gap">${'_'.repeat(Math.max(3, c.a.length))}</span>${eh(c.post)}</p>
          <p class="st-ctr">${eh(exTr(v))}</p>
          <div class="st-input"><input id="st-in" lang="fr" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${bi('填上缺的词（按句子里的形式写）', 'Fill the gap (as it appears in the sentence)')}"><button class="btn" id="st-ok">${bi('检查', 'Check')}</button></div>
          <div class="toolbar"><button class="btn ghost small" id="st-hint">${bi('提示', 'Hint')}</button><button class="btn ghost small" id="st-give">${bi('不会，看答案', 'I don\'t know')}</button></div>
          <p class="st-hint" id="st-hintbox" hidden></p><div class="st-fb"></div>`;
        const inp = box.querySelector('#st-in'), gap = box.querySelector('#st-gap');
        box.querySelector('#st-hint').onclick = () => {
          const hb = box.querySelector('#st-hintbox'); hb.hidden = false;
          hb.innerHTML = `${bi('提示：', 'Hint: ')}<b lang="fr">${eh(c.a[0])}${'·'.repeat(Math.max(0, c.a.length - 1))}</b> · ${NH.MEAN(v)}${x && x.fd ? `<br><span lang="fr">${eh(x.fd)}</span>` : ''}`;
        };
        const done = (ok, give) => {
          inp.disabled = true; box.querySelector('#st-ok').disabled = true; box.querySelector('#st-give').hidden = true; box.querySelector('#st-hint').hidden = true;
          gap.textContent = c.a; gap.classList.add(ok ? 'ok' : 'bad');
          credit(it.id, ok, 'cloze'); after(box, it, ok, ok ? bi('答对了', 'Correct') : give ? bi('没关系，看一遍答案。', 'No problem, here is the answer.') : bi('再看一眼：', 'Look again: ') + `<b lang="fr">${eh(c.a)}</b>`);
          NH.TTS.say(v.ex[0]);
        };
        const submit = () => {
          const t = NH.norm(inp.value); if (!t) return;
          const a = NH.norm(c.a), ok = t === a || (NH.settings.lenient && NH.strip(t) === NH.strip(a));
          done(ok, false);
        };
        box.querySelector('#st-ok').onclick = submit;
        box.querySelector('#st-give').onclick = () => done(false, true);
        inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (answered) go(); else submit(); } };
        setTimeout(() => inp.focus(), 50);
      },
      cover(box, it) {
        box.innerHTML = `${frow(it)}${posLine(it)}
          <button class="st-mask" id="st-mask"><span>${bi('先想一想它的意思，再点这里揭开', 'Recall the meaning first, then tap to uncover')}</span></button>
          <div class="st-fb"><div id="st-back" hidden>${detail(it)}</div></div>${rateRow()}`;
        const reveal = () => { if (flipped) return; flipped = true; box.querySelector('#st-mask').hidden = true; box.querySelector('#st-back').hidden = false; box.querySelector('#st-rate').hidden = false; };
        box.querySelector('#st-mask').onclick = reveal;
        box.querySelectorAll('[data-r]').forEach(b => b.onclick = () => rated(+b.dataset.r, it, 'cover'));
        box._key = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); reveal(); } else if (flipped && /^[1-3]$/.test(e.key)) { e.preventDefault(); rated(+e.key - 1, it, 'cover'); } };
        setTimeout(() => NH.TTS.say(NH.forms(it.v.fr).say), 120);
      },
      flip(box, it) {
        const front = dir === 'fr2zh' ? `${frow(it)}${posLine(it)}` : `<div class="st-mean big">${NH.MEAN(it.v)}</div>${posLine(it)}`;
        const back = (dir === 'fr2zh' ? '' : `${frow(it)}`) + detail(it);
        box.innerHTML = `<div class="st-dir">${[['fr2zh', '法语 → 中文', 'French → meaning'], ['zh2fr', '中文 → 法语', 'Meaning → French']].map(([k, zh, en]) => `<button class="mode" data-d="${k}" aria-pressed="${dir === k}">${bi(zh, en)}</button>`).join('')}</div>
          <div class="st-flip ${flipped ? 'on' : ''}" id="st-flipc" tabindex="0"><div class="st-flip-in"><div class="st-face front">${front}<p class="st-tiny">${bi('点一下翻面', 'Tap to flip')}</p></div><div class="st-face back st-fb">${back}</div></div></div>${rateRow()}`;
        const reveal = () => { if (flipped) return; flipped = true; box.querySelector('#st-flipc').classList.add('on'); box.querySelector('#st-rate').hidden = false; if (dir === 'zh2fr') NH.TTS.say(NH.forms(it.v.fr).say); };
        box.querySelector('#st-flipc').onclick = e => { if (!e.target.closest('button')) reveal(); };
        box.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { dir = b.dataset.d; NH.store.set('stdir', dir); flipped = false; card(); });
        box.querySelectorAll('[data-r]').forEach(b => b.onclick = () => rated(+b.dataset.r, it, 'flip'));
        box._key = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); reveal(); } else if (flipped && /^[1-3]$/.test(e.key)) { e.preventDefault(); rated(+e.key - 1, it, 'flip'); } };
        if (dir === 'fr2zh') setTimeout(() => NH.TTS.say(NH.forms(it.v.fr).say), 120);
      },
    };
    function card() {
      const box = main.querySelector('#st-card'); if (!box) return;
      if (!cur) cur = pick();
      if (!cur) return finish();
      const it = item(cur); box._key = null; answered = false;
      R[mode](box, it);
      main.querySelectorAll('.st-modes .mode').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    }
    function finish() {
      NH.store.set('grp', null, true);
      TTSstop();
      const n = ids.length, clean = ids.filter(i => !g.miss[i]).length, isNew = g.kind === 'new';
      const praise = [bi('太棒了！', 'Bravo!'), bi('又前进了一步。', 'Another step forward.'), bi('做得很好，继续保持。', 'Well done. Keep it up.')][n % 3];
      main.innerHTML = `<section class="st-done"><p class="kicker" lang="fr">Bravo !</p><h1>${praise}</h1>
        <p class="st-big">${isNew ? bi(`这一组 ${n} 个新词都掌握了。`, `All ${n} new words are mastered.`) : bi(`${n} 个到期的词复习完了。`, `${n} due words reviewed.`)}</p>
        <p>${bi(`一次就对：${clean} 个 · 反复后答对：${n - clean} 个`, `Right first time: ${clean} · After some tries: ${n - clean}`)}</p>
        <p class="st-note">${isNew ? bi('它们已经排进复习：今天晚些时候复习一次，然后是第 1、2、4、7、15、30 天。', 'They are scheduled now: once more later today, then day 1, 2, 4, 7, 15 and 30.')
          : bi('答对的词进入了下一个复习节点，答错的回到了第 1 天。', 'Words you got right moved to the next node; mistakes went back to day 1.')}</p>
        <div class="st-cta"><a class="btn" href="#/today">${bi('回到学习中心', 'Back to the study centre')}</a>
          ${isNew && (unlearned(g.book, g.n).length || nextLecon()) ? `<a class="btn ghost" href="#/study/new/${g.book}/${g.n}" id="st-again">${bi('再来一组', 'Another group')}</a>` : ''}
          ${EBB.due().length && isNew ? `<a class="btn ghost" href="#/study/review">${bi('复习到期的词', 'Review due words')}</a>` : ''}</div>
        <ul class="st-list">${ids.map(i => { const it = item(i); return `<li><span lang="fr">${NH.playBtn(NH.forms(it.v.fr).say)} <b>${eh(it.v.fr)}</b></span><span>${eh(meanText(it.v))}</span>${NH.hasDeep(it.v.fr) ? `<button class="deep-btn" data-deep="${eh(it.v.fr)}">${bi('详解', 'Card')}</button>` : ''}</li>`; }).join('')}</ul></section>`;
      const again = main.querySelector('#st-again');
      if (again) again.onclick = e => { e.preventDefault(); const nx = unlearned(g.book, g.n).length ? { book: g.book, n: g.n } : nextLecon(); if (nx) { history.replaceState(null, '', `#/study/new/${nx.book}/${nx.n}`); start('new', nx.book, nx.n); } };
    }
    const TTSstop = () => { try { NH.TTS.stop(); } catch { } };

    // frame
    document.title = (g.kind === 'new' ? bi('新词学习', 'New words') : bi('到期复习', 'Due review')) + bi(' · 你好法语', ' · Hello French');
    main.innerHTML = `<p class="kicker" lang="fr">${g.kind === 'new' ? 'Nouveaux mots' : 'Révision'}</p>
      <div class="st-tophead"><h1 class="st-h1">${g.kind === 'new' ? bi('新词学习', 'New words') : bi('到期复习', 'Due review')}</h1><a class="btn ghost small" href="#/today">‹ ${bi('学习中心', 'Study centre')}</a></div>
      ${g.kind === 'new' && g.n ? `<p class="st-where" lang="fr">${eh(leconName(g.book, g.n))}</p>` : ''}
      <div id="st-top">${topHTML()}</div>
      <div class="modes st-modes" role="group" aria-label="${bi('学习模式', 'Study mode')}">${MODES.map(([k, zh, en]) => `<button class="mode" data-mode="${k}" aria-pressed="${k === mode}">${bi(zh, en)}</button>`).join('')}</div>
      <p class="st-tiny st-switch">${bi('随时可以换模式：这一组的进度不会丢。', 'Switch modes any time: the progress of this group is kept.')}</p>
      <div class="st-card" id="st-card"></div>`;
    main.querySelectorAll('.st-modes .mode').forEach(b => b.onclick = () => { mode = b.dataset.mode; flipped = false; answered = false; save(); card(); });
    bindChips();
    const key = e => {
      if (!main.querySelector('#st-card') || document.querySelector('.deep-ov')) return;
      const box = main.querySelector('#st-card'), typing = /INPUT|TEXTAREA/.test(document.activeElement.tagName);
      if (answered && (e.key === 'Enter' || (e.key === ' ' && !typing)) && main.querySelector('#st-next')) { e.preventDefault(); go(); return; }
      if (typing) return;
      box && box._key && box._key(e);
    };
    if (teardown) teardown();
    teardown = () => { document.removeEventListener('keydown', key); TTSstop(); };
    document.addEventListener('keydown', key);
    NH.onLeave(teardown);
    if (!cur) cur = pick();
    save(); card();
  }

  /* ---------- entry points ---------- */
  function start(kind, book, n) {
    let g = null;
    if (kind === 'new') g = newGroup(book, n);
    else if (kind === 'review') g = reviewGroup();
    if (!g) { location.hash = '#/today'; return; }
    saveGroup(g);
    open(g);
  }
  function open(g) {
    const books = [...new Set(g.ids.map(i => i.split('|')[0]))];
    NH.main.innerHTML = `<p class="deep-wait">${NH.bi('加载中…', 'Loading…')}</p>`;
    Promise.all(books.map(b => NH.loadDeep(b))).then(() => session(g));
  }
  function view(parts) {
    NH.TTS.stop();
    if (parts[0] === 'today') return viewToday();
    if (parts[1] === 'new') {
      const book = decodeURIComponent(parts[2] || ''), n = +parts[3];
      let g = loadGroup();
      if (!(g && g.kind === 'new' && g.book === book && g.n === n)) { g = newGroup(book, n); if (!g) { location.hash = '#/today'; return; } saveGroup(g); }
      return open(g);
    }
    if (parts[1] === 'review') {
      let g = loadGroup();
      if (!(g && g.kind === 'review')) { g = reviewGroup(); if (!g) { location.hash = '#/today'; return; } saveGroup(g); }
      return open(g);
    }
    // #/study: continue what is open, else the next group of new words, else a review
    const g = loadGroup();
    if (g) return open(g);
    const nx = nextLecon();
    if (EBB.due().length) { location.hash = '#/study/review'; return; }
    if (nx) { location.hash = `#/study/new/${nx.book}/${nx.n}`; return; }
    location.hash = '#/today';
  }
  function banner() {
    if (!NH) return '';
    const s = stats();
    return `<a class="review-banner st-banner" href="#/today"><span class="rb-n">${s.streak}</span>
      <span><b>${NH.bi('今日学习：打卡、复习、彩蛋', 'Today: check-in, review, French egg')}</b><br><span class="kbd">${NH.bi(`连续 ${s.streak} 天 · 今日已学 ${s.learned} · 待复习 ${s.due}`, `${s.streak}-day streak · learned ${s.learned} · to review ${s.due}`)}</span></span></a>`;
  }
  window.STUDY = { init(api) { NH = api; }, view, banner, EBB, stats };
})();
