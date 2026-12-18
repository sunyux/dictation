/* 你好法语 · cahier de dictée
   Book → Unité → Leçon → 词汇 / 句子 / 全文默写 / 背诵 */
(() => {
  'use strict';
  const BOOKS = window.BOOKS || [];
  const LABEL = {};   // leçon number -> its own label (the TCF book: "B1 · 3")
  for (const b of BOOKS) for (const u of b.units) for (const l of u.lecons) if (l.label) LABEL[l.n] = l.label;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const main = $('#main');

  /* ---------- storage ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem('nh:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v, quiet) { try { localStorage.setItem('nh:' + k, JSON.stringify(v)); } catch { } if (!quiet) BACKUP.changed(); },
  };
  const settings = Object.assign({ rate: 0.85, volume: 0.7, lenient: false, voice: '' }, store.get('settings', {}));
  const saveSettings = () => store.set('settings', settings);
  if (!settings.lang) settings.lang = 'zh';
  document.documentElement.classList.toggle('mono', settings.look === 'mono');
  document.documentElement.classList.toggle('no-riso', settings.riso === false);
  // language modes: 'zhen' 中英法 · 'zh' 中法 · 'en' 英法
  const L = () => settings.lang;
  const BI = {};
  const bi = (zh, en) => { BI[zh] = en; return L() === 'en' ? en : zh; };
  window.NH_BI = (zh, en) => bi(zh, en);
  const CL = () => L() === 'en' ? ': ' : '：';   // colon that matches the language
  // review items saved before English glosses existed: look the English up from the book
  let ENIDX = null;
  const enFill = o => {
    if (o.en || !o.fr) return o;
    if (!ENIDX) {
      ENIDX = new Map();
      for (const b of BOOKS) for (const u of b.units) for (const l of u.lecons) {
        l.vocab.forEach(v => { if (v.en) ENIDX.set(`${b.id}|${l.n}|w|${v.fr}`, v.en); });
        l.text.forEach(r => { if (r.en && r.fr) ENIDX.set(`${b.id}|${l.n}|s|${r.fr.replace(/^–\s*/, '')}`, r.en.replace(/^–\s*/, '')); });
      }
    }
    const en = ENIDX.get(`${o.book}|${o.n}|${o.kind === 'sentence' ? 's' : 'w'}|${o.fr}`);
    return en ? { ...o, en } : o;
  };
  const G = o => {
    o = enFill(o);
    const zh = esc(o.zh || ''), en = esc(o.en || '');
    if (L() === 'en') return en || zh;
    if (L() === 'zhen' && en) return `${zh}<span class="en-gloss" lang="en">${en}</span>`;
    return zh;
  };
  // meaning: 中英法 shows both, 中法 Chinese only, 英法 English only (falling back to Chinese when there is no English)
  const MEAN = o => {
    o = enFill(o);
    const zh = o.zh && !(L() === 'en' && o.en) ? `<span class="m-zh">${esc(o.zh)}</span>` : '';
    const en = o.en && L() !== 'zh' ? `<span class="m-en" lang="en">${esc(o.en)}</span>` : '';
    return zh + en;
  };
  const Gt = o => { o = enFill(o); return L() === 'en' ? (o.en || o.zh || '') : (o.zh || ''); };   // plain text
  const H = r => esc(L() === 'en' ? (r.hen || r.h) : r.h);
  // 英法 mode: translate the remaining Chinese UI text fragments (see i18n.js)
  const CJK = /[\u3400-\u9fff\uff08-\uff1f]/;
  function enFor(t) {
    if (BI[t]) return t.replace(t, BI[t]);
    for (const [re, en] of (window.ZH_EN || [])) if (re.test(t)) return t.replace(re, en);
    return null;
  }
  // 英法: Chinese → English.  中英法: Chinese followed by English.
  function tr(str) {
    if (L() === 'zh' || !str || !CJK.test(str)) return str;
    const t = str.trim(), en = enFor(t);
    if (!en) return str;
    return L() === 'en' ? str.replace(t, en) : str.replace(t, `${t} · ${en}`);
  }
  const SKIP = '.brand, .cover, #langsw, .book-head h1, .crumbs, [lang="fr"], [data-tr]';
  function fixNode(n) {
    if (!CJK.test(n.nodeValue) || !n.parentElement || n.parentElement.closest(SKIP)) return;
    const t = n.nodeValue.trim(), en = enFor(t);
    if (!en) return;
    if (L() === 'en') { n.nodeValue = n.nodeValue.replace(t, en); return; }
    const wrap = document.createElement('span');
    wrap.dataset.tr = '1';
    const long = en.length > 36 && !n.parentElement.closest('button, .btn, .mode, .tab, label, .kbd');
    wrap.innerHTML = `${esc(n.nodeValue)}<span class="en-ui ${long ? 'block' : ''}" lang="en">${esc(en)}</span>`;
    n.replaceWith(wrap);
  }
  function fixAttrs(el) {
    for (const a of ['placeholder', 'title', 'aria-label']) if (el.hasAttribute(a)) { const v = tr(el.getAttribute(a)); if (v !== el.getAttribute(a)) el.setAttribute(a, v); }
  }
  function translateTree(root) {
    if (L() === 'zh' || !root) return;
    if (root.nodeType === 3) return fixNode(root);
    if (root.nodeType !== 1 || root.closest(SKIP)) return;
    fixAttrs(root);
    const texts = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n;
    while ((n = w.nextNode())) n.nodeType === 1 ? (!n.closest(SKIP) && fixAttrs(n)) : texts.push(n);
    texts.forEach(fixNode);
  }
  new MutationObserver(ms => {
    if (L() === 'zh') return;
    for (const m of ms) {
      if (m.type === 'characterData') translateTree(m.target);
      else m.addedNodes.forEach(translateTree);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  // attach English glosses to the book data
  (function () {
    if (L() === 'en') { for (const b of BOOKS) if (!b.flat) b.title = 'Hello French 1'; if (window.SOUNDS) window.SOUNDS.title = 'French sounds'; }
    const EV = window.EN_V || {}, ET = window.EN_T || {};
    for (const b of BOOKS) for (const u of b.units) for (const l of u.lecons) {
      if (b.flat) {   // the NLF book carries its own English; only the leçon theme switches language
        if (L() === 'en') { l.zh = l.en || l.zh; b.zhTitle = b.title; }
        continue;
      }
      l.vocab.forEach(v => { v.en = EV[l.n + ':' + v.fr] || EV[v.fr] || ''; });
      l.text.forEach((r, k) => { const e = (ET[l.n] || [])[k] || ''; if (r.h) r.hen = e; else r.en = e; });
    }
  })();
  const progKey = (book, n) => `prog:${book}:${n}`;
  const getProg = (book, n) => store.get(progKey(book, n), {});
  function setProg(book, n, part, score) {
    const p = getProg(book, n);
    p[part] = Math.max(p[part] || 0, Math.round(score * 100) / 100);
    store.set(progKey(book, n), p);
  }

  /* ---------- mistake book (spaced review) ----------
     Every mistake becomes an item; it comes back tomorrow, then after 2, 4, 7, 15 days
     each time it is answered right. A wrong answer sends it back to tomorrow. */
  const GAPS = [1, 2, 4, 7, 15];
  const dayStr = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return dayStr(d); };
  const SRS = {
    all() { return store.get('srs', {}); },
    save(db) { store.set('srs', db); },
    id: it => it.kind === 'meaning' || (it.kind === 'word' && it.pos !== '变位') ? `${it.book}|${it.n}|${it.kind}|${it.fr}` : `${it.book}|${it.n}|${it.kind}|${it.fr}|${it.zh}`,
    // item: {book, n, kind: 'word'|'meaning'|'cloze'|'sentence', fr, zh, pos?}
    //   'meaning' = missed in the Meaning quiz; it is reviewed as a Meaning quiz, apart from writing the same word
    // typed: what was written instead, or the word whose meaning was picked (kept: the last 3 different attempts)
    miss(it, typed = '') {
      const db = this.all(), id = this.id(it), old = db[id] || { right: 0, wrong: 0, first: dayStr() };
      let tries = old.tries || [];
      const t = String(typed || '').trim();
      if (t && norm(t) !== norm(it.fr)) tries = [{ t, d: dayStr() }, ...tries.filter(x => x.t !== t)].slice(0, 3);
      db[id] = { ...old, ...it, box: 0, due: addDays(1), wrong: old.wrong + 1, last: dayStr(), done: false, tries };
      delete db[id].moved;
      this.save(db);
    },
    hit(it) {
      const db = this.all(), e = db[this.id(it)];
      if (!e) return;
      e.right++; e.last = dayStr();
      e.box = Math.min(e.box + 1, GAPS.length);
      if (e.box >= GAPS.length) { e.done = true; if (e.kind === 'word' && e.pos !== '变位') MASTER.word(e.book, e.n, e.fr); }
      else e.due = addDays(GAPS[e.box]);
      this.save(db);
    },
    // looked at the answer, then wrote it right: see it again tomorrow, but no new mistake counted
    again(it) {
      const db = this.all(), e = db[this.id(it)];
      if (!e) return;
      e.box = 0; e.due = addDays(1); e.last = dayStr(); this.save(db);
    },
    remove(id) { const db = this.all(); delete db[id]; this.save(db); },
    // a typed word becomes a Meaning item. The old entry stays as a hidden marker (done + moved):
    // deleting it would let the cloud / backup merge bring it back
    toMeaning(ids) {
      const db = this.all();
      for (const id of ids) {
        const e = db[id]; if (!e) continue;
        const m = { ...e, kind: 'meaning', tries: [], last: dayStr() }; delete m.id;
        const mid = this.id(m);
        if (!db[mid]) db[mid] = m;
        db[id] = { ...e, done: true, moved: true, last: dayStr() };
      }
      this.save(db);
    },
    due() { const t = dayStr(); return Object.entries(this.all()).filter(([, e]) => !e.done && e.due <= t).map(([id, e]) => ({ id, ...e })); },
  };
  // Before 'meaning' items existed, Meaning-quiz misses were saved as ordinary words (from MQ_SINCE on), and nothing
  // tells them apart from "show answer" misses in Dictation: the mistake book offers to switch them, one by one or all at once
  const MQ_SINCE = '2026-11-24';
  if (!store.get('mqsplit', '')) store.set('mqsplit', dayStr(), true);   // the day this device got 'meaning' items
  const mqOld = e => !store.get('mqsplit-done', false) && e.kind === 'word' && e.pos !== '变位' && !e.done
    && e.first >= MQ_SINCE && e.first <= store.get('mqsplit', '') && !wrongTries(e).length;

  /* ---------- mastery: words passed on the first try, text lines written perfectly ---------- */
  const MASTER = {
    key: (book, n) => `master:${book}:${n}`,
    get(book, n) { return store.get(this.key(book, n), { w: {}, t: {}, test: '' }); },
    put(book, n, m) { store.set(this.key(book, n), m); },
    word(book, n, fr, on = true) { const m = this.get(book, n), was = !!m.w[fr]; on ? (m.w[fr] = m.w[fr] || dayStr()) : delete m.w[fr]; this.put(book, n, m); if (on && !was) { XP.gain(3, '新掌握 ' + fr); checkStamps(book, n); } },
    line(book, n, k) { const m = this.get(book, n), was = !!m.t[k]; m.t[k] = m.t[k] || dayStr(); this.put(book, n, m); if (!was) { XP.gain(3, '课文掌握一行'); checkStamps(book, n); } },
    // Meaning quiz: the last answer for a word decides (m.k). Separate from m.w (written right), so it never counts as mastered.
    know(book, n, fr, on) { const m = this.get(book, n); m.k = m.k || {}; if (!!m.k[fr] === on) return; on ? (m.k[fr] = dayStr()) : delete m.k[fr]; this.put(book, n, m); },
    stats(book, lecon) {
      const m = this.get(book, lecon.n);
      const known = lecon.vocab.filter(v => m.k && m.k[v.fr]).length;
      const words = lecon.vocab.filter(v => m.w[v.fr]).length;
      const lines = lecon.text.filter((r, k) => !r.h && m.t[k]).length;
      const totalLines = lecon.text.filter(r => !r.h).length;
      return { words, known, totalWords: lecon.vocab.length, lines, totalLines, test: m.test,
        vocabDone: words === lecon.vocab.length, textDone: lines === totalLines };
    },
  };
  // (written right in a drill = mastered; the mistake book keeps its own schedule, see wordDrill)
  const inReview = (book, n, fr) => { const e = SRS.all()[SRS.id({ book, n, kind: 'word', fr })]; return e && !e.done; };

  /* ---------- rewards: XP, daily goal, streak, stamps ---------- */
  const STAMPS = {
    1: ['Paris', 'tower'], 2: ['Genève', 'fountain'], 3: ['Montréal', 'leaf'], 4: ['Dakar', 'baobab'],
    5: ['Chambre', 'window'], 6: ['Portrait', 'face'], 7: ['Boutique', 'dress'], 8: ['Montmartre', 'easel'],
    9: ['Appartement', 'house'], 10: ['Louvre', 'pyramid'], 11: ['Martinique', 'palm'], 12: ['Marseille', 'boat'],
    13: ['Gare', 'clock'], 14: ['Londres', 'bigben'], 15: ['Dimanche', 'racket'], 16: ['Piscine', 'swim'],
    17: ['Crêpes', 'pan'], 18: ['Val d\'Isère', 'skis'], 19: ['Barcelone', 'letter'], 20: ['Fêtes', 'firework'],
    21: ['Interdit', 'nosmoke'], 22: ['Annonce', 'notice'], 23: ['Cadeau', 'gift'], 24: ['Entretien', 'briefcase'],
    // NLF · Road to A1 (units 0–10 are numbered 100–110)
    100: ['Bonjour', 'face'], 101: ['Passeport', 'letter'], 102: ['Famille', 'house'], 103: ['Marché', 'pan'], 104: ['Ville', 'bigben'],
    105: ['Boutique', 'dress'], 106: ['Portrait', 'easel'], 107: ['Logis', 'window'], 108: ['Santé', 'swim'], 109: ['Vacances', 'boat'], 110: ['Bureau', 'briefcase'],
  };
  const GLYPH = {
    tower: 'M50 12 L42 88 M50 12 L58 88 M44 62 H56 M46 44 H54 M38 88 Q50 70 62 88 M50 6 V12',
    fountain: 'M50 88 V30 M50 30 Q40 10 30 40 M50 30 Q60 10 70 40 M50 30 Q46 14 42 48 M50 30 Q54 14 58 48 M28 88 H72 M34 88 Q50 78 66 88',
    leaf: 'M50 88 V64 M50 64 L30 70 L34 58 L22 50 L32 46 L28 32 L40 38 L44 24 L50 36 L56 24 L60 38 L72 32 L68 46 L78 50 L66 58 L70 70 Z',
    baobab: 'M42 88 Q44 60 40 44 M58 88 Q56 60 60 44 M40 44 Q30 36 24 40 M40 44 Q38 30 32 24 M60 44 Q70 36 76 40 M60 44 Q62 30 68 24 M50 44 V24 M30 88 H70',
    window: 'M30 20 H70 V84 H30 Z M50 20 V84 M30 52 H70 M22 20 L30 28 V76 L22 84 Z M78 20 L70 28 V76 L78 84 Z',
    face: 'M50 22 Q72 22 72 48 Q72 74 50 80 Q28 74 28 48 Q28 22 50 22 M40 46 H44 M56 46 H60 M42 62 Q50 68 58 62 M30 40 Q36 18 64 22 Q72 30 70 40',
    dress: 'M42 16 L38 30 L42 34 L28 86 H72 L58 34 L62 30 L58 16 Q50 24 42 16',
    easel: 'M50 14 L34 88 M50 14 L66 88 M50 14 V88 M30 26 H70 V60 H30 Z M38 52 Q46 34 54 46 Q60 38 64 52',
    house: 'M24 88 V36 L50 16 L76 36 V88 M36 48 H46 V58 H36 Z M54 48 H64 V58 H54 Z M36 66 H46 V76 H36 Z M54 66 H64 V88 H54 Z M16 88 H84',
    pyramid: 'M50 18 L18 82 H82 Z M50 18 L50 82 M34 50 H66 M26 66 H74 M10 88 H90',
    palm: 'M52 88 Q48 60 54 32 M54 32 Q38 22 22 30 M54 32 Q44 14 30 12 M54 32 Q62 14 76 14 M54 32 Q70 24 82 36 M54 32 Q66 40 70 54 M14 88 Q50 80 86 88',
    clock: 'M50 22 A28 28 0 1 1 49.9 22 M50 50 V32 M50 50 L64 58 M50 14 V22 M42 10 H58 M50 82 V90 M34 90 H66',
    bigben: 'M38 88 V34 H62 V88 M38 34 L50 12 L62 34 M44 46 A6 6 0 1 1 43.9 46 M50 52 V48 M50 52 L53 54 M38 64 H62 M38 76 H62 M30 88 H70',
    racket: 'M44 18 Q24 22 26 44 Q30 62 46 60 Q64 56 62 36 Q58 16 44 18 M34 28 L56 50 M30 40 L50 58 M40 22 L60 44 M50 58 L66 84 M66 84 L70 82 M72 30 A6 6 0 1 1 71.9 30',
    swim: 'M14 70 Q24 64 34 70 T54 70 T74 70 T90 70 M14 82 Q24 76 34 82 T54 82 T74 82 T90 82 M30 60 Q46 44 66 50 L76 46 M62 34 A6 6 0 1 1 61.9 34 M40 56 L56 40',
    pan: 'M18 52 A26 10 0 1 0 70 52 A26 10 0 1 0 18 52 M70 52 L92 44 M24 52 Q44 40 64 52 M32 48 Q44 44 56 48 M44 28 Q48 20 44 14 M54 30 Q58 22 54 16',
    skis: 'M30 14 L44 88 M44 14 L58 88 M26 12 Q30 8 34 12 M40 12 Q44 8 48 12 M66 20 V70 M66 20 L62 26 M74 22 V74 M74 22 L78 28 M60 70 H80',
    letter: 'M14 30 H86 V74 H14 Z M14 30 L50 56 L86 30 M14 74 L40 52 M86 74 L60 52 M64 36 H80 V48 H64 Z',
    nosmoke: 'M50 12 A38 38 0 1 0 50.1 12 M22 22 L78 78 M26 58 H58 M64 58 H70 M58 52 Q64 46 58 40 M62 38 Q68 32 62 26',
    notice: 'M22 18 H78 V82 H22 Z M30 30 H70 M30 42 H70 M30 54 H56 M42 18 V10 M58 18 V10 M60 62 H72 V74 H60 Z',
    gift: 'M20 44 H80 V84 H20 Z M16 32 H84 V44 H16 Z M50 32 V84 M50 32 Q36 12 30 24 Q30 32 50 32 M50 32 Q64 12 70 24 Q70 32 50 32',
    briefcase: 'M18 36 H82 V80 H18 Z M38 36 V24 H62 V36 M18 56 H82 M45 52 H55 V62 H45 Z',
    firework: 'M50 50 L50 20 M50 50 L72 28 M50 50 L80 50 M50 50 L72 72 M50 50 L50 80 M50 50 L28 72 M50 50 L20 50 M50 50 L28 28 M50 16 v-4 M76 24 l3 -3 M84 50 h4 M50 84 v4 M24 24 l-3 -3 M16 50 h-4 M30 88 L50 50',
    boat: 'M20 66 H80 L70 80 H30 Z M50 66 V14 M50 18 L76 58 H50 M50 24 L30 58 H50 M10 88 Q20 84 30 88 T50 88 T70 88 T90 88',
  };
  const STREAK_BADGES = [3, 7, 14, 30, 60, 100];
  const XP = {
    log() { return store.get('log', {}); },
    goal() { return store.get('goal', 30); },
    today() { return this.log()[dayStr()] || { xp: 0 }; },
    gain(n, why) {
      if (!n) return;
      const log = this.log(), d = dayStr(), before = (log[d] || { xp: 0 }).xp;
      log[d] = { xp: before + n };
      store.set('log', log);
      toast(`+${n}`, why);
      const g = this.goal();
      if (before < g && before + n >= g) celebrate('今日目标完成', `今天已经拿到 ${before + n} 分。连续打卡 ${this.streak()} 天。`, null);
      const s = this.streak();
      if (before < g && before + n >= g && STREAK_BADGES.includes(s)) celebrate(`连续 ${s} 天`, '获得一枚打卡印章，在「我的邮册」里查看。', null);
      renderStatus();
    },
    // consecutive days reaching the daily goal, ending today (or yesterday if today isn't done yet)
    streak() {
      const log = this.log(), g = this.goal();
      const d = new Date();
      if (!((log[dayStr(d)] || {}).xp >= g)) d.setDate(d.getDate() - 1);
      let n = 0;
      while ((log[dayStr(d)] || {}).xp >= g) { n++; d.setDate(d.getDate() - 1); }
      return n;
    },
    best() {
      const log = this.log(), g = this.goal(), days = Object.keys(log).filter(k => log[k].xp >= g).sort();
      let best = 0, run = 0, prev = null;
      for (const k of days) {
        const d = new Date(k + 'T12:00'); 
        run = prev && (d - prev) / 864e5 < 1.5 ? run + 1 : 1;
        best = Math.max(best, run); prev = d;
      }
      return best;
    },
    total() { return Object.values(this.log()).reduce((a, b) => a + b.xp, 0); },
  };
  // the stamp's line drawing, used as the picture on each leçon card
  function lessonArt(n) {
    const g = (STAMPS[n] || STAMPS[100 + n % 11]) && GLYPH[(STAMPS[n] || STAMPS[100 + n % 11])[1]];
    if (!g) return window.SKY_ART ? window.SKY_ART(n - 1) : '';
    return `<svg class="sky-art stamp-art" viewBox="0 0 100 96" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${g}"/></svg>`;
  }
  function stampSVG(n, kind, on) {
    const [city, g] = STAMPS[n] || STAMPS[100 + n % 11] || ['Leçon ' + n, 'house'];
    // engraved stamp frame (blue for vocabulary, red for the text); the leçon's drawing goes inside
    return `<svg viewBox="0 0 100 113" class="stamp ${on ? 'on' : ''} ${kind}" aria-label="${esc(city)}">
      <image href="img/stamp-${kind}.webp" width="100" height="113" preserveAspectRatio="none"/>
      <g transform="translate(26 17) scale(.48)" class="st-glyph"><path d="${GLYPH[g]}"/></g>
      <text x="50" y="80" class="st-city">${esc(city)}</text>
      <text x="50" y="88" class="st-sub">${kind === 'v' ? 'VOCABULAIRE' : 'TEXTE'} · ${LABEL[n] ? esc(LABEL[n]) : n >= 100 ? 'U' + (n % 100) : n}</text>
    </svg>`;
  }
  // called after mastery changes: award stamps when a part of a leçon is complete
  function checkStamps(book, n) {
    const b = findBook(book), f = b && findLecon(b, n);
    if (!f) return;
    const st = MASTER.stats(book, f.lecon), got = store.get('stamps', {});
    const hp = $('.lecon-head .prog'); if (hp && location.hash.includes(`/${n}`)) hp.outerHTML = progHTML(b, f.lecon, true);
    for (const [k, done, label] of [['v', st.vocabDone, '词汇'], ['t', st.textDone && !b.flat, '课文']]) {
      const id = `${book}:${n}:${k}`;
      if (done && !got[id]) {
        got[id] = dayStr(); store.set('stamps', got);
        XP.gain(k === 'v' ? 20 : 30, `${leconName(n)} ${label}通过`);
        celebrate(`${leconName(n)} ${label}通过`, '一枚新邮票贴进了你的邮册。', stampSVG(n, k, true));
      }
    }
  }
  let toastT;
  function toast(big, small) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.innerHTML = `<b>${esc(big)}</b>${small ? `<span>${esc(small)}</span>` : ''}`;
    t.className = 'show';
    clearTimeout(toastT); toastT = setTimeout(() => t.className = '', 1400);
  }
  const celebQ = [];
  function celebrate(title, text, art) {
    celebQ.push({ title, text, art });
    if (celebQ.length === 1) showCeleb();
  }
  function showCeleb() {
    const c = celebQ[0]; if (!c) return;
    const m = document.createElement('div');
    m.className = 'celeb';
    m.innerHTML = `<div class="celeb-card" role="dialog" aria-modal="true">${c.art ? `<div class="celeb-art">${c.art}</div>` : '<div class="celeb-seal">✦</div>'}
      <h2>${esc(c.title)}</h2><p>${esc(c.text)}</p><button class="btn">好的</button></div>`;
    document.body.appendChild(m);
    const close = () => { m.remove(); celebQ.shift(); showCeleb(); };
    $('button', m).onclick = close; $('button', m).focus();
    m.onclick = e => { if (e.target === m) close(); };
  }
  function renderStatus() {
    const el = $('#status'); if (!el) return;
    const xp = XP.today().xp, g = XP.goal(), s = XP.streak();
    const pct = Math.min(1, xp / g), C = 2 * Math.PI * 9;
    el.innerHTML = `<svg viewBox="0 0 24 24" class="ring" aria-hidden="true"><circle cx="12" cy="12" r="9" class="ring-bg"/><circle cx="12" cy="12" r="9" class="ring-fg ${pct >= 1 ? 'full' : ''}" stroke-dasharray="${C * pct} ${C}"/></svg>
      <span class="st-txt"><b>${s}</b> 天 · ${xp}/${g}</span>`;
    el.title = bi(`连续 ${s} 天达成目标 · 今日 ${xp}/${g} 分`, `${s}-day streak · today ${xp}/${g} pts`);
  }

  /* ---------- backup: full export / import, optional auto-save to a local file ---------- */
  const BACKUP = {
    handle: null, timer: null,
    dump() {
      const data = {};
      Object.keys(localStorage).filter(k => k.startsWith('nh:')).forEach(k => { data[k] = localStorage.getItem(k); });
      return { app: 'nihao-dictation', v: 2, saved: new Date().toISOString(), data };
    },
    download() {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(this.dump())], { type: 'application/json' }));
      a.download = `nihao-备份-${dayStr()}.json`; a.click();
      store.set('lastBackup', dayStr());
    },
    merge(obj) {
      // old format from the mistake-book export
      if (obj.srs && !obj.data) obj = { data: { 'nh:srs': JSON.stringify(obj.srs), ...Object.fromEntries(Object.entries(obj.progress || {}).map(([k, v]) => [k, JSON.stringify(v)])) } };
      if (!obj.data) throw new Error('bad file');
      for (const [k, raw] of Object.entries(obj.data)) {
        const cur = localStorage.getItem(k);
        let v = raw;
        try {
          const a = JSON.parse(raw), b = cur ? JSON.parse(cur) : null;
          if (k === 'nh:grp' && cur) continue;   // the group being studied right now stays as it is on this device
          if (b && (k === 'nh:srs' || k === 'nh:vsrs' || k === 'nh:ebb')) { for (const [id, e] of Object.entries(a)) if (!b[id] || (e.last || '') > (b[id].last || '')) b[id] = e; v = JSON.stringify(b); }
          else if (b && k.startsWith('nh:master:')) { b.w = { ...a.w, ...b.w }; b.t = { ...a.t, ...b.t }; b.test = b.test || a.test; v = JSON.stringify(b); }
          else if (b && k === 'nh:log') { for (const [d, e] of Object.entries(a)) if (!b[d] || b[d].xp < e.xp) b[d] = e; v = JSON.stringify(b); }
          else if (b && k === 'nh:stamps') v = JSON.stringify({ ...a, ...b });
          else if (b && k === 'nh:errs') { const seen = new Set(b.map(e => JSON.stringify(e))); v = JSON.stringify([...b, ...a.filter(e => !seen.has(JSON.stringify(e)))].slice(-400)); }
          else if (b && k === 'nh:journal') { for (const [dd, e] of Object.entries(a)) if (!b[dd] || (e.updated || '') > (b[dd].updated || '')) b[dd] = e; v = JSON.stringify(b); }
          else if (b && k === 'nh:mywords') { const have = new Set(b.map(w => w.fr)); v = JSON.stringify([...b, ...a.filter(w => !have.has(w.fr))]); }
          else if (b && k.startsWith('nh:testmiss:')) { for (const [w, n] of Object.entries(a)) b[w] = Math.max(b[w] || 0, n); v = JSON.stringify(b); }
          else if (b && k.startsWith('nh:sons:')) v = JSON.stringify({ quiz: Math.max(a.quiz || 0, b.quiz || 0), dict: Math.max(a.dict || 0, b.dict || 0) });
        } catch { }
        try { localStorage.setItem(k, v); } catch { }
      }
    },
    async pickFile() {
      this.handle = await window.showSaveFilePicker({ suggestedName: 'nihao-自动备份.json', types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }] });
      await idbSet('handle', this.handle);
      await this.write();
    },
    async resume() {
      const h = await idbGet('handle');
      if (!h) return false;
      if ((await h.requestPermission({ mode: 'readwrite' })) !== 'granted') return false;
      this.handle = h; await this.write(); return true;
    },
    async write() {
      if (!this.handle) return;
      try {
        const w = await this.handle.createWritable();
        await w.write(JSON.stringify(this.dump())); await w.close();
        store.set('lastAuto', new Date().toISOString(), true);
      } catch { this.handle = null; }
    },
    changed() { if (this.handle) { clearTimeout(this.timer); this.timer = setTimeout(() => this.write(), 2500); } CLOUD.changed(); },
  };
  function idb() {
    return new Promise((res, rej) => { const r = indexedDB.open('nihao', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = rej; });
  }
  async function idbSet(k, v) { try { const db = await idb(); db.transaction('kv', 'readwrite').objectStore('kv').put(v, k); } catch { } }
  async function idbGet(k) { try { const db = await idb(); return await new Promise(r => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => r(q.result); q.onerror = () => r(null); }); } catch { return null; } }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });

  /* ---------- typewriter mode, printed slips and printable worksheets ---------- */
  const twOn = () => !!settings.typewriter;
  document.documentElement.classList.toggle('tw', !!settings.typewriter);
  window.NH_VOLUME = settings.volume;
  document.addEventListener('keydown', e => {
    if (!twOn() || !window.TYPEWRITER || !e.target.matches || !e.target.matches('input:not([type=checkbox]):not([type=range]):not([type=file]), textarea')) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Enter') TYPEWRITER.ret();
    else if (e.key === ' ') TYPEWRITER.space();
    else if (e.key === 'Backspace') TYPEWRITER.back();
    else if (e.key.length === 1) TYPEWRITER.key();
  }, true);

  // a paper slip that comes out of a printer, typed line by line
  function printSlip(title, lines) {
    const old = $('#slip'); if (old) old.remove();
    const ov = document.createElement('div');
    ov.id = 'slip'; ov.className = 'slip-ov';
    const now = new Date();
    const stamp = `${dayStr(now)}  ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const all = ['*** CAHIER DE DICTÉE ***', stamp, '', title, '-'.repeat(26), ...lines, '-'.repeat(26), bi('继续加油！', 'Continue comme ça !'), '', '  · · ·'];
    ov.innerHTML = `<div class="printer"><div class="printer-body"><span class="printer-led"></span><span class="printer-name">IMPRIMERIE</span></div><div class="printer-slot"></div>
        <div class="paper-wrap"><div class="paper"><pre class="paper-text"></pre></div></div></div>
      <div class="slip-actions"><button class="btn small" id="slip-print">${bi('用打印机打出来', 'Print on paper')}</button><button class="btn small" id="slip-pdf">${bi('下载 PDF', 'Download PDF')}</button><button class="btn ghost small" id="slip-close">${bi('收起', 'Close')}</button></div>`;
    document.body.appendChild(ov);
    const pre = $('.paper-text', ov);
    let li = 0, ci = 0, stopped = false;
    const step = () => {
      if (stopped || li >= all.length) return;
      const line = all[li];
      if (ci === 0 && window.TYPEWRITER) TYPEWRITER.printLine();
      ci = Math.min(line.length, ci + 3);
      pre.textContent = all.slice(0, li).join('\n') + (li ? '\n' : '') + line.slice(0, ci);
      if (ci >= line.length) { li++; ci = 0; setTimeout(step, 90); } else setTimeout(step, 18);
    };
    setTimeout(step, 450);
    const close = () => { stopped = true; ov.remove(); };
    $('#slip-close', ov).onclick = close;
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    $('#slip-pdf', ov).onclick = async () => {
      stopped = true; pre.textContent = all.join('\n');
      const paper = $('.paper', ov), clone = paper.cloneNode(true);
      clone.classList.add('pdf-render', 'paper-pdf');
      const h = Math.ceil(paper.getBoundingClientRect().height * 25.4 / 96) + 12;
      await savePdf(clone.outerHTML, `slip-${dayStr()}.pdf`, { margin: 4, format: [88, Math.max(120, h)] });
    };
    $('#slip-print', ov).onclick = () => { stopped = true; pre.textContent = all.join('\n'); document.body.classList.add('printing-slip'); window.print(); document.body.classList.remove('printing-slip'); };
  }
  const slipBtn = id => `<button class="btn ghost" id="${id}"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M6 9V3h12v6M6 18H4v-7h16v7h-2M7 14h10v7H7z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg> ${bi('打印小票', 'Print a slip')}</button>`;
  const vw = t => [...String(t)].reduce((n, c) => n + (/[\u2E80-\uFFEF]/.test(c) ? 2 : 1), 0);
  const pad = (a, b, w = 26) => { a = String(a); b = String(b); return a + ' '.repeat(Math.max(1, w - vw(a) - vw(b))) + b; };

  // PDF export: html2canvas draws each block, jsPDF lays the images out on pages (loaded only when needed)
  let pdfLib = null;
  const loadJs = src => new Promise((ok, bad) => { const sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = bad; document.head.appendChild(sc); });
  function loadPdf() {
    if (window.html2canvas && window.jspdf) return Promise.resolve();
    return pdfLib = pdfLib || Promise.all([loadJs('https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js'), loadJs('https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js')]);
  }
  // html: markup to render; blocks inside matching opt.split each start on a new page
  async function savePdf(html, filename, opt = {}) {
    toast('PDF', bi('正在生成 PDF…', 'Making the PDF…'));
    const host = document.createElement('div');
    host.className = 'pdf-host';
    host.style.top = window.scrollY + 'px';
    host.innerHTML = html;
    document.body.appendChild(host);
    try {
      await loadPdf();
      await document.fonts.ready;
      const fmt = opt.format || [210, 297], margin = opt.margin ?? 12;
      const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: fmt, orientation: 'portrait' });
      const W = fmt[0] - margin * 2, H = fmt[1] - margin * 2;
      const blocks = opt.split ? [...host.querySelectorAll(opt.split)] : [host.firstElementChild];
      let first = true;
      for (const block of blocks) {
        const canvas = await window.html2canvas(block, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
        const pxPerMm = canvas.width / W, pageH = Math.floor(H * pxPerMm);
        for (let y = 0; y < canvas.height; y += pageH) {
          const h = Math.min(pageH, canvas.height - y);
          const part = document.createElement('canvas'); part.width = canvas.width; part.height = h;
          part.getContext('2d').drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
          if (!first) pdf.addPage(fmt, 'portrait');
          first = false;
          pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', margin, margin, W, h / pxPerMm);
        }
      }
      pdf.save(filename);
    } catch (e) { console.warn(e); alert(tr('PDF 生成失败（可能是网络连不上）。可以用「打印」里的「存储为 PDF」。').replace(' · ', '\n')); }
    host.remove();
  }
  function worksheetEl(book, lecon) {
    const area = document.createElement('div');
    area.id = 'print-area';
    const blanks = n => '_'.repeat(Math.max(6, Math.min(18, n + 2)));
    const cloze = (lecon.cloze || []).map(row => row.map(s => typeof s === 'string' ? esc(s) : `<span class="pw-blank">${blanks(s.b.length)}</span>`).join('')).join('<br>');
    const lines = lecon.text.filter(r => !r.h);
    area.innerHTML = `
      <section class="pw-page"><h1>${esc(LABEL[lecon.n] || 'Leçon ' + lecon.n)} · ${esc(lecon.title)}</h1><p class="pw-sub">${esc(book.title)} · ${esc(lecon.zh)} · ${bi('姓名', 'Name')} ________ ${bi('日期', 'Date')} ________</p>
        <h2>${bi('一、词汇默写', 'I. Vocabulary')}</h2>
        <table class="pw-table">${lecon.vocab.map((v, k) => `<tr><td>${k + 1}</td><td>${esc(v.zh)}</td><td>${esc(v.pos)}</td><td class="pw-line"></td></tr>`).join('')}</table></section>
      ${cloze ? `<section class="pw-page pw-break"><h2>${bi('二、课文填空', 'II. Fill the gaps')}</h2><div class="pw-cloze">${cloze}</div></section>` : ''}
      ${lines.length ? `<section class="pw-page pw-break"><h2>${bi('三、全文默写', 'III. Full dictation')}</h2>${lines.map(r => `<p class="pw-zh">${esc(r.zh)}</p><div class="pw-write"></div>`).join('')}</section>` : ''}
      <section class="pw-page pw-break"><h2>${bi('答案', 'Answers')}</h2>
        <ol class="pw-ans">${lecon.vocab.map(v => `<li><b>${esc(v.fr)}</b> — ${esc(v.zh)}</li>`).join('')}</ol>
        ${lines.map(r => `<p class="pw-fr">${esc(r.fr)}</p>`).join('')}</section>`;
    return area;
  }
  async function worksheetPdf(book, lecon) {
    const area = worksheetEl(book, lecon);
    area.classList.add('pdf-render');
    await savePdf(area.outerHTML, `Lecon-${lecon.n}-dictee.pdf`, { split: '.pw-page' });
  }
  // a printable worksheet for one leçon: words, gap-fill, full text, then the answers
  function printWorksheet(book, lecon) {
    const area = worksheetEl(book, lecon);
    document.body.appendChild(area);
    document.body.classList.add('printing-sheet');
    setTimeout(() => { window.print(); document.body.classList.remove('printing-sheet'); area.remove(); }, 50);
  }

  /* ---------- noun gender: colour hints and a faint article before the word ---------- */
  function gender(pos) {
    pos = String(pos || '');
    return /(^|\W)n\.m\.|^m\./.test(pos) ? 'm' : /(^|\W)n\.f\.|^f\./.test(pos) ? 'f' : '';
  }
  const H_ASPIRE = /^(hache|haie|haine|halle|hall|halte|hameau|hamburger|hanche|handball|handicap|hangar|hantise|harangue|harc[eè]lement|hareng|haricot|harnais|harpe|hasard|h[âa]te|hausse|haut|hauteur|havre|h[eê]tre|h[ée]ros|hi[ée]rarchie|hibou|hobby|hockey|homard|honte|hors|hotte|houblon|houx|hurlement|yacht|yaourt|yoga)s?(?![\p{L}])/iu;
  // colour class for a word: plural green, masculine blue, feminine magenta
  const gx = pos => /pl\./.test(String(pos || '')) ? ' gx-p' : gender(pos) === 'm' ? ' gx-m' : gender(pos) === 'f' ? ' gx-f' : '';
  function artHint(v) {
    const g = gender(v.pos); if (!g || (window.NLF_FORMS && window.NLF_FORMS[v.fr])) return '';
    const pl = /pl\./.test(v.pos), vow = /^[aeiouyhâàéèêëîïôûœ]/i.test(v.fr) && !H_ASPIRE.test(v.fr);
    const a = pl ? 'des · les' : g === 'm' ? (vow ? "un · l'" : 'un · le') : (vow ? "une · l'" : 'une · la');
    return `<span class="art-hint" aria-hidden="true">${a}</span>`;
  }
  // the right answer with the letters whose accent differs from what was typed marked
  function accentDiff(typed, target) {
    const t = [...typed.normalize('NFC')], c = [...target.normalize('NFC')];
    if (t.length !== c.length) return esc(target);
    return c.map((ch, i) => ch !== t[i] && strip(ch).toLowerCase() === strip(t[i]).toLowerCase() ? `<mark class="acc-x">${esc(ch)}</mark>` : esc(ch)).join('');
  }

  /* ---------- accent bar: typewriter keys, number shortcuts and e/ → é composing ---------- */
  const ACCENTS = {
    keys: ['é', 'è', 'ê', 'ë', 'à', 'â', 'ù', 'û', 'ç', 'œ'],
    extra: ["'", 'î', 'ô'],   // no number shortcut; the apostrophe is missing on some phone keyboards
    // composing pairs (only in single-word answers, where "donc," etc. can't occur)
    pairs: { 'e/': 'é', 'e\\': 'è', 'e^': 'ê', 'e"': 'ë', 'a\\': 'à', 'a^': 'â', 'u\\': 'ù', 'u^': 'û', 'c,': 'ç', 'oe': 'œ', 'i^': 'î', 'o^': 'ô' },
    el: null, target: null,
    // which inputs get the bar; "word" ones also get the number keys and composing
    fits: el => el && el.matches && el.matches('.answer-in[lang="fr"], .cloze-in, .full-in, #typed, #j-text'),
    isWord: el => el.matches('input.answer-in[lang="fr"], .cloze-in'),
    init() {
      const bar = this.el = document.createElement('div');
      bar.className = 'acc-bar'; bar.hidden = true; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'accents');
      bar.innerHTML = this.keys.map((k, i) => `<button type="button" class="acc-key" data-k="${k}" tabindex="-1"><small>${(i + 1) % 10}</small>${k}</button>`).join('')
        + this.extra.map(k => `<button type="button" class="acc-key" data-k="${k}" tabindex="-1" aria-label="${k === "'" ? 'apostrophe' : k}">${k}</button>`).join('');
      document.body.appendChild(bar);
      // keep focus in the input when a key is pressed
      bar.addEventListener('pointerdown', e => e.preventDefault());
      bar.addEventListener('click', e => { const b = e.target.closest('.acc-key'); if (b && this.target) this.insert(this.target, b.dataset.k, 0); });
      document.addEventListener('focusin', e => { if (this.fits(e.target)) { this.target = e.target; bar.hidden = false; bar.classList.toggle('word', this.isWord(e.target)); } });
      document.addEventListener('focusout', () => setTimeout(() => { if (!this.fits(document.activeElement)) { bar.hidden = true; this.target = null; } }, 0));
      document.addEventListener('keydown', e => {
        const el = e.target;
        if (!this.fits(el) || !this.isWord(el) || e.ctrlKey || e.metaKey || e.altKey || !/^[0-9]$/.test(e.key)) return;
        e.preventDefault();
        const k = this.keys[(+e.key + 9) % 10];
        this.insert(el, k, 0); this.press(k);
      });
      document.addEventListener('input', e => {
        const el = e.target;
        if (!this.fits(el) || !this.isWord(el) || e.inputType !== 'insertText') return;
        const p = el.selectionStart, two = el.value.slice(p - 2, p);
        const out = this.pairs[two.toLowerCase()];
        if (!out) return;
        const ch = two[0] === two[0].toUpperCase() && two[0] !== two[0].toLowerCase() ? out.toUpperCase() : out;
        el.setSelectionRange(p - 2, p); this.insert(el, ch, 0); this.press(out);
      });
    },
    insert(el, ch) {
      el.focus();
      const a = el.selectionStart ?? el.value.length, b = el.selectionEnd ?? a;
      el.setRangeText(ch, a, b, 'end');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    },
    press(k) {
      const b = this.el && this.el.querySelector(`[data-k="${k}"]`); if (!b) return;
      b.classList.remove('down'); void b.offsetWidth; b.classList.add('down');
      setTimeout(() => b.classList.remove('down'), 160);
    },
  };

  /* ---------- cloud sync: Google sign-in + one Firestore document per user ---------- */
  const NOSYNC = new Set(['nh:synccode', 'nh:eaFold', 'nh:settings', 'nh:lastAuto', 'nh:lastBackup', 'nh:lastSync']);
  const CLOUD = {
    ready: false, user: null, timer: null, busy: false, applying: false, status: '',
    on: () => !!(window.FIREBASE_CONFIG && window.firebase),
    init() {
      if (!this.on()) return;
      try {
        firebase.initializeApp(window.FIREBASE_CONFIG);
        this.db = firebase.firestore();
        firebase.auth().getRedirectResult().catch(() => { });
        firebase.auth().onAuthStateChanged(async u => {
          this.user = u; this.ready = true;
          if (this.linked()) await this.pull();
          refreshCloudUI();
        });
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible' && this.linked()) this.pull();
          else this.flush();
        });
        window.addEventListener('pagehide', () => this.flush());
      } catch (e) { this.status = 'error'; }
    },
    async signIn() {
      const p = new firebase.auth.GoogleAuthProvider();
      try { await firebase.auth().signInWithPopup(p); }
      catch (e) {
        if (/popup/.test(e.code || '')) await firebase.auth().signInWithRedirect(p);
        else alert(tr('登录失败：') + (e.message || e.code));
      }
    },
    signOut() { localStorage.removeItem('nh:synccode'); firebase.auth().signOut(); },
    // a sync code: an alternative to Google — anyone with the code shares the same progress
    code: () => localStorage.getItem('nh:synccode') || '',
    linked() { return !!this.user && (!this.user.isAnonymous || !!this.code()); },
    newCode() {
      const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint8Array(12));
      return [...r].map(x => A[x % 32]).join('').replace(/(.{4})(?!$)/g, '$1-');
    },
    async useCode(code) {
      code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(.{4})(?!$)/g, '$1-');
      if (code.length !== 14) { alert(bi('同步码应该是 12 个字母或数字', 'A sync code has 12 letters or digits')); return; }
      localStorage.setItem('nh:synccode', code);
      try {
        if (!this.user) await firebase.auth().signInAnonymously();
        else { await this.pull(); refreshCloudUI(); }
      } catch (e) {
        localStorage.removeItem('nh:synccode');
        alert(bi('同步码登录失败：', 'Sync code sign-in failed: ') + (e.code === 'auth/operation-not-allowed' || e.code === 'auth/admin-restricted-operation' ? bi('需要在 Firebase 里开启「匿名」登录方式。', 'Anonymous sign-in needs to be turned on in Firebase.') : (e.message || e.code)));
      }
    },
    doc() {
      return this.user.isAnonymous ? this.db.collection('codes').doc(this.code()) : this.db.collection('users').doc(this.user.uid);
    },
    local() {
      const data = {};
      Object.keys(localStorage).filter(k => k.startsWith('nh:') && !NOSYNC.has(k)).forEach(k => { data[k] = localStorage.getItem(k); });
      return data;
    },
    // download the cloud copy, merge it into this device, then upload the merged result
    async pull() {
      if (!this.linked() || this.busy) return;
      this.busy = true; this.status = 'syncing'; refreshCloudUI();
      try {
        const snap = await this.doc().get();
        if (snap.exists && snap.data().data) {
          this.applying = true;
          BACKUP.merge({ data: snap.data().data });
          this.applying = false;
        }
        await this.doc().set({ data: this.local(), updated: firebase.firestore.FieldValue.serverTimestamp(), email: this.user.email || '' });
        store.set('lastSync', new Date().toISOString(), true);
        this.status = 'ok';
        renderStatus();
        if (snap.exists) route();
      } catch (e) { this.status = 'error'; this.err = e.code || e.message || String(e); console.warn('sync', e); }
      this.busy = false; refreshCloudUI();
    },
    async push() {
      if (!this.linked()) return;
      try {
        await this.doc().set({ data: this.local(), updated: firebase.firestore.FieldValue.serverTimestamp(), email: this.user.email || '' });
        store.set('lastSync', new Date().toISOString(), true); this.status = 'ok';
      } catch (e) { this.status = 'error'; this.err = e.code || e.message || String(e); }
      refreshCloudUI();
    },
    // to save free Firestore quota: upload once a practice ends (leaving the page, switching away), not after every answer
    dirty: false,
    changed() { if (this.linked() && !this.applying) { this.dirty = true; clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 120000); } },
    flush() { if (this.dirty && this.linked()) { this.dirty = false; clearTimeout(this.timer); this.push(); } },
  };
  function cloudHTML() {
    if (!window.FIREBASE_CONFIG) return `<p class="hint-text" style="margin:0">云同步还没有设置。</p>`;
    if (!window.firebase) return `<p class="notice">云同步组件没有加载（可能是网络问题），刷新页面再试。</p>`;
    if (!CLOUD.ready) return `<p class="kbd">正在连接…</p>`;
    if (!CLOUD.linked()) return `<p class="hint-text" style="margin:0 0 12px">用 Google 账号登录后，手机和电脑会自动共用同一份进度：掌握的单词、错题本、打卡和邮票。</p>
      <button class="btn" id="cl-in">用 Google 登录</button>
      <p class="hint-text" style="margin:16px 0 8px">${bi('不想用 Google？也可以用同步码：在一台设备上生成，在其他设备上输入同一个码，进度就会同步。', 'No Google? Use a sync code instead: make one on one device, type the same code on the others, and your progress syncs.')}</p>
      <div class="toolbar"><button class="btn ghost" id="cl-gen">${bi('生成同步码', 'Make a sync code')}</button>
        <input id="cl-code" class="answer-in" style="font-size:16px;max-width:220px;text-transform:uppercase" placeholder="XXXX-XXXX-XXXX" autocomplete="off" spellcheck="false">
        <button class="btn ghost" id="cl-use">${bi('用这个码', 'Use this code')}</button></div>`;
    const last = store.get('lastSync', '');
    const st = CLOUD.status === 'syncing' ? '正在同步…' : CLOUD.status === 'error' ? '同步失败' : last ? `已同步 · ${last.slice(0, 16).replace('T', ' ')}` : '';
    const who = CLOUD.user.isAnonymous ? `${bi('同步码', 'Sync code')}${CL()}<b class="sync-code" lang="en">${esc(CLOUD.code())}</b>` : `已登录：<b>${esc(CLOUD.user.email || CLOUD.user.displayName || '')}</b>`;
    return `<div class="toolbar"><span>${who}</span>
      <span class="kbd">${st}</span><span class="spacer"></span>
      ${CLOUD.user.isAnonymous ? `<button class="btn ghost small" id="cl-copy">${bi('复制', 'Copy')}</button>` : ''}<button class="btn ghost small" id="cl-now">立即同步</button><button class="btn ghost small" id="cl-out">退出登录</button></div>
      ${CLOUD.status === 'error' ? `<p class="notice" style="margin:8px 0 0">${esc(cloudErr(CLOUD.err))}<br><span class="kbd" lang="en">${esc(CLOUD.err || '')}</span></p>` : ''}
      ${CLOUD.user.isAnonymous ? `<p class="hint-text" style="margin:8px 0 0">${bi('把这个码记下来（截图或抄在本子上）。在别的设备的「同步码」里输入它，就能拿回全部记录。码丢了就找不回来了。', 'Write this code down (screenshot it or copy it into a notebook). Type it into "Sync code" on another device to get all your records back. A lost code can\'t be recovered.')}</p>` : ''}
      <p class="kbd" style="margin:6px 0 0">每次练习结束（离开练习页或切走）时自动上传；打开网站或切回这个页面时自动下载并合并。</p>`;
  }
  function cloudErr(code) {
    code = String(code || '');
    if (/permission-denied|insufficient permissions/i.test(code)) return '数据库拒绝访问：请在 Firebase 的 Firestore Database → 规则里粘贴规则并点「发布」。';
    if (/not-found|does not exist|NOT_FOUND|failed-precondition/i.test(code)) return '找不到数据库：请在 Firebase 里打开 Firestore Database，点「创建数据库」。';
    if (/unavailable|offline|network/i.test(code)) return '网络连不上 Firebase：检查网络（需要能访问 Google），然后点「立即同步」。';
    return '同步出错，下面是错误代码，发给 Claude 看看。';
  }
  function refreshCloudUI() {
    const box = $('#cloud'); if (box) { box.innerHTML = cloudHTML(); bindCloud(box); }
    const dot = $('#cloud-dot'); if (dot) dot.dataset.state = CLOUD.linked() ? CLOUD.status || 'ok' : 'off';
  }
  function bindCloud(box) {
    const i = $('#cl-in', box), n = $('#cl-now', box), o = $('#cl-out', box);
    if (i) i.onclick = () => CLOUD.signIn();
    if (n) n.onclick = () => CLOUD.pull();
    if (o) o.onclick = () => { if (!CLOUD.user.isAnonymous || confirm(bi('退出前请确认已经记下同步码，否则这台设备就连不回这份记录了。', 'Make sure you have written the sync code down first — otherwise this device can\'t reconnect to these records.'))) CLOUD.signOut(); };
    const g = $('#cl-gen', box), u = $('#cl-use', box), c = $('#cl-copy', box);
    if (g) g.onclick = () => CLOUD.useCode(CLOUD.newCode());
    if (u) u.onclick = () => CLOUD.useCode($('#cl-code', box).value);
    if (c) c.onclick = () => navigator.clipboard.writeText(CLOUD.code()).then(() => { c.textContent = bi('已复制', 'Copied'); });
  }

  /* ---------- verb dictionary (from the Mon Français site + the textbook verbs) ---------- */
  function viewVerbs(sel) {
    const D = window.VERBDICT;
    if (!D) { main.innerHTML = '<p class="notice">动词词典没有加载。</p>'; return; }
    document.title = bi('动词词典', 'Verb dictionary') + bi(' · 你好法语', ' · Hello French');
    const strip2 = v => v.replace(/^se |^s'/, '');
    const list = D.list().sort((a, b) => strip2(a).localeCompare(strip2(b), 'fr'));
    // which leçon of the book each verb comes from
    const inBook = {};
    for (const u of BOOKS[0].units) for (const l of u.lecons) for (const v of l.vocab) if (v.pos.startsWith('v')) {
      const m = v.fr.match(/^(\S+)\s*\((se|s')\)$/);
      const k = m ? (/^[aeiouyhâéèêî]/i.test(m[1]) ? "s'" : 'se ') + m[1] : v.fr;
      if (!inBook[k]) inBook[k] = l.n;
    }
    const kindOf = v => { const c = D.get(v), n = c.special.present + c.special.pc + c.special.imparfait + c.special.futur; return c.group === 3 && n ? 'irr' : n ? 'spell' : 'reg'; };
    const TAG = { irr: bi('不规则', 'irregular'), spell: bi('拼写变化', 'spelling') };
    const counts = { irr: 0, spell: 0, reg: 0 };
    list.forEach(v => counts[kindOf(v)]++);
    const filter = store.get('vdfilter', 'all');
    main.innerHTML = `
      <p class="kicker" lang="fr">Les verbes</p>
      <h1 style="font-size:44px">${bi('动词词典', 'Verb dictionary')}</h1>
      <div class="toolbar"><a class="btn" href="#/verbes/practice">${bi('动词练习 · 动词错题本', 'Verb practice · mistake book')}${VSRS.due().length ? ` (${VSRS.due().length})` : ''}</a></div>
      <p class="hint-text" style="margin-top:8px">${bi('现在时、复合过去时、未完成过去时、简单将来时。蓝色是规则词尾，红色是特殊变化；点任意一行听发音。', 'Present, passé composé, imparfait and futur simple. Blue = regular ending, red = special form; tap any line to hear it.')}</p>
      <div class="verb-page">
        <aside class="verb-list">
          <input type="search" class="verb-search typed-recite" placeholder="${bi('搜索动词 / 中文 / 英文', 'Search verb / meaning')}" style="margin:0 0 10px">
          <div class="modes" style="margin-bottom:10px">
            <button class="mode" data-kind="all" aria-pressed="${filter === 'all'}">${bi('全部', 'All')} ${list.length}</button>
            <button class="mode" data-kind="irr" aria-pressed="${filter === 'irr'}">${bi('不规则', 'Irregular')} ${counts.irr}</button>
            <button class="mode" data-kind="book" aria-pressed="${filter === 'book'}">${bi('课本里的', 'In the book')} ${list.filter(v => inBook[v]).length}</button>
          </div>
          <ul>${list.map(v => {
            const k = kindOf(v), c = D.get(v);
            return `<li data-kind="${k}" data-book="${inBook[v] ? 1 : ''}" data-search="${esc(loose(v + ' ' + c.zh + ' ' + c.en))}"><button type="button" data-verb="${esc(v)}">
              <span class="vl-name"><span lang="fr">${esc(v)}</span>${TAG[k] ? `<span class="v-tag ${k}">${TAG[k]}</span>` : ''}${inBook[v] ? `<span class="v-tag book">L${inBook[v]}</span>` : ''}</span>
              <small>${G(c)}</small></button></li>`;
          }).join('')}</ul>
        </aside>
        <div class="verb-detail"></div>
      </div>`;
    const detail = $('.verb-detail', main);
    const show = (v, scroll) => {
      if (!D.get(v)) v = list.includes('être') ? 'être' : list[0];
      detail.innerHTML = D.tableHTML(v);
      $$('[data-verb]', main).forEach(b => b.classList.toggle('on', b.dataset.verb === v));
      history.replaceState(null, '', '#/verbes/' + encodeURIComponent(v));
      if (scroll && window.innerWidth < 800) detail.scrollIntoView({ behavior: 'smooth' });
    };
    $('.verb-list ul', main).addEventListener('click', e => { const b = e.target.closest('[data-verb]'); if (b) show(b.dataset.verb, true); });
    let kind = filter;
    const apply = () => {
      const q = loose($('.verb-search', main).value || '');
      $$('.verb-list li', main).forEach(li => {
        const ok = kind === 'all' || (kind === 'irr' ? li.dataset.kind === 'irr' : !!li.dataset.book);
        li.hidden = !ok || (q && !li.dataset.search.includes(q));
      });
    };
    $('.verb-search', main).addEventListener('input', apply);
    $$('[data-kind]', main).forEach(b => b.onclick = () => { kind = b.dataset.kind; store.set('vdfilter', kind); $$('[data-kind]', main).forEach(x => x.setAttribute('aria-pressed', x === b)); apply(); });
    apply();
    show(sel);
  }

  /* ---------- 闪卡: flashcards on a spaced schedule (again today · 1 · 3 · 7 · 14 · 30 days), for every word, not only mistakes ---------- */
  const FC = {
    GAP: [0, 1, 3, 7, 14, 30],
    all() { return store.get('fc', {}); },
    id: (b, n, fr) => `${b}|${n}|${fr}`,
    // r: 0 forgot · 1 hard · 2 good · 3 easy
    next(e, r) {
      const b = e ? e.b : 0, top = this.GAP.length - 1;
      const nb = r === 0 ? 0 : r === 1 ? Math.max(1, b - 1) : Math.min(top, b + (r === 3 ? 2 : 1) + (e ? 0 : r === 3 ? 1 : 0));
      return { b: nb, d: nb ? addDays(this.GAP[nb]) : dayStr(), n: (e ? e.n : 0) + 1 };
    },
    rate(id, r) { const db = this.all(); db[id] = this.next(db[id], r); store.set('fc', db); },
    days: (e, r) => FC.GAP[FC.next(e, r).b],
    due() { const t = dayStr(); return Object.entries(this.all()).filter(([, e]) => e.d <= t).map(([id]) => id); },
    // cards of one leçon: what is due first, then new words, at most `cap` per round
    lessonItems(book, lecon, cap = 20) {
      const db = this.all(), t = dayStr(), mk = v => ({ id: this.id(book.id, lecon.n, v.fr), book: book.id, n: lecon.n, v });
      const due = lecon.vocab.filter(v => db[this.id(book.id, lecon.n, v.fr)] && db[this.id(book.id, lecon.n, v.fr)].d <= t).map(mk);
      const fresh = lecon.vocab.filter(v => !db[this.id(book.id, lecon.n, v.fr)]).map(mk);
      return { due, fresh, round: [...shuffle(due), ...fresh].slice(0, cap) };
    },
  };
  const fcWhen = (e, r) => { const d = FC.days(e, r); return d ? bi(`${d} 天后`, d === 1 ? 'in 1 day' : `in ${d} days`) : bi('今天再来', 'again today'); };

  function fcRun(box, items, onEnd) {
    const dir = () => store.get('fcdir', 'zh2fr');
    let queue = items.slice(), i = 0, flipped = false;
    const tally = [0, 0, 0, 0];
    const draw = () => {
      if (i >= queue.length) {
        const n = tally.reduce((a, b) => a + b, 0);
        box.innerHTML = `<div class="drill summary"><p class="kicker" lang="fr">Bilan</p><div class="score">${n}</div>
          <p>${bi('张卡片过了一遍', 'cards done')} · ${bi('忘了', 'Forgot')} ${tally[0]} · ${bi('模糊', 'Hard')} ${tally[1]} · ${bi('记得', 'Good')} ${tally[2]} · ${bi('很熟', 'Easy')} ${tally[3]}</p>
          <p class="hint-text">${bi('「忘了」的卡片今天稍后还会再出现；其他的会按间隔再来。', 'Cards you forgot come back later today; the others return after their interval.')}</p>
          <div class="drill-actions" style="justify-content:center"><button class="btn" id="fc-end">${bi('完成', 'Done')}</button></div></div>`;
        $('#fc-end', box).onclick = onEnd;
        return;
      }
      const it = queue[i], v = it.v, d = dir(), e = FC.all()[it.id]; flipped = false;
      const fr = `<div class="fc-fr${gx(v.pos)}" lang="fr">${playBtn(forms(v.fr).say, 'big')} ${artHint(v)}<b>${frHTML(v.fr)}</b></div>`;
      const mean = `<div class="pmean fc-mean">${MEAN(v)}</div><div class="ppos"><span class="pos ${gender(v.pos) ? 'g-' + gender(v.pos) : ''}">${esc(v.pos)}</span>${v.g ? ' · ' + esc(tr(v.g)) : ''}</div>`;
      const front = d === 'zh2fr' ? mean : d === 'fr2zh' ? fr : `<div class="fc-listen">${playBtn(forms(v.fr).say, 'big')}<div class="ppos">${bi('听一听，想想是哪个词', 'Listen — which word is it?')}</div></div>`;
      const back = (d === 'zh2fr' ? fr : d === 'fr2zh' ? mean : fr + mean) + tipBox(wordTip(it.n, v)) + exBox(v)
        + (hasDeep(v.fr) ? `<button class="deep-btn lc-deep" data-deep="${esc(v.fr)}">${bi('看详解', 'In-depth card')}</button>` : '');
      box.innerHTML = `<div class="drill fc">
        <div class="count">${i + 1} / ${queue.length}</div><div class="bar"><i style="width:${i / queue.length * 100}%"></i></div>
        <div class="fc-card" id="fc-card" tabindex="0"><div class="fc-front">${front}</div>
          <div class="fc-back" id="fc-back" hidden>${back}</div></div>
        <div class="toolbar fc-flip"><button class="btn" id="fc-show">${bi('看答案', 'Show answer')} <kbd>Space</kbd></button></div>
        <div class="fc-rate" id="fc-rate" hidden>${[0, 1, 2, 3].map(r => `<button class="btn fc-r${r}" data-r="${r}"><b>${[bi('忘了', 'Forgot'), bi('模糊', 'Hard'), bi('记得', 'Good'), bi('很熟', 'Easy')][r]}</b><small>${fcWhen(e, r)}</small><kbd>${r + 1}</kbd></button>`).join('')}</div>
        <div class="kbd" style="margin-top:12px;display:flex;gap:6px;flex-wrap:wrap;align-items:center">${bi('卡片方向', 'Direction')}：
          ${[['zh2fr', bi('意思 → 法语', 'Meaning → French')], ['fr2zh', bi('法语 → 意思', 'French → meaning')], ['listen', bi('听音 → 法语', 'Sound → French')]].map(([k, l]) => `<button class="mode" data-d="${k}" aria-pressed="${d === k}">${l}</button>`).join('')}</div></div>`;
      $$('[data-d]', box).forEach(b => b.onclick = () => { store.set('fcdir', b.dataset.d); draw(); });
      if (d !== 'zh2fr') setTimeout(() => TTS.say(forms(v.fr).say), 200);
      const flip = () => {
        if (flipped) return; flipped = true;
        $('#fc-back', box).hidden = false; $('#fc-rate', box).hidden = false; $('.fc-flip', box).hidden = true;
        if (d === 'zh2fr') TTS.say(forms(v.fr).say);
      };
      const rate = r => {
        if (!flipped) return;
        FC.rate(it.id, r); tally[r]++;
        if (r >= 2) XP.gain(1, bi('闪卡', 'Flashcard'));
        if (r === 0) queue.splice(Math.min(queue.length, i + 4), 0, it);   // comes back a few cards later
        i++; draw();
      };
      $('#fc-show', box).onclick = flip;
      $('#fc-card', box).onclick = e => { if (!e.target.closest('button')) flip(); };
      $$('[data-r]', box).forEach(b => b.onclick = () => rate(+b.dataset.r));
      box._fc = { flip, rate };
    };
    const key = e => {
      if (!box.isConnected) return document.removeEventListener('keydown', key);
      if (document.querySelector('.deep-ov') || /INPUT|TEXTAREA/.test(document.activeElement.tagName) || !box._fc || i >= queue.length) return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!flipped) box._fc.flip(); }
      else if (/^[1-4]$/.test(e.key)) { e.preventDefault(); box._fc.rate(+e.key - 1); }
    };
    document.addEventListener('keydown', key);
    draw();
  }

  // the flashcard tab of one leçon
  function fcLesson(ctx, box) {
    const { due, fresh, round } = FC.lessonItems(ctx.book, ctx.lecon);
    const total = ctx.lecon.vocab.length, seen = total - fresh.length;
    box.innerHTML = `<div class="drill summary"><p class="kicker" lang="fr">Cartes</p><h2 style="font-size:30px;margin-bottom:10px">${bi('单词闪卡', 'Word flashcards')}</h2>
      <p class="hint-text" style="margin:0 0 14px">${bi('看到意思，想一想法语怎么说，再翻面对答案，按记得的程度点一个按钮：忘了的今天还会再出现，记得的隔 1、3、7、14、30 天再来。不用打字，一次 20 张。', 'See the meaning, try to recall the French, flip the card and press how well you knew it. Forgotten cards come back today; the rest return after 1, 3, 7, 14, 30 days. No typing — 20 cards a round.')}</p>
      <p class="kbd">${bi(`这一课 ${total} 个词：已经学过 ${seen} 个，今天到期 ${due.length} 个，还没看过 ${fresh.length} 个`, `${total} words: ${seen} studied, ${due.length} due today, ${fresh.length} not seen yet`)}</p>
      ${round.length ? `<button class="btn" id="fc-go">${bi(`开始（${round.length} 张）`, `Start (${round.length} cards)`)}</button>`
        : `<p class="notice">${bi('今天这一课的闪卡都做完了 ✓', 'All of this leçon\'s cards are done for today ✓')}</p><button class="btn ghost" id="fc-all">${bi('不管日程，全部再过一遍', 'Go through all of them anyway')}</button>`}</div>`;
    const go = items => fcRun(box, items, () => fcLesson(ctx, box));
    if ($('#fc-go', box)) $('#fc-go', box).onclick = () => go(round);
    if ($('#fc-all', box)) $('#fc-all', box).onclick = () => go(shuffle(ctx.lecon.vocab.map(v => ({ id: FC.id(ctx.book.id, ctx.lecon.n, v.fr), book: ctx.book.id, n: ctx.lecon.n, v }))).slice(0, 20));
  }

  // today's cards from every book
  function viewCards() {
    document.title = bi('今日闪卡', 'Flashcards today') + bi(' · 你好法语', ' · Hello French');
    const ids = FC.due(), items = [];
    for (const id of ids) {
      const [bid, n, ...rest] = id.split('|'), fr = rest.join('|'), book = findBook(bid), f = book && findLecon(book, +n), v = f && f.lecon.vocab.find(x => x.fr === fr);
      if (v) items.push({ id, book: bid, n: +n, v });
    }
    const round = shuffle(items).slice(0, 30), books = [...new Set(items.map(x => x.book))];
    main.innerHTML = `<p class="kicker" lang="fr">Cartes</p><h1 style="font-size:44px">${bi('今日闪卡', 'Flashcards today')}</h1>
      <div class="review-stats"><div><b>${items.length}</b><span>${bi('今天到期', 'Due today')}</span></div><div><b>${Object.keys(FC.all()).length}</b><span>${bi('学过的卡片', 'Cards studied')}</span></div></div>
      <div id="drill">${round.length ? `<div class="toolbar"><button class="btn" id="fc-go">${bi(`开始（${round.length} 张）`, `Start (${round.length} cards)`)}</button></div>`
        : `<p class="notice">${bi('今天没有到期的闪卡。到某一课的「词汇 → 闪卡」里开始新的一组吧。', 'No cards due today. Start a new round in any leçon under Vocabulary → Flashcards.')}</p>`}</div>`;
    if (round.length) $('#fc-go', main).onclick = () => Promise.all(books.map(loadDeep)).then(() => fcRun($('#drill', main), round, viewCards));
  }

  /* ---------- 动词练习 + 动词错题本: own mistake book for conjugations (same 1·2·4·7·15 day schedule) ---------- */
  const VSRS = {
    all() { return store.get('vsrs', {}); },
    save(db) { store.set('vsrs', db); },
    id: q => `${q.verb}|${q.t}|${q.i}`,
    miss(q, typed = '') {
      const db = this.all(), id = this.id(q), old = db[id] || { right: 0, wrong: 0, first: dayStr() };
      let tries = old.tries || [];
      const t = String(typed || '').trim();
      if (t && !tries.some(x => x.t === t)) tries = [{ t, d: dayStr() }, ...tries].slice(0, 3);
      db[id] = { ...old, verb: q.verb, t: q.t, i: q.i, box: 0, due: addDays(1), wrong: old.wrong + 1, last: dayStr(), done: false, tries };
      this.save(db);
    },
    // a right answer only moves the schedule on when the item was due
    hit(q) {
      const db = this.all(), e = db[this.id(q)];
      if (!e || e.done || e.due > dayStr()) return;
      e.right++; e.last = dayStr(); e.box = Math.min(e.box + 1, GAPS.length);
      if (e.box >= GAPS.length) e.done = true; else e.due = addDays(GAPS[e.box]);
      this.save(db);
    },
    again(q) {
      const db = this.all(), e = db[this.id(q)];
      if (!e) return;
      e.box = 0; e.due = addDays(1); e.last = dayStr(); e.done = false; this.save(db);
    },
    remove(id) { const db = this.all(); delete db[id]; this.save(db); },
    active() { return Object.entries(this.all()).filter(([, e]) => !e.done).map(([id, e]) => ({ id, ...e })); },
    due() { const t = dayStr(); return this.active().filter(e => e.due <= t); },
  };
  const VP_PERSON = ["je / j'", 'tu', 'il / elle / on', 'nous', 'vous', 'ils / elles'];
  const vpLine = q => { const c = window.VERBDICT.get(q.verb); return c ? c.lines[q.t][q.i] : ''; };
  const vpSay = line => line.replace('il/elle/on', 'il').replace('ils/elles', 'ils');
  // "il/elle/on est" → il est · elle est · on est · est
  function vpAccept(line) {
    const m = line.match(/^(je |j'|tu |il\/elle\/on |nous |vous |ils\/elles )(.*)$/), subj = m ? m[1] : '', rest = m ? m[2] : line;
    const subs = subj === 'il/elle/on ' ? ['il ', 'elle ', 'on '] : subj === 'ils/elles ' ? ['ils ', 'elles '] : [subj];
    return [...subs.map(s => s + rest), rest, line];   // `line` itself too: the answer shown reads "il/elle/on est"
  }
  function vpCheck(val, line) {
    const a = norm(val); if (!a) return 'empty';
    const acc = vpAccept(line).map(norm);
    if (acc.includes(a)) return 'ok';
    if (acc.map(strip).includes(strip(a))) return settings.lenient ? 'ok' : 'accent';
    return 'bad';
  }
  const vpTense = id => window.VERBDICT.TENSES.find(x => x.id === id);
  const vpMean = c => L() === 'en' ? c.en : c.zh;
  // verb mistakes as items of the daily mistake book (kind 'verb'; fr = the form that is asked for)
  const verbItems = list => list.filter(e => window.VERBDICT && window.VERBDICT.get(e.verb) && vpTense(e.t)).map(e => ({ ...e, kind: 'verb', fr: vpLine(e) }));
  const vpDefaults = { verbs: ['être', 'avoir', 'faire'], tenses: ['present'], mode: 'one' };
  const vpPref = () => ({ ...vpDefaults, ...store.get('vprefs', {}) });

  function viewVerbPractice() {
    const D = window.VERBDICT;
    if (!D) { main.innerHTML = '<p class="notice">动词词典没有加载。</p>'; return; }
    document.title = bi('动词练习', 'Verb practice') + bi(' · 你好法语', ' · Hello French');
    let pref = vpPref();
    const irregular = D.list().filter(v => { const c = D.get(v); return c.special.present + c.special.pc + c.special.imparfait + c.special.futur > 0; })
      .sort((a, b) => (['être', 'avoir', 'faire', 'aller'].indexOf(b) + 1) - (['être', 'avoir', 'faire', 'aller'].indexOf(a) + 1) || a.localeCompare(b, 'fr'));
    const draw = () => {
      const act = VSRS.active(), due = VSRS.due(), doneN = Object.values(VSRS.all()).filter(e => e.done).length, today = dayStr();
      const pickN = pref.verbs.length * pref.tenses.length * 6;
      main.innerHTML = `
        <p class="kicker" lang="fr">Les verbes</p>
        <h1 style="font-size:44px">${bi('动词练习', 'Verb practice')}</h1>
        <div class="toolbar"><a class="btn ghost small" href="#/verbes">‹ ${bi('动词词典', 'Verb dictionary')}</a></div>
        <p class="hint-text" style="margin-top:8px">${bi('写错的变位会进「动词错题本」，也会出现在每天的错题本里：第二天出现，答对后隔 2、4、7、15 天再复习，连续答对 5 次就算掌握。', 'Wrong forms go to the verb mistake book and show up in the daily mistake book too: back tomorrow, then after 2, 4, 7 and 15 days; 5 right answers in a row and it is learned.')}</p>
        <div class="review-stats">
          <div><b>${due.length}</b><span>${bi('今天到期', 'Due today')}</span></div>
          <div><b>${act.length}</b><span>${bi('还在复习', 'In review')}</span></div>
          <div><b>${doneN}</b><span>${bi('已掌握', 'Learned')}</span></div>
        </div>
        <div class="toolbar">${due.length ? `<button class="btn" id="vp-due">${bi(`开始今天的复习（${due.length}）`, `Review today's mistakes (${due.length})`)}</button>` : `<span class="btn ghost" aria-disabled="true">${bi('今天没有要复习的', 'Nothing due today')}</span>`}
          ${act.length && !due.length ? `<button class="btn ghost" id="vp-early">${bi('提前复习全部', 'Review all early')}</button>` : ''}</div>
        <section class="unit"><div class="unit-title"><h2>${bi('自己选着练', 'Choose what to practise')}</h2></div>
          <p class="kbd" style="margin:0 0 6px">${bi('动词', 'Verbs')}</p>
          <div class="modes"><button class="mode" data-set="efa" aria-pressed="${pref.verbs.join() === 'être,avoir,faire'}">être · avoir · faire</button>
            <button class="mode" data-set="irr" aria-pressed="${pref.verbs.length === irregular.length}">${bi('全部不规则', 'All irregular')} ${irregular.length}</button></div>
          <div class="modes">${irregular.map(v => `<button class="mode" data-v="${esc(v)}" aria-pressed="${pref.verbs.includes(v)}" lang="fr">${esc(v)}</button>`).join('')}</div>
          <p class="kbd" style="margin:10px 0 6px">${bi('时态', 'Tenses')}</p>
          <div class="modes">${D.TENSES.map(t => `<button class="mode" data-t="${t.id}" aria-pressed="${pref.tenses.includes(t.id)}">${esc(t.fr)} <small>${esc(bi(t.zh, t.en))}</small></button>`).join('')}</div>
          <p class="kbd" style="margin:10px 0 6px">${bi('方式', 'Style')}</p>
          <div class="modes"><button class="mode" data-m="one" aria-pressed="${pref.mode === 'one'}">${bi('一题一题写', 'One form at a time')}</button>
            <button class="mode" data-m="table" aria-pressed="${pref.mode === 'table'}">${bi('整张变位表', 'Whole table')}</button></div>
          <div class="toolbar" style="margin-top:14px"><button class="btn" id="vp-go" ${pickN ? '' : 'disabled'}>${bi('开始练习', 'Start')}${pickN ? ` · ${pref.mode === 'one' ? pickN : pref.verbs.length * pref.tenses.length}` : ''}</button></div>
        </section>
        <section class="unit"><div class="unit-title"><h2>${bi('动词错题本', 'Verb mistake book')}</h2><span>${act.length}</span></div>
          ${act.length ? act.sort((a, b) => a.due.localeCompare(b.due)).map(e => { const line = vpLine(e), t = vpTense(e.t); return `<div class="err-row">
            <span class="err-kind">${esc(t.fr)}</span>
            <div class="err-body"><div lang="fr">${playBtn(vpSay(line))} ${esc(line)}</div><div class="lzh"><span lang="fr">${esc(e.verb)}</span> · ${esc(VP_PERSON[e.i])} · ${esc(vpMean(D.get(e.verb)))}</div>${(e.tries || []).length ? `<p class="err-tries">${bi('写成过', 'You wrote')}${CL()}${e.tries.map(x => `<s lang="fr">${esc(x.t)}</s>`).join(' ')}</p>` : ''}${verbTip(e.verb) ? `<div class="err-tip">${verbTip(e.verb)}</div>` : ''}</div>
            <span class="err-meta">${bi('错', 'Missed')} ${e.wrong}<br>${e.due <= today ? `<b class="w-miss">&nbsp;${bi('今天', 'Today')}&nbsp;</b>` : e.due.slice(5).replace('-', '/')}</span>
            <button class="err-del" data-id="${esc(e.id)}" title="${bi('移出错题本', 'Remove')}" aria-label="${bi('移出错题本', 'Remove')}">×</button></div>`; }).join('')
            : `<p class="notice">${bi('动词错题本还是空的。练几遍，写错的变位会自动出现在这里。', 'No verb mistakes yet. Practise a few rounds — wrong forms appear here automatically.')}</p>`}</section>`;
      const save = () => store.set('vprefs', pref);
      const toggle = (arr, x) => arr.includes(x) ? arr.filter(y => y !== x) : [...arr, x];
      $$('[data-v]', main).forEach(b => b.onclick = () => { pref.verbs = toggle(pref.verbs, b.dataset.v); save(); draw(); });
      $$('[data-t]', main).forEach(b => b.onclick = () => { pref.tenses = toggle(pref.tenses, b.dataset.t); save(); draw(); });
      $$('[data-m]', main).forEach(b => b.onclick = () => { pref.mode = b.dataset.m; save(); draw(); });
      $$('[data-set]', main).forEach(b => b.onclick = () => { pref.verbs = b.dataset.set === 'efa' ? ['être', 'avoir', 'faire'] : irregular.slice(); save(); draw(); });
      $$('.err-del', main).forEach(b => b.onclick = () => { VSRS.remove(b.dataset.id); draw(); });
      const run = (qs, title) => { main.innerHTML = `<div class="toolbar"><button class="btn ghost small" id="vp-back">‹ ${bi('返回', 'Back')}</button></div><div id="drill"></div>`; $('#vp-back', main).onclick = draw; vpDrill($('#drill', main), qs, title, draw); };
      if ($('#vp-due', main)) $('#vp-due', main).onclick = () => run(shuffle(due.map(e => ({ verb: e.verb, t: e.t, i: e.i }))), 'review');
      if ($('#vp-early', main)) $('#vp-early', main).onclick = () => run(shuffle(act.map(e => ({ verb: e.verb, t: e.t, i: e.i }))), 'review');
      $('#vp-go', main).onclick = () => {
        if (pref.mode === 'table') return run(shuffle(pref.verbs.flatMap(v => pref.tenses.map(t => ({ verb: v, t })))), 'table');
        run(shuffle(pref.verbs.flatMap(v => pref.tenses.flatMap(t => [0, 1, 2, 3, 4, 5].map(i => ({ verb: v, t, i }))))), 'one');
      };
    };
    draw();
  }

  // one form per question, or (kind 'table') a whole table per question
  function vpDrill(box, queue, kind, back) {
    const D = window.VERBDICT, table = kind === 'table';
    let i = 0, right = 0, answered = false, wrong = [];
    const head = q => `<span lang="fr">${esc(q.verb)}</span> · ${esc(bi(vpTense(q.t).zh, vpTense(q.t).en))}`;
    const draw = () => {
      if (i >= queue.length) {
        box.innerHTML = `<div class="drill summary"><p class="kicker" lang="fr">Bilan</p><div class="score">${right} / ${queue.length}</div>
          ${wrong.length ? `<ul>${wrong.map(q => `<li><span lang="fr">${table ? esc(q.verb) : esc(vpLine(q))}</span><span class="w-zh">${esc(vpTense(q.t).fr)}</span></li>`).join('')}</ul>` : `<p>${bi('全部正确，很棒。', 'All right — well done.')}</p>`}
          <div class="drill-actions" style="justify-content:center">${wrong.length ? `<button class="btn" id="again-wrong">${bi('只练错的', 'Only the wrong ones')}</button>` : ''}<button class="btn ghost" id="vp-end">${bi('回到动词练习', 'Back to verb practice')}</button></div></div>`;
        $('#vp-end', box).onclick = back;
        if (wrong.length) $('#again-wrong', box).onclick = () => vpDrill(box, shuffle(wrong), kind, back);
        return;
      }
      const q = queue[i], c = D.get(q.verb); answered = false;
      if (table) {
        const lines = c.lines[q.t];
        box.innerHTML = `<div class="drill"><div class="count">${i + 1} / ${queue.length}</div><div class="bar"><i style="width:${i / queue.length * 100}%"></i></div>
          <div class="prompt"><div class="pzh">${head(q)}</div><div class="ppos">${esc(vpMean(c))}</div></div>
          <div class="vp-table">${lines.map((l, k) => `<label class="vp-row"><span class="cp">${esc(VP_PERSON[k])}</span><input class="answer-in" data-k="${k}" lang="fr" autocomplete="off" autocapitalize="off" spellcheck="false"></label>`).join('')}</div>
          <div class="drill-actions"><button class="btn" id="vp-check">${bi('检查', 'Check')}</button><button class="btn ghost small" id="skip">${bi('不会，看答案', 'Show answers')}</button></div><div id="fb"></div></div>`;
        const ins = $$('.vp-table input', box); ins[0].focus();
        let stage = 'ask', pend = [];
        ins.forEach((inp, k) => inp.onkeydown = e => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          if (stage === 'done') { i++; draw(); return; }
          const nxt = stage === 'copy' ? pend.find(x => x.compareDocumentPosition(inp) & Node.DOCUMENT_POSITION_PRECEDING) : ins[k + 1];
          nxt ? nxt.focus() : check();
        });
        const strictOk = (val, line) => vpAccept(line).map(norm).includes(norm(val));
        const check = (give = false) => {
          if (stage === 'done') { i++; draw(); return; }
          if (stage === 'copy') {
            // wrong rows were cleared: each has to be copied right before going on
            pend.forEach(inp => {
              if (inp.readOnly) return;
              if (strictOk(inp.value, c.lines[q.t][+inp.dataset.k])) { inp.classList.remove('bad', 'accent', 'shake'); inp.classList.add('ok', 'copied'); inp.readOnly = true; }
              else { inp.classList.remove('shake'); void inp.offsetWidth; inp.classList.add('shake'); }
            });
            const left = pend.filter(x => !x.readOnly);
            if (left.length) { left[0].focus(); return; }
            stage = 'done'; $('#vp-check', box).textContent = bi('下一个', 'Next') + ' ›'; $('#skip', box).disabled = true;
            return;
          }
          let good = 0;
          ins.forEach((inp, k) => {
            const line = c.lines[q.t][k], r = give ? 'bad' : vpCheck(inp.value, line), qq = { verb: q.verb, t: q.t, i: k };
            if (r === 'ok') { good++; VSRS.hit(qq); inp.classList.add('ok'); inp.readOnly = true; }
            else { VSRS.miss(qq, give ? '' : inp.value); inp.classList.add(r === 'accent' ? 'accent' : 'bad'); inp.insertAdjacentHTML('afterend', `<span class="cloze-fix" lang="fr">${esc(line)}</span>`); pend.push(inp); }
          });
          if (good === 6) right++; else wrong.push(q);
          XP.gain(good, bi('变位正确', 'Conjugation right'));
          TTS.say(c.lines[q.t].map(vpSay).join(', '));
          if (!pend.length) { stage = 'done'; $('#vp-check', box).textContent = bi('下一个', 'Next') + ' ›'; return; }
          // clear the wrong spellings; the right form has to be typed in before moving on
          stage = 'copy'; $('#skip', box).disabled = true;
          pend.forEach(inp => { inp.value = ''; inp.placeholder = bi('抄一遍正确答案…', 'Copy the right answer…'); });
          pend[0].focus();
          $('#vp-check', box).textContent = bi('检查抄写', 'Check my copies');
          $('#fb', box).innerHTML = `<p class="copy-note">${bi('红色的写错了：照着旁边的正确答案，把它们抄一遍才能继续', 'The red ones were wrong — copy the right forms next to them to go on')}</p>`;
        };
        $('#vp-check', box).onclick = () => check(); $('#skip', box).onclick = () => check(true);
        return;
      }
      const line = vpLine(q);
      box.innerHTML = `<div class="drill"><div class="count">${i + 1} / ${queue.length}</div><div class="bar"><i style="width:${i / queue.length * 100}%"></i></div>
        <div class="prompt"><div class="pzh" lang="fr" style="font-family:var(--serif)">${esc(q.verb)} · <b>${esc(VP_PERSON[q.i])}</b></div><div class="ppos">${esc(vpMean(c))} · ${esc(vpTense(q.t).fr)} <small>${esc(bi(vpTense(q.t).zh, vpTense(q.t).en))}</small></div></div>
        <input class="answer-in" id="ans" lang="fr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${bi('例如：nous parlons', 'e.g. nous parlons')}">
        <div class="drill-actions"><button class="btn ghost small" id="skip">${bi('不会，看答案', 'Show answer')}</button><span class="spacer"></span><span class="kbd"><kbd>Enter</kbd> ${bi('检查 / 下一个', 'check / next')}</span></div>
        <div id="fb"></div></div>`;
      const inp = $('#ans', box); inp.focus();
      let stage = 'ask';
      // after a mistake: copy the right answer before moving on
      const copyCheck = () => {
        if (!vpAccept(line).map(norm).includes(norm(inp.value))) { inp.classList.remove('shake'); void inp.offsetWidth; inp.classList.add('shake'); return; }
        stage = 'done'; answered = true; inp.classList.add('copied'); inp.readOnly = true;
        const n = $('#copy-note', box); if (n) n.innerHTML = `✓ ${bi('好，就是这个样子。按 Enter 继续', 'That\'s the one. Press Enter to go on')}`;
      };
      const check = (give = false) => {
        const val = inp.value; if (!val.trim() && !give) return;
        answered = true;
        const r = give ? 'bad' : vpCheck(val, line), good = r === 'ok';
        if (good) { right++; VSRS.hit(q); XP.gain(1, bi('变位正确', 'Conjugation right')); } else { VSRS.miss(q, give ? '' : val); wrong.push(q); }
        $('#fb', box).innerHTML = `<div class="feedback ${good ? 'ok' : r === 'accent' ? 'accent' : 'bad'}"><span class="lab">${good ? bi('正确', 'Right') : r === 'accent' ? bi('差一点：注意重音符号', 'Almost — check the accents') : bi('正确答案', 'The answer')}</span>
          <div class="ans" lang="fr">${playBtn(vpSay(line))} ${esc(line)}</div>${!good && !give && val.trim() ? dysCompare(line, val.trim()) : ''}
          <div class="tip"><span class="tip-lab">${bi('记忆提示', 'Tip')}</span>${verbTip(q.verb)}</div>
          ${good ? '' : `<p class="copy-note" id="copy-note">${bi('照着上面的正确答案，在输入框里抄一遍才能继续', 'Copy the right answer above into the box to go on')}</p>`}</div>`;
        TTS.say(vpSay(line));
        if (good) setTimeout(() => { if (answered && queue[i] === q) { i++; draw(); } }, 1400);
        else { stage = 'copy'; answered = false; inp.value = ''; inp.placeholder = bi('抄一遍正确答案…', 'Copy the right answer…'); inp.focus(); $('#skip', box).disabled = true; }
      };
      inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (stage === 'copy') copyCheck(); else answered ? (i++, draw()) : check(); } };
      $('#skip', box).onclick = () => check(true);
    };
    draw();
  }

  /* ---------- 《法语发音》: the pronunciation book ---------- */
  const SB = () => window.SOUNDS;
  const sLessons = () => SB().units.flatMap(u => u.lessons.map(l => ({ ...l, unit: u })));
  const sFind = id => sLessons().find(l => l.id === id);
  const gloss = s => { const [w, zh, en] = String(s).split('|'); return { w, zh: zh || '', en: en || '' }; };
  const sProg = id => store.get('sons:' + id, {});
  function sSave(id, part, score) { const p = sProg(id); p[part] = Math.max(p[part] || 0, Math.round(score * 100) / 100); store.set('sons:' + id, p); }
  const tl = o => esc(L() === 'en' ? (o.te || o.t) : o.t);
  const txt = (zh, en) => G({ zh, en });
  // every word a lesson uses, with the answer it belongs to
  function sItems(l) {
    if (l.quiz.type === 'spell') return l.spell.flatMap(r => r.ex.map(e => ({ ...gloss(e), a: r.sp })));
    if (l.quiz.type === 'pair') return l.quiz.items.map(([e, a]) => ({ ...gloss(e), a }));
    return [];
  }
  const sOptions = l => l.quiz.type === 'spell' ? l.spell.map(r => ({ k: r.sp, label: r.sp + (r.say ? ' ' + r.say : '') })) : (l.options || []);
  const partnerOf = (l, w) => { for (const p of l.pairs || []) { if (p[0] === w) return p[1]; if (p[1] === w) return p[0]; } return null; };

  function soundCover(tag = 'a') {
    return `<${tag} class="cover sons" ${tag === 'a' ? 'href="#/sons"' : ''} aria-label="${esc(SB().title)}">
      <div class="c-zh">${bi('法语<br>发音', 'French<br>sounds')}</div><div class="c-fr" lang="fr">${esc(SB().fr)}</div><div class="c-num" lang="fr">ɛ̃</div>
      <svg viewBox="0 0 200 90" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" aria-hidden="true">
        <path d="M20 70 Q40 20 60 70 T100 70 T140 70 T180 70" /><path d="M20 80 Q50 50 80 80 T140 80 T200 80" stroke-width=".7"/>
        <path d="M150 20 q8 -8 16 0 q-8 10 -16 0z M170 34 q6 -6 12 0 q-6 8 -12 0z" stroke-width=".8"/>
      </svg></${tag}>`;
  }

  function viewSounds() {
    const B = SB();
    document.title = B.title + ' · ' + B.fr;
    main.innerHTML = `
      <div class="book-head">${soundCover('div')}<div><p class="kicker" lang="fr">${esc(B.fr)}</p><h1>${esc(B.title)}</h1>
        <p class="hint-text" style="margin:6px 0 0">${bi('字母、元音、鼻化元音、半元音、辅音、不发音字母与连读，以及最容易混的几组音。每课有口腔图、例词、辨音练习和听写。', 'Letters, vowels, nasals, semi-vowels, consonants, silent letters and liaison, and the pairs people mix up. Each lesson has a mouth diagram, example words, a listening quiz and a dictation.')}</p></div></div>
      ${B.units.map(u => `
        <section class="unit">
          <div class="unit-title"><h2>${tl(u)}</h2><span lang="fr">Partie ${u.n}</span></div>
          <div class="lecons">${u.lessons.map(l => {
            const p = sProg(l.id);
            const bar = (label, v) => `<div class="pbar ${v >= 0.999 ? 'done' : ''}"><span class="pl">${label}</span><span class="pt"><i style="width:${Math.round((v || 0) * 100)}%"></i></span><span class="pn">${v ? Math.round(v * 100) + '%' : '—'}</span></div>`;
            return `<a class="lecon-card" href="#/sons/${l.id}">${window.SKY_ART ? window.SKY_ART(sLessons().findIndex(x => x.id === l.id) + 5) : ''}
              <div class="n" lang="fr">${esc(l.ipa)}</div><h3 lang="fr">${tl(l)}</h3>
              <div class="prog">${bar(bi('辨音', 'Quiz'), p.quiz)}${bar(bi('听写', 'Dictée'), p.dict)}</div></a>`;
          }).join('')}</div>
        </section>`).join('')}`;
  }

  function viewSoundLesson(id, tab = 'learn') {
    const l = sFind(id);
    if (!l) { location.hash = '#/sons'; return; }
    const all = sLessons(), idx = all.findIndex(x => x.id === id), prev = all[idx - 1], next = all[idx + 1];
    document.title = `${l.ipa} · ${SB().title}`;
    const hasDict = l.quiz.type !== 'letter';
    main.innerHTML = `
      <header class="lecon-head"><p class="kicker">${tl(l.unit)}</p><h1 lang="fr">${esc(l.ipa)} <span class="sons-title">${tl(l)}</span></h1></header>
      <nav class="tabs" role="tablist">
        <button class="tab" data-st="learn" aria-selected="${tab === 'learn'}"><b>1</b>${bi('讲解', 'Learn')}</button>
        <button class="tab" data-st="quiz" aria-selected="${tab === 'quiz'}"><b>2</b>${l.quiz.type === 'letter' ? bi('听字母', 'Letters') : bi('辨音练习', 'Listening quiz')}</button>
        ${hasDict ? `<button class="tab" data-st="dict" aria-selected="${tab === 'dict'}"><b>3</b>${bi('听写', 'Dictation')}</button>` : ''}
      </nav>
      <section id="pane"></section>
      <div class="toolbar" style="margin-top:40px">
        ${prev ? `<a class="btn ghost small" href="#/sons/${prev.id}">‹ <span lang="fr">${esc(prev.ipa)}</span></a>` : ''}<span class="spacer"></span>
        ${next ? `<a class="btn ghost small" href="#/sons/${next.id}"><span lang="fr">${esc(next.ipa)}</span> ›</a>` : ''}
      </div>`;
    $$('[data-st]', main).forEach(b => b.onclick = () => { history.replaceState(null, '', `#/sons/${id}/${b.dataset.st}`); route(); });
    const pane = $('#pane');
    if (tab === 'quiz') sQuiz(l, pane);
    else if (tab === 'dict' && hasDict) sDict(l, pane);
    else sLearn(l, pane);
  }

  const chip = g => `<button class="wchip" data-say="${esc(g.w)}"><span lang="fr">${esc(g.w)}</span><small>${G(g)}</small></button>`;
  function sLearn(l, pane) {
    const mouths = (window.LESSON_MOUTH || {})[l.id] || [];
    let h = '';
    if (mouths.length && window.MOUTH_SVG) h += `<div class="mouths">${mouths.map(k => window.MOUTH_SVG(k, L())).join('')}</div>`;
    h += `<div class="sons-how">${txt(l.how, l.howEn)}</div>`;
    if (l.letters) h += `<div class="letters">${l.letters.map(([L1, name, ipa]) => `<button class="letter" data-say="${esc(name)}"><b lang="fr">${L1}</b><span lang="fr">${esc(name)}</span>${ipa ? `<small>${ipa}</small>` : ''}</button>`).join('')}</div>`;
    if (l.spell) h += `<div class="spell-table">${l.spell.map(r => `<div class="spell-row"><div class="sp" lang="fr">${esc(r.sp)}${r.say ? `<small>${esc(r.say)}</small>` : ''}</div>
      <div class="chips">${r.ex.map(e => chip(gloss(e))).join('')}</div></div>`).join('')}</div>`;
    if (l.options && l.quiz.items) {
      const items = sItems(l);
      h += `<div class="opt-cols">${l.options.map(o => `<div class="opt-col"><h3 lang="fr">${esc(L() === 'en' ? o.labelEn || o.label : o.label)}</h3>
        <div class="chips">${items.filter(it => it.a === o.k).map(chip).join('')}</div></div>`).join('')}</div>`;
    }
    if (l.pairs) h += `<h3 class="pairs-h">${bi('成对对比：两个词只差这一个音', 'Minimal pairs: the two words differ only in this sound')}</h3>
      <div class="pairs">${l.pairs.map(([a, b]) => `<div class="pair"><button class="wchip" data-say="${esc(a)}"><span lang="fr">${esc(a)}</span></button><span class="vs">↔</span>
        <button class="wchip" data-say="${esc(b)}"><span lang="fr">${esc(b)}</span></button>
        <button class="play" data-pair="${esc(a)}|${esc(b)}" title="${bi('连着听两个', 'Hear both')}">${ICON.play}</button></div>`).join('')}</div>`;
    h += `<div class="toolbar" style="margin-top:22px"><a class="btn" href="#/sons/${l.id}/quiz">${bi('开始辨音练习 ›', 'Start the quiz ›')}</a></div>`;
    pane.innerHTML = h;
    $$('[data-pair]', pane).forEach(b => b.onclick = e => { e.stopPropagation(); const [a, c] = b.dataset.pair.split('|'); speakSeq([a, c], () => { }); });
  }

  function sQuiz(l, pane) {
    if (l.quiz.type === 'letter') return sLetters(l, pane);
    const opts = sOptions(l);
    const queue = shuffle(sItems(l)).slice(0, 20);
    let i = 0, right = 0, answered = false;
    const draw = () => {
      if (i >= queue.length) {
        const sc = right / queue.length; sSave(l.id, 'quiz', sc);
        pane.innerHTML = `<div class="drill summary"><p class="kicker" lang="fr">Bilan</p><div class="score">${right} / ${queue.length}</div>
          <p>${sc >= 0.9 ? bi('耳朵已经分得很清楚了！', 'Your ear can tell them apart!') : bi('答错的那几组可以回「讲解」里成对多听几遍。', 'Go back to Learn and replay the pairs you missed.')}</p>
          <div class="drill-actions" style="justify-content:center"><button class="btn" id="again">${bi('再来一轮', 'Another round')}</button><a class="btn ghost" href="#/sons/${l.id}/dict">${bi('去听写 ›', 'Dictation ›')}</a></div></div>`;
        $('#again', pane).onclick = () => sQuiz(l, pane);
        return;
      }
      const it = queue[i]; answered = false;
      pane.innerHTML = `<div class="drill">
        <div class="count">${i + 1} / ${queue.length}</div><div class="bar"><i style="width:${i / queue.length * 100}%"></i></div>
        <div class="prompt">${playBtn(it.w, 'big')}
          <div class="ppos">${l.quiz.type === 'spell' ? `${bi('这个词用的是哪种写法？', 'Which spelling does this word use?')} · ${G(it)}` : bi('你听到的是哪个音？', 'Which sound do you hear?')}</div></div>
        <div class="choices">${opts.map((o, k) => `<button class="choice" data-k="${esc(o.k)}"><kbd>${k + 1}</kbd> <span lang="fr">${esc(L() === 'en' ? o.labelEn || o.label : o.label)}</span></button>`).join('')}</div>
        <div id="fb"></div>
        <p class="kbd" style="margin-top:12px">${bi('数字键选择 · 空格再听一次 · Enter 下一题', 'Number keys to choose · Space to replay · Enter for next')}</p></div>`;
      setTimeout(() => TTS.say(it.w), 250);
      $$('.choice', pane).forEach(b => b.onclick = () => answer(b.dataset.k));
    };
    const answer = k => {
      if (answered) return;
      answered = true;
      const it = queue[i], ok = k === it.a;
      if (ok) { right++; XP.gain(1, bi('辨音正确', 'Heard it right')); }
      else ERRS.quiz(l.id, it.w, k);
      $$('.choice', pane).forEach(b => { b.disabled = true; if (b.dataset.k === it.a) b.classList.add('ok'); else if (b.dataset.k === k) b.classList.add('bad'); });
      const p = partnerOf(l, it.w);
      $('#fb', pane).innerHTML = `<div class="feedback ${ok ? 'ok' : 'bad'}"><span class="lab">${ok ? bi('对了', 'Right') : bi('听错了，对比一下', 'Not quite — compare them')}</span>
        <div class="ans">${playBtn(it.w)} <span lang="fr">${esc(it.w)}</span> <span class="kbd">${G(it)}</span>
        ${p ? `<span class="vs">↔</span>${playBtn(p)} <span lang="fr">${esc(p)}</span>` : ''}</div></div>`;
      if (!ok && p) setTimeout(() => speakSeq([it.w, p], () => { }), 300);
    };
    const onKey = e => {
      if (!document.body.contains(pane) || !$('.choice', pane) && !$('.summary', pane)) return;
      if (e.target.matches('input, textarea')) return;
      const n = +e.key;
      if (n >= 1 && n <= opts.length && !answered) { e.preventDefault(); answer(opts[n - 1].k); }
      else if (e.key === ' ') { e.preventDefault(); if (queue[i]) TTS.say(queue[i].w); }
      else if (e.key === 'Enter' && answered) { e.preventDefault(); i++; draw(); }
    };
    document.addEventListener('keydown', onKey);
    const prevC = cleanup; cleanup = () => { document.removeEventListener('keydown', onKey); prevC && prevC(); };
    pane.addEventListener('click', e => { if (answered && e.target.closest('.feedback') === null && e.target.closest('.choices') && false) { } });
    draw();
    // tapping anywhere below the feedback moves on (handy on phones)
    pane.addEventListener('click', e => { if (answered && e.target.closest('#fb') && !e.target.closest('[data-say]')) { i++; draw(); } });
  }

  function sLetters(l, pane) {
    const queue = shuffle(l.letters);
    let i = 0, right = 0, answered = false;
    const draw = () => {
      if (i >= queue.length) {
        sSave(l.id, 'quiz', right / queue.length);
        pane.innerHTML = `<div class="drill summary"><p class="kicker" lang="fr">Bilan</p><div class="score">${right} / ${queue.length}</div>
          <div class="drill-actions" style="justify-content:center"><button class="btn" id="again">${bi('再来一轮', 'Another round')}</button></div></div>`;
        $('#again', pane).onclick = () => sLetters(l, pane);
        return;
      }
      const [Lt, name] = queue[i]; answered = false;
      pane.innerHTML = `<div class="drill"><div class="count">${i + 1} / ${queue.length}</div><div class="bar"><i style="width:${i / queue.length * 100}%"></i></div>
        <div class="prompt">${playBtn(name, 'big')}<div class="ppos">${bi('听字母的读音，写出这个字母', 'Hear the letter name and type the letter')}</div></div>
        <input class="answer-in" id="ans" maxlength="2" autocomplete="off" autocapitalize="characters" spellcheck="false" style="text-align:center;font-size:34px">
        <div id="fb"></div></div>`;
      const inp = $('#ans', pane); inp.focus();
      setTimeout(() => TTS.say(name), 250);
      inp.onkeydown = e => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (answered) { i++; draw(); return; }
        if (!inp.value.trim()) return;
        answered = true;
        const ok = inp.value.trim().toUpperCase() === Lt;
        if (ok) { right++; XP.gain(1, bi('字母正确', 'Letter right')); } else ERRS.quiz(l.id, Lt, inp.value.trim().toUpperCase());
        $('#fb', pane).innerHTML = `<div class="feedback ${ok ? 'ok' : 'bad'}"><span class="lab">${ok ? bi('对了', 'Right') : bi('正确答案', 'Answer')}</span>
          <div class="ans">${playBtn(name)} <b style="font-size:28px">${Lt}</b> <span lang="fr">« ${esc(name)} »</span></div></div>`;
      };
    };
    draw();
  }

  function sDict(l, pane) {
    const seen = new Set();
    const words = shuffle(sItems(l).filter(it => !seen.has(it.w) && seen.add(it.w))).slice(0, 15);
    let i = 0, right = 0, answered = false;
    const draw = () => {
      if (i >= words.length) {
        sSave(l.id, 'dict', right / words.length);
        pane.innerHTML = `<div class="drill summary"><p class="kicker" lang="fr">Bilan</p><div class="score">${right} / ${words.length}</div>
          <div class="drill-actions" style="justify-content:center"><button class="btn" id="again">${bi('再来一轮', 'Another round')}</button></div></div>`;
        $('#again', pane).onclick = () => sDict(l, pane);
        return;
      }
      const it = words[i]; answered = false;
      pane.innerHTML = `<div class="drill"><div class="count">${i + 1} / ${words.length}</div><div class="bar"><i style="width:${i / words.length * 100}%"></i></div>
        <div class="prompt">${playBtn(it.w, 'big')}<div class="ppos">${bi('听写这个词', 'Write the word you hear')}</div></div>
        <input class="answer-in" id="ans" lang="fr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${bi('用法语写…', 'Write in French…')}">
        <div class="drill-actions"><button class="btn ghost small" id="skip">${bi('不会，看答案', 'Show answer')}</button><span class="spacer"></span><span class="kbd"><kbd>Enter</kbd> ${bi('检查 / 下一个', 'check / next')}</span></div>
        <div id="fb"></div></div>`;
      const inp = $('#ans', pane); inp.focus();
      setTimeout(() => TTS.say(it.w), 250);
      const check = give => {
        if (!inp.value.trim() && !give) return;
        answered = true;
        const r = give ? 'bad' : checkWord(inp.value, it.w), ok = r === 'ok';
        if (ok) { right++; XP.gain(2, bi('听写正确', 'Dictation right')); } else if (!give) ERRS.typed(it.w, inp.value);
        $('#fb', pane).innerHTML = `<div class="feedback ${ok ? 'ok' : r === 'accent' ? 'accent' : 'bad'}"><span class="lab">${ok ? bi('完全正确', 'Perfect') : r === 'accent' ? bi('差一点：注意重音', 'Almost — check the accents') : bi('正确答案', 'Answer')}</span>
          <div class="ans">${playBtn(it.w)} <span lang="fr">${esc(it.w)}</span> <span class="kbd">${G(it)}</span></div></div>`;
      };
      inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); answered ? (i++, draw()) : check(false); } };
      $('#skip', pane).onclick = () => check(true);
    };
    draw();
  }

  /* ---------- error analysis: what kind of spelling mix-up each mistake is ---------- */
  const EXTRA_CLS = {
    accent: { t: '重音符号（é è ê à ç…）', te: 'Accents (é è ê à ç…)', lesson: 'accents' },
    muettes: { t: '漏写不发音的字母', te: 'Missing silent letters', lesson: 'muettes' },
    double: { t: '双写辅音（ll / ss / tt / nn…）', te: 'Double consonants (ll / ss / tt / nn…)', lesson: null },
    h: { t: '漏写 h', te: 'Missing h', lesson: 'h' },
    e_muet: { t: '漏写或多写 e', te: 'Missing or extra e', lesson: 'e_muet' },
    other: { t: '其他拼写错误', te: 'Other spelling mistakes', lesson: null },
  };
  const closest = (fr, val) => (forms(fr).accept.filter(x => !/[(/]/.test(x)).length ? forms(fr).accept.filter(x => !/[(/]/.test(x)) : forms(fr).accept).slice().sort((a, b) => levAny(norm(a), norm(val)) - levAny(norm(b), norm(val)))[0];
  const ERRS = {
    all() { return store.get('errs', []); },
    push(e) { const a = this.all(); a.push({ ...e, d: dayStr() }); store.set('errs', a.slice(-400)); },
    typed(correct, typed) {
      const c = norm(correct), t = norm(typed);
      if (!t || c === t || t.length > c.length + 6) return;
      this.push({ c: correct, t: typed.trim() });
    },
    quiz(lesson, word, chosen) { this.push({ q: lesson, c: word, t: chosen }); },
    // pair up missing and extra words of a sentence attempt and log the close ones
    sentence(target, input) {
      const d = diff(target, input), T = tokens(target);
      const miss = T.filter((_, k) => d.st[k] === 'miss');
      d.extra.forEach((x, k) => { const m = miss[k]; if (m && levAny(loose(m), loose(x)) <= Math.max(2, m.length / 2)) this.typed(m, x); });
    },
  };
  function levAny(a, b) {
    const d = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } }
    return d[b.length];
  }
  let RULES = null;
  function rules() {
    if (RULES) return RULES;
    RULES = [];
    for (const c of window.CONFUSIONS || []) {
      const add = (x, y) => { if (x !== y) RULES.push([x, y, c.id]); };
      if (c.group) for (const x of c.group) for (const y of c.group) add(x, y);
      if (c.a) for (const x of c.a) for (const y of c.b) { add(x, y); add(y, x); }
      if (c.pairs) for (const [x, y] of c.pairs) { add(x, y); add(y, x); }
    }
    return RULES;
  }
  function edits(s) {
    const out = [];
    for (const [x, y, id] of rules()) {
      let p = s.indexOf(x);
      while (p >= 0) { out.push([s.slice(0, p) + y + s.slice(p + x.length), id]); p = s.indexOf(x, p + 1); }
    }
    const m = s.match(/(ent|es|[estdxzp])$/);
    if (m) out.push([s.slice(0, -m[0].length), 'muettes']);
    if (s.startsWith('h')) out.push([s.slice(1), 'h']);
    for (let p = 0; p < s.length; p++) {
      if (s[p] === s[p + 1] && /[bcdfglmnprst]/.test(s[p])) out.push([s.slice(0, p) + s.slice(p + 1), 'double']);
      if (/[bcdfglmnprst]/.test(s[p]) && s[p] !== s[p + 1] && s[p] !== s[p - 1] && p > 0) out.push([s.slice(0, p) + s[p] + s.slice(p), 'double']);
      if (s[p] === 'e') out.push([s.slice(0, p) + s.slice(p + 1), 'e_muet']);
    }
    return out;
  }
  const DETECT = {};
  function detect(correct, typed) {
    const c = norm(correct), t = norm(typed), key = c + '|' + t;
    if (DETECT[key]) return DETECT[key];
    let res = [];
    if (c === t) res = [];
    else if (strip(c) === strip(t)) res = ['accent'];
    else {
      const goal = s => s === t || strip(s) === strip(t);
      const accentToo = s => s !== t ? ['accent'] : [];
      const d0 = levAny(c, t);
      let found = null;
      for (const [s1, id1] of edits(c)) {
        if (goal(s1)) { found = [id1, ...accentToo(s1)]; break; }
      }
      if (!found) {
        outer: for (const [s1, id1] of edits(c)) {
          if (levAny(s1, t) >= d0) continue;
          for (const [s2, id2] of edits(s1)) if (goal(s2)) { found = [...new Set([id1, id2, ...accentToo(s2)])]; break outer; }
        }
      }
      res = found || ['other'];
    }
    return (DETECT[key] = res);
  }
  function analyseErrors() {
    const conf = Object.fromEntries((window.CONFUSIONS || []).map(c => [c.id, c]));
    const byQuizLesson = {};
    const tally = {};
    const add = (id, ex) => { const e = tally[id] = tally[id] || { id, n: 0, ex: [] }; e.n++; if (ex && e.ex.length < 5 && !e.ex.some(x => x.c === ex.c && x.t === ex.t)) e.ex.push(ex); };
    for (const e of ERRS.all()) {
      if (e.q) {
        const c = (window.CONFUSIONS || []).find(x => x.lesson === e.q);
        add(c ? c.id : 'q:' + e.q, { c: e.c, t: e.t, quiz: true });
        byQuizLesson[e.q] = true;
      } else detect(e.c, e.t).forEach(id => add(id, { c: e.c, t: e.t }));
    }
    return Object.values(tally).map(x => {
      let meta;
      if (x.id.startsWith('q:')) { const l = sFind(x.id.slice(2)); meta = { t: l ? l.t : x.id, te: l ? l.te : x.id, lesson: l && l.id }; }
      else meta = conf[x.id] || EXTRA_CLS[x.id] || EXTRA_CLS.other;
      return { ...x, ...meta };
    }).sort((a, b) => (a.id === 'other') - (b.id === 'other') || b.n - a.n);
  }
  function errorAnalysisHTML() {
    const rows = analyseErrors();
    if (!rows.length) return `<section class="unit"><div class="unit-title"><h2>${bi('易错分析', 'Mistake patterns')}</h2></div>
      <p class="hint-text" style="margin:0">${bi('写错的单词会在这里按类型统计，比如「au 写成 eu」，并链接到《法语发音》里对应的练习。多做几次默写就会出现。', 'Your misspellings will be grouped here by type — e.g. "au written as eu" — with a link to the matching lesson in the pronunciation book. Do a few dictations and they will appear.')}</p></section>`;
    const max = rows[0].n, open = localStorage.getItem('nh:eaFold') !== '1';
    return `<section class="unit"><details class="ea-fold" ${open ? 'open' : ''} ontoggle="try{localStorage.setItem('nh:eaFold',this.open?'0':'1')}catch(e){}">
      <summary class="unit-title"><h2>${bi('易错分析', 'Mistake patterns')}</h2><span>${bi('你最常把什么写成什么', 'What you most often write instead')}</span><i class="ea-chev" aria-hidden="true">▾</i></summary>
      <div class="err-ana">${rows.map(r => `<div class="ea-row">
        <div class="ea-head"><b lang="fr">${tl(r)}</b><span class="ea-n">${r.n} ${bi('次', 'times')}</span>
          ${r.lesson ? `<a class="btn ghost small" href="#/sons/${r.lesson}/quiz">${bi('去练习 ›', 'Practise ›')}</a>` : ''}</div>
        <div class="ea-bar"><i style="width:${Math.max(6, r.n / max * 100)}%"></i></div>
        <div class="ea-ex">${r.ex.map(x => x.quiz ? `<span lang="fr">${esc(x.c)} <small>${bi('选了', 'chose')} ${esc(x.t)}</small></span>`
          : `<span lang="fr"><s>${esc(x.t)}</s> → ${esc(x.c)}</span>`).join('')}</div>
      </div>`).join('')}</div></details></section>`;
  }

  /* ---------- tools: quick lookup (overlay) and translation ---------- */
  let LOOKUP = null;
  function lookupIndex() {
    if (LOOKUP) return LOOKUP;
    const items = [], forms2inf = {};
    const bare = fr => loose(fr).replace(/\([^)]*\)/g, '').replace(/^(le |la |les |l'|un |une |des )/, '').trim();
    const have = new Set();
    for (const b of BOOKS) for (const u of b.units) for (const l of u.lecons) for (const v of l.vocab) {
      if (b.wordsOnly && have.has(bare(v.fr))) continue;
      have.add(bare(v.fr));
      items.push({ fr: v.fr, zh: v.zh, en: v.en, pos: v.pos, src: 'book', book: b.id, n: l.n, v });
    }
    if (window.SOUNDS) for (const l of sLessons()) for (const it of sItems(l)) if (!items.some(x => x.fr === it.w)) items.push({ fr: it.w, zh: it.zh, en: it.en, src: 'sons', lesson: l.id });
    const D = window.VERBDICT;
    if (D) for (const k of D.list()) {
      const c = D.get(k);
      if (!items.some(x => x.fr.replace(/\s*\((se|s')\)/, '') === c.base && x.src === 'book')) items.push({ fr: k, zh: c.zh, en: c.en, pos: 'v.', src: 'verb', verb: k });
      for (const t of ['present', 'imparfait', 'futur']) c.forms[t].forEach((f, i) => { const key = loose(f); (forms2inf[key] = forms2inf[key] || []).push({ verb: k, t, i }); });
      (forms2inf[loose(c.pp)] = forms2inf[loose(c.pp)] || []).push({ verb: k, t: 'pp' });
    }
    items.forEach(x => { x.kfr = loose(x.fr.replace(/[¹²³*]/g, '')); x.kmean = loose((x.zh || '') + ' ' + (x.en || '')); });
    return (LOOKUP = { items, forms2inf });
  }
  const TENSE_NAME = { present: ['现在时', 'present'], imparfait: ['未完成过去时', 'imperfect'], futur: ['简单将来时', 'future'], pp: ['过去分词', 'past participle'] };
  const PERSON = ['je', 'tu', 'il/elle', 'nous', 'vous', 'ils/elles'];
  function lookupHTML(q) {
    const raw = q.trim(); if (!raw) return `<p class="hint-text" style="margin:8px 2px">${bi('输入法语、中文或英文都可以，比如 chapeau、帽子、hat、prennent。', 'Type French or English — e.g. chapeau, hat, prennent.')}</p>`;
    const k = loose(raw), { items, forms2inf } = lookupIndex();
    const word = new RegExp('(^|[^a-z])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z]|$)');
    const score = x => x.kfr === k ? 0 : x.kfr.startsWith(k) ? 1 : word.test(x.kmean) ? 1.5 : x.kfr.includes(k) ? 2 : x.kmean.includes(k) ? 3 : 9;
    const hits = items.map(x => [score(x), x]).filter(([s]) => s < 9).sort((a, b) => a[0] - b[0] || a[1].fr.length - b[1].fr.length).slice(0, 12).map(([, x]) => x);
    const conj = (forms2inf[k] || []).filter((c, i, a) => a.findIndex(y => y.verb === c.verb && y.t === c.t) === i);
    let h = '';
    if (conj.length) h += `<div class="lk-conj">${conj.map(c => `<a href="#/verbes/${encodeURIComponent(c.verb)}" class="lk-conj-row"><span lang="fr">${esc(raw)}</span> → <b lang="fr">${esc(c.verb)}</b>
      <small>${bi(TENSE_NAME[c.t][0], TENSE_NAME[c.t][1])}${c.i != null ? ' · ' + PERSON[c.i] : ''}</small></a>`).join('')}</div>`;
    h += hits.map(x => {
      const tag = x.src === 'book' ? `<a class="v-tag book" href="#/${x.book}/${x.n}/vocab">${LABEL[x.n] ? 'TCF ' + esc(LABEL[x.n]) : 'L' + x.n}</a>` : x.src === 'sons' ? `<a class="v-tag" href="#/sons/${x.lesson}">${bi('发音书', 'Sounds')}</a>` : `<a class="v-tag" href="#/verbes/${encodeURIComponent(x.verb)}">${bi('动词词典', 'Verbs')}</a>`;
      const tip = x.v ? wordTip(x.n, x.v) : '';
      const verbLink = x.pos && x.pos.startsWith('v') && window.VERBDICT ? (() => { const m = x.fr.match(/^(\S+)\s*\((se|s')\)$/); const key = m ? (/^[aeiouyhâéèêî]/i.test(m[1]) ? "s'" : 'se ') + m[1] : x.fr; return window.VERBDICT.get(key) && x.src !== 'verb' ? `<a class="v-tag" href="#/verbes/${encodeURIComponent(key)}">${bi('变位', 'conjugate')}</a>` : ''; })() : '';
      return `<div class="lk-item${gx(x.pos)}"><div class="lk-head">${playBtn(forms(x.fr).say)}<b lang="fr">${esc(x.fr)}</b>${favBtn({ fr: x.fr, zh: x.zh, en: x.en, pos: x.pos, from: x.src === 'book' ? LABEL[x.n] ? 'TCF ' + LABEL[x.n] : 'L' + x.n : x.src })}${x.pos ? `<span class="pos">${esc(x.pos)}</span>` : ''}${tag}${verbLink}</div>
        <div class="lk-mean">${G(x)}</div>${tip ? `<div class="lk-tip">${tip}</div>` : ''}</div>`;
    }).join('');
    if (!hits.length && !conj.length) h += `<p class="hint-text" style="margin:8px 2px">${bi('网站的词库里没有找到。', 'Not in the site\'s word lists.')}</p>`;
    h += `<div class="lk-more"><a href="#/tools/translate?q=${encodeURIComponent(raw)}" class="btn ghost small">${bi('翻译', 'Translate')} « ${esc(raw.slice(0, 20))} »</a>
      <a class="btn ghost small" target="_blank" rel="noopener" href="https://www.wordreference.com/fren/${encodeURIComponent(raw)}">WordReference ↗</a>
      <a class="btn ghost small" target="_blank" rel="noopener" href="https://www.larousse.fr/dictionnaires/francais/${encodeURIComponent(raw)}">Larousse ↗</a></div>`;
    return h;
  }
  function openLookup(q = '') {
    let ov = $('#lookup');
    if (!ov) {
      ov = document.createElement('div'); ov.id = 'lookup'; ov.className = 'lookup';
      ov.innerHTML = `<div class="lk-box" role="dialog" aria-modal="true"><div class="lk-bar">
          <input type="search" id="lk-in" lang="fr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${bi('随手查：法语 / 中文 / English', 'Look up: French / 中文 / English')}">
          <button class="btn ghost small" id="lk-x">${bi('关闭', 'Close')}</button></div><div id="lk-res"></div></div>`;
      document.body.appendChild(ov);
      const inp = $('#lk-in', ov), res = $('#lk-res', ov);
      inp.oninput = () => { res.innerHTML = lookupHTML(inp.value); };
      $('#lk-x', ov).onclick = () => ov.hidden = true;
      ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('a[href^="#"]')) ov.hidden = true; });
    }
    ov.hidden = false;
    const inp = $('#lk-in', ov); inp.value = q; $('#lk-res', ov).innerHTML = lookupHTML(q);
    setTimeout(() => inp.focus(), 30);
  }
  document.addEventListener('keydown', e => {
    if (e.key === '/' && !(e.target.matches && e.target.matches('input, textarea, [contenteditable]'))) { e.preventDefault(); openLookup(); }
    if (e.key === 'Escape' && $('#lookup') && !$('#lookup').hidden) $('#lookup').hidden = true;
  });

  const LANGS = { fr: ['法语', 'French'], 'zh-CN': ['中文', 'Chinese'], en: ['英语', 'English'] };
  /* ---------- 生词本: my own word list, practised like a leçon ---------- */
  const MINE = {
    all() { return store.get('mywords', []); },
    has(fr) { return this.all().some(w => w.fr === fr); },
    add(w) { if (this.has(w.fr)) return; const a = this.all(); a.push({ fr: w.fr, zh: w.zh || '', en: w.en || '', pos: w.pos || '', from: w.from || '', added: dayStr() }); store.set('mywords', a); },
    remove(fr) { store.set('mywords', this.all().filter(w => w.fr !== fr)); },
    toggle(w) { this.has(w.fr) ? this.remove(w.fr) : this.add(w); return this.has(w.fr); },
  };
  const mineBook = () => {
    const lec = { n: 0, title: 'Mon carnet', zh: '生词本', vocab: MINE.all().map(w => ({ ...w, g: bi('我的生词', 'My words') })), text: [], cloze: null };
    return { book: { id: 'mine', title: bi('生词本', 'My words'), units: [{ n: 0, lecons: [lec] }] }, lecon: lec };
  };
  const leconName = n => n === 0 ? bi('生词本', 'My words') : LABEL[n] ? LABEL[n] : n >= 100 ? 'Unité ' + (n % 100) : 'Leçon ' + n;
  const favBtn = w => `<button class="fav ${MINE.has(w.fr) ? 'on' : ''}" data-fav="${esc(JSON.stringify({ fr: w.fr, zh: w.zh || '', en: w.en || '', pos: w.pos || '', from: w.from || '' }))}" title="${bi('收藏到生词本', 'Save to my words')}" aria-label="${bi('收藏到生词本', 'Save to my words')}">${MINE.has(w.fr) ? '★' : '☆'}</button>`;
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-fav]');
    if (!b) return;
    e.stopPropagation(); e.preventDefault();
    const on = MINE.toggle(JSON.parse(b.dataset.fav));
    b.classList.toggle('on', on); b.textContent = on ? '★' : '☆';
    toast(on ? '★' : '☆', on ? bi('已加入生词本', 'Saved to my words') : bi('已从生词本移除', 'Removed from my words'));
  }, true);

  function viewMine(mode) {
    document.title = bi('生词本', 'My words') + bi(' · 你好法语', ' · Hello French');
    const words = MINE.all();
    main.innerHTML = `
      <header class="lecon-head"><p class="kicker" lang="fr">Mon carnet</p><h1>${bi('生词本', 'My words')}</h1>
        <div class="zh">${bi(`${words.length} 个词 · 在随手查里点 ☆ 收藏，或者在下面手动添加`, `${words.length} words · tap ☆ in Look up, or add one below`)}</div></header>
      <details class="mine-add" ${words.length ? '' : 'open'}><summary>${bi('＋ 手动添加一个词', '＋ Add a word yourself')}</summary>
        <div class="mine-form">
          <input id="mw-fr" lang="fr" class="typed-recite" placeholder="${bi('法语，例如 la montagne', 'French, e.g. la montagne')}" autocapitalize="off" spellcheck="false">
          <input id="mw-zh" class="typed-recite" placeholder="${bi('中文意思（可留空，点「自动翻译」）', 'Chinese meaning (optional — try Auto-translate)')}">
          <input id="mw-en" class="typed-recite" placeholder="${bi('英文意思（可留空）', 'English meaning (optional)')}">
          <div class="toolbar"><button class="btn" id="mw-add">${bi('加入生词本', 'Add')}</button><button class="btn ghost small" id="mw-tr">${bi('自动翻译', 'Auto-translate')}</button><span class="kbd" id="mw-msg"></span></div>
        </div></details>
      ${words.length ? `<details class="mine-add"><summary>${bi('管理生词', 'Manage words')}</summary><div class="mine-list">${words.map(w => `<div class="mine-row">${playBtn(forms(w.fr).say)}<b lang="fr">${esc(w.fr)}</b><span>${G(w)}</span>
          <button class="err-del" data-del="${esc(w.fr)}" title="${bi('删除', 'Delete')}">×</button></div>`).join('')}</div></details>` : ''}
      <section id="pane"></section>`;
    const msg = $('#mw-msg', main);
    $('#mw-tr', main).onclick = async () => {
      const fr = $('#mw-fr', main).value.trim(); if (!fr) return;
      msg.textContent = bi('翻译中…', 'Translating…');
      const get = async to => { try { const r = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(fr)}&langpair=fr|${to}`); const j = await r.json(); const d = document.createElement('div'); d.innerHTML = j.responseData.translatedText; return d.textContent.replace(/^[\s\-–—]+|[\s\-–—]+$/g, ''); } catch { return ''; } };
      const [zh, en] = await Promise.all([get('zh-CN'), get('en')]);
      if (zh && !$('#mw-zh', main).value) $('#mw-zh', main).value = zh;
      if (en && !$('#mw-en', main).value) $('#mw-en', main).value = en;
      msg.textContent = zh || en ? bi('看一下翻译对不对，再加入', 'Check the translation, then add') : bi('翻译服务连不上，请手动填写', 'Translation unavailable — please type it');
    };
    $('#mw-add', main).onclick = () => {
      const fr = $('#mw-fr', main).value.trim(); if (!fr) return;
      if (MINE.has(fr)) { msg.textContent = bi('已经在生词本里了', 'Already in your words'); return; }
      MINE.add({ fr, zh: $('#mw-zh', main).value.trim(), en: $('#mw-en', main).value.trim(), from: 'manual' });
      viewMine(mode);
    };
    $$('[data-del]', main).forEach(b => b.onclick = () => { if (confirm(tr('从生词本删除这个词？').replace(' · ', '\n'))) { MINE.remove(b.dataset.del); viewMine(mode); } });
    const pane = $('#pane');
    if (!words.length) { pane.innerHTML = `<p class="notice">${bi('生词本还是空的。在任何页面点放大镜查词，点结果旁边的 ☆ 就能收藏。', 'Your list is empty. Look a word up (magnifier at the top) and tap ☆ next to it.')}</p>`; return; }
    const { book, lecon } = mineBook();
    paneVocab({ book, lecon, pane, save: () => { } }, mode);
  }

  /* ---------- 朗读器: read any French text aloud, word by word, sentence by sentence ---------- */
  function readerTool(pane) {
    const text = store.get('readertext', '');
    pane.innerHTML = `
      <textarea id="rd-in" class="typed-recite" rows="5" lang="fr" placeholder="${bi('把任何法语贴在这里：歌词、新闻、老师发的材料……', 'Paste any French here: lyrics, news, class handouts…')}">${esc(text)}</textarea>
      <div class="toolbar">
        <button class="btn" id="rd-play">${ICON.play} ${bi('整段朗读', 'Read it all')}</button>
        <label class="kbd" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="rd-shadow" ${store.get('rdshadow', false) ? 'checked' : ''}> ${bi('跟读模式（每句后停下）', 'Shadowing (pause after each sentence)')}</label>
        <span class="spacer"></span>
        <label class="kbd" style="display:flex;gap:6px;align-items:center">${bi('语速', 'Speed')} <input type="range" id="rd-rate" min="0.5" max="1.2" step="0.05" value="${settings.rate}"> <b id="rd-rv">${settings.rate.toFixed(2)}</b></label>
      </div>
      <div id="rd-ctrl" class="toolbar" hidden><button class="btn small" id="rd-next">${bi('下一句 ▶', 'Next ▶')}</button><button class="btn ghost small" id="rd-again">${bi('再听一遍', 'Again')}</button><button class="btn ghost small" id="rd-stop">${bi('停止', 'Stop')}</button><span class="kbd">${bi('空格 = 下一句', 'Space = next')}</span></div>
      <div id="rd-text" class="rd-text"></div>
      <p class="kbd">${bi('点句子左边的 ▶ 单独听这一句；点任何一个词可以查它、收藏到生词本。', 'Tap ▶ beside a sentence to hear just that one; tap any word to look it up and save it.')}</p>`;
    const inp = $('#rd-in', pane), view = $('#rd-text', pane), ctrl = $('#rd-ctrl', pane);
    let sents = [], cur = -1, playing = false, token = 0;
    const render = () => {
      store.set('readertext', inp.value);
      sents = inp.value.replace(/\r/g, '').split(/(?<=[.!?…])\s+|\n+/).map(x => x.trim()).filter(Boolean);
      view.innerHTML = sents.map((s, k) => {
        let html = '', last = 0;
        for (const m of s.matchAll(TOKEN)) { html += esc(s.slice(last, m.index)) + `<span class="rw2" data-a="${m.index}" data-b="${m.index + m[0].length}">${esc(m[0])}</span>`; last = m.index + m[0].length; }
        return `<div class="rd-s" data-k="${k}"><button class="play rd-one" data-k="${k}" aria-label="${bi('朗读这一句', 'Read this sentence')}">${ICON.play}</button><span lang="fr">${html + esc(s.slice(last))}</span></div>`;
      }).join('');
    };
    const mark = (k, ci) => {
      $$('.rd-s', view).forEach(el => el.classList.toggle('cur', +el.dataset.k === k));
      $$('.rw2.on', view).forEach(el => el.classList.remove('on'));
      if (k < 0 || ci == null) return;
      const w = $$(`.rd-s[data-k="${k}"] .rw2`, view).find(el => ci >= +el.dataset.a && ci < +el.dataset.b);
      if (w) w.classList.add('on');
    };
    const sayOne = (k, then) => {
      const my = ++token;
      if (!TTS.ok) return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(sents[k].replace(/…/g, ',').replace(/[–—]/g, ' '));
      u.lang = 'fr-FR'; if (TTS.voice) u.voice = TTS.voice; u.rate = settings.rate; u.volume = settings.volume;
      u.onboundary = e => { if (my === token && e.name !== 'sentence') mark(k, e.charIndex); };
      u.onend = u.onerror = () => { if (my !== token) return; mark(k, null); then && then(); };
      cur = k; mark(k, 0);
      $(`.rd-s[data-k="${k}"]`, view)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      speechSynthesis.speak(u);
    };
    const stop = () => { token++; playing = false; TTS.stop(); mark(-1); ctrl.hidden = true; };
    const step = k => {
      if (!playing || k >= sents.length) { stop(); return; }
      sayOne(k, () => {
        if (!playing) return;
        if ($('#rd-shadow', pane).checked) { ctrl.hidden = false; cur = k; }
        else setTimeout(() => step(k + 1), 300);
      });
    };
    inp.oninput = render;
    render();
    $('#rd-play', pane).onclick = () => { render(); if (!sents.length) return; playing = true; step(0); };
    $('#rd-shadow', pane).onchange = e => store.set('rdshadow', e.target.checked);
    $('#rd-rate', pane).oninput = e => { settings.rate = +e.target.value; $('#rd-rv', pane).textContent = settings.rate.toFixed(2); saveSettings(); };
    $('#rd-next', pane).onclick = () => { ctrl.hidden = true; step(cur + 1); };
    $('#rd-again', pane).onclick = () => { sayOne(cur, () => { if (playing && $('#rd-shadow', pane).checked) ctrl.hidden = false; }); };
    $('#rd-stop', pane).onclick = stop;
    view.addEventListener('click', e => {
      const one = e.target.closest('.rd-one');
      if (one) { e.stopPropagation(); playing = false; ctrl.hidden = true; sayOne(+one.dataset.k); return; }
      const w = e.target.closest('.rw2');
      if (w) { TTS.say(w.textContent); openLookup(w.textContent.replace(/'$/, '')); }
    });
    const onKey = e => {
      if (!document.body.contains(pane) || e.target.matches && e.target.matches('input, textarea')) return;
      if (e.key === ' ' && !ctrl.hidden) { e.preventDefault(); ctrl.hidden = true; step(cur + 1); }
    };
    document.addEventListener('keydown', onKey);
    const prevC = cleanup; cleanup = () => { document.removeEventListener('keydown', onKey); stop(); prevC && prevC(); };
  }

  /* ---------- 数字时间: numbers, times, dates spelled out + listening practice ---------- */
  const halves = s => { const [zh, en] = String(s).split(' | '); return L() === 'en' ? (en || zh) : L() === 'zhen' && en ? `${zh}<span class="en-gloss" lang="en">${esc(en)}</span>` : zh; };
  function numbersTool(pane, q) {
    const N = window.FRNUM;
    const EX = ['97', '71', '80', '1998', '2026', '21:45', '9h15', '15/03', '1er', '21e', '2,50 €', '06 12 34 56 78', '3,14'];
    const KINDS = [['n100', bi('数字 0–99', 'Numbers 0–99')], ['n10k', bi('数字 100–9999', 'Numbers 100–9999')], ['year', bi('年份', 'Years')], ['time', bi('时间', 'Times')], ['date', bi('日期', 'Dates')], ['price', bi('价格', 'Prices')], ['phone', bi('电话号码', 'Phone numbers')]];
    pane.innerHTML = `
      <input id="nm-in" class="typed-recite" inputmode="text" autocomplete="off" placeholder="${bi('输入数字、时间、日期、价格……比如 97、21:45、15/03/2026、2,50 €', 'Type a number, time, date, price… e.g. 97, 21:45, 15/03/2026, 2,50 €')}" value="${esc(q || store.get('nmlast', '97'))}">
      <div class="chips" style="margin:8px 0 14px">${EX.map(x => `<button class="wchip nm-ex" data-x="${esc(x)}"><span>${esc(x)}</span></button>`).join('')}</div>
      <div id="nm-out"></div>
      <section class="unit" style="margin-top:30px"><div class="unit-title"><h2>${bi('听力练习', 'Listening practice')}</h2><span>${bi('听法语，写出数字', 'Hear it in French, write the digits')}</span></div>
        <div class="modes">${KINDS.map(([k, t]) => `<button class="mode" data-nk="${k}" aria-pressed="${k === store.get('nmkind', 'n100')}">${t}</button>`).join('')}</div>
        <div id="nm-quiz"></div></section>`;
    const inp = $('#nm-in', pane), out = $('#nm-out', pane);
    const show = () => {
      store.set('nmlast', inp.value);
      const res = N.read(inp.value);
      out.innerHTML = !inp.value.trim() ? '' : !res.length ? `<p class="notice">${bi('没认出来。支持：整数、小数（3,14）、时间（21:45 或 9h15）、日期（15/03/2026）、序数（1er、21e）、价格（2,50 €）、电话（06 12 34 56 78）。', 'Not recognised. Try: whole numbers, decimals (3,14), times (21:45 or 9h15), dates (15/03/2026), ordinals (1er, 21e), prices (2,50 €), phone numbers (06 12 34 56 78).')}</p>`
        : res.map(r => `<div class="nm-card"><span class="lab">${bi(r.label, r.labelEn)}</span>
          <div class="nm-fr">${playBtn(r.fr)}<span lang="fr">${esc(r.fr)}</span></div>
          ${(r.logic || []).map(x => `<div class="nm-logic">${halves(x)}</div>`).join('')}
          ${r.note ? `<div class="nm-note">${halves(r.note)}</div>` : ''}</div>`).join('');
    };
    inp.oninput = show;
    inp.onkeydown = e => { if (e.key === 'Enter') { const r = N.read(inp.value); if (r[0]) TTS.say(r[0].fr); } };
    $$('.nm-ex', pane).forEach(b => b.onclick = () => { inp.value = b.dataset.x; show(); const r = N.read(inp.value); if (r[0]) TTS.say(r[0].fr); });
    show();
    const quiz = kind => {
      store.set('nmkind', kind);
      $$('[data-nk]', pane).forEach(b => b.setAttribute('aria-pressed', b.dataset.nk === kind));
      const box = $('#nm-quiz', pane);
      const items = Array.from({ length: 10 }, () => N.random(kind));
      let i = 0, right = 0, answered = false;
      const canon = s => s.replace(/\s/g, '').replace(/[h.]/gi, m => m === '.' ? ',' : ':').replace(/€|euros?/gi, '').replace(/^0(\d):/, '$1:').replace(/,00$/, '').replace(/\/0(\d)/, '/$1').replace(/^0(\d)\//, '$1/');
      const draw = () => {
        if (i >= items.length) {
          box.innerHTML = `<div class="drill summary"><div class="score">${right} / ${items.length}</div>
            <div class="drill-actions" style="justify-content:center"><button class="btn" id="nm-again">${bi('再来 10 题', '10 more')}</button></div></div>`;
          $('#nm-again', box).onclick = () => quiz(kind);
          return;
        }
        const it = items[i]; answered = false;
        box.innerHTML = `<div class="drill"><div class="count">${i + 1} / ${items.length}</div><div class="bar"><i style="width:${i / items.length * 100}%"></i></div>
          <div class="prompt">${playBtn(it.fr, 'big')}<div class="ppos">${bi('写出你听到的', 'Write what you hear')} · ${kind === 'time' ? '21:45' : kind === 'date' ? '15/3' : kind === 'price' ? '2,50' : kind === 'phone' ? '0612345678' : '97'}</div></div>
          <input class="answer-in" id="nm-a" inputmode="${kind === 'time' || kind === 'date' ? 'text' : 'decimal'}" autocomplete="off" style="text-align:center;font-size:28px">
          <div class="drill-actions"><button class="btn ghost small" id="nm-skip">${bi('看答案', 'Show answer')}</button><span class="spacer"></span><span class="kbd"><kbd>Enter</kbd> ${bi('检查 / 下一题', 'check / next')}</span></div>
          <div id="nm-fb"></div></div>`;
        const a = $('#nm-a', box); a.focus();
        setTimeout(() => TTS.say(it.fr), 250);
        const check = give => {
          if (!a.value.trim() && !give) return;
          answered = true;
          const ok = !give && canon(a.value) === canon(it.answer);
          if (ok) { right++; XP.gain(1, bi('数字听对了', 'Number right')); }
          $('#nm-fb', box).innerHTML = `<div class="feedback ${ok ? 'ok' : 'bad'}"><span class="lab">${ok ? bi('对了', 'Right') : bi('正确答案', 'Answer')}</span>
            <div class="ans">${playBtn(it.fr)} <b>${esc(it.answer)}</b> <span lang="fr" class="kbd">${esc(it.fr)}</span></div></div>`;
        };
        a.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); answered ? (i++, draw()) : check(false); } };
        $('#nm-skip', box).onclick = () => check(true);
      };
      draw();
    };
    $$('[data-nk]', pane).forEach(b => b.onclick = () => quiz(b.dataset.nk));
    quiz(store.get('nmkind', 'n100'));
  }

  /* ---------- 法语日记: a small French journal with hints and a checker ---------- */
  const JR = {
    all() { return store.get('journal', {}); },
    get(d) { return this.all()[d] || null; },
    put(d, e) { const a = this.all(); a[d] = { ...e, updated: new Date().toISOString() }; store.set('journal', a); },
    del(d) { const a = this.all(); delete a[d]; store.set('journal', a); },
    // entries are kept per day AND topic: "2026-10-25~moi"; older entries are keyed by the date alone
    parse(k) { const [date, pid] = k.split('~'); return { key: k, date, pid: pid || (this.get(k) || {}).prompt || '' }; },
  };
  const P2 = a => Array.isArray(a) ? (L() === 'en' ? a[1] : L() === 'zhen' ? `${a[0]}<span class="en-gloss" lang="en">${esc(a[1])}</span>` : a[0]) : a;
  const promptOf = id => (window.JOURNAL_PROMPTS || []).find(p => p.id === id);
  function todaysPrompt() {
    const ps = window.JOURNAL_PROMPTS || [], d = new Date();
    const n = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
    return ps[n % (ps.length - 1)];
  }
  // words the site knows, to flag possible misspellings
  let KNOWN = null;
  function knownWords() {
    if (KNOWN) return KNOWN;
    KNOWN = new Set();
    const add = w => tokens(w).forEach(t => KNOWN.add(loose(t).replace(/'$/, '')));
    const { items, forms2inf } = lookupIndex();
    items.forEach(x => { add(x.fr.replace(/\(.*?\)/g, ' ')); forms(x.fr).accept.forEach(add); });
    Object.keys(forms2inf).forEach(k => KNOWN.add(k));
    for (const b of BOOKS) for (const u of b.units) for (const l of u.lecons) l.text.forEach(r => add(r.fr || r.h || ''));
    ('le la les l un une des du de d au aux à a et ou mais donc je j tu il elle on nous vous ils elles me m te t se s ce c ces cet cette mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs '
      + 'qui que qu quoi où quand comment pourquoi combien ne n pas plus jamais rien très bien aussi encore déjà toujours souvent parfois avec sans pour par sur sous dans en chez entre vers après avant '
      + 'oui non si y est suis es sommes êtes sont ai as avons avez ont vais vas va allons allez vont fais fait faisons faites font aujourd hui demain hier matin soir midi ici là beaucoup peu trop '
      + 'il fait beau froid chaud pleut parce que alors puis enfin tout tous toute toutes autre même cela ça voilà voici bonjour salut merci').split(' ').forEach(w => KNOWN.add(loose(w)));
    return KNOWN;
  }
  const RULES_J = [
    [/\bje (ai|aime|habite|appelle|arrive|écoute|étudie|entre|adore|y)\b/gi, m => m.replace(/^je /i, "j'"), ['元音前 je 要省略成 j\'', 'je becomes j\' before a vowel']],
    [/\b(le|la) ([aeiouéèêh]\w*)/gi, m => m.replace(/^(le|la) /i, "l'"), ['元音前 le / la 要省略成 l\'（嘘音 h 例外）', 'le / la become l\' before a vowel (except aspirated h)']],
    [/\bde le\b/gi, () => 'du', ['de + le 要合成 du', 'de + le must become du']],
    [/\bde les\b/gi, () => 'des', ['de + les 要合成 des', 'de + les must become des']],
    [/(?<!\p{L})à le(?!\p{L})/giu, () => 'au', ['à + le 要合成 au', 'à + le must become au']],
    [/(?<!\p{L})à les(?!\p{L})/giu, () => 'aux', ['à + les 要合成 aux', 'à + les must become aux']],
    [/\bsi il(s?)\b/gi, m => "s'il" + (m.endsWith('s') ? 's' : ''), ['si + il 要写成 s\'il', 'si + il must be written s\'il']],
    [/\b(ne|me|te|se|de|que|ce) ([aeiouéèêh]\w*)/gi, m => m.replace(/^(\w)e /i, "$1'"), ['元音前 ne / me / te / se / de / que 要省略', 'ne / me / te / se / de / que drop their e before a vowel']],
    [/\bje suis (\d+) ans\b/gi, m => m.replace(/je suis/i, "j'ai"), ['年龄用 avoir：j\'ai … ans', 'Age takes avoir: j\'ai … ans']],
    [/\bje ne (\w+)(?! pas| plus| jamais| rien)\b/gi, null, ['否定要两部分：ne … pas', 'Negation has two parts: ne … pas']],
  ];
  function checkJournal(text) {
    const out = [];
    for (const [re, fix, why] of RULES_J) for (const m of text.matchAll(re)) {
      if (!fix && /pas|plus|jamais|rien/.test(text.slice(m.index, m.index + m[0].length + 20))) continue;
      out.push({ kind: 'rule', at: m[0], fix: fix ? fix(m[0]) : null, why });
    }
    const K = knownWords(), seen = new Set();
    const first = new Set([...text.matchAll(/(^|[.!?]\s+)(\p{L}+)/gu)].map(m => m[2]));
    for (const t of tokens(text)) {
      const k = loose(t).replace(/'$/, '');
      if (!k || /\d/.test(k) || K.has(k) || seen.has(k) || k.length < 2) continue;
      if (/^\p{Lu}/u.test(t) && !first.has(t)) continue;           // names
      if (K.has(k.replace(/s$/, '')) || K.has(k.replace(/es$/, '')) || K.has(k.replace(/e$/, '')) || K.has(k.replace(/(ent|ons|ez)$/, 'er'))) continue;
      seen.add(k);
      out.push({ kind: 'word', at: t });
    }
    return out;
  }
  async function mymemory(text, from, to) {
    const r = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 480))}&langpair=${from}|${to}`);
    const j = await r.json(); const d = document.createElement('div'); d.innerHTML = j.responseData.translatedText; return d.textContent;
  }

  function viewJournal(day) {
    const today = dayStr(), k0 = day ? decodeURIComponent(day) : '';
    let d, pid;
    if (k0) { const j = JR.parse(k0); d = j.date; pid = j.pid; } else { d = today; pid = store.get('jprompt:' + today, ''); }
    if (!promptOf(pid)) pid = todaysPrompt().id;
    const ekey = k0 && !k0.includes('~') ? k0 : `${d}~${pid}`, entry = JR.get(ekey) || {};
    const p = () => promptOf(pid) || todaysPrompt();
    document.title = bi('法语日记', 'Journal') + ' · ' + d;
    const words = s => tokens(s || '').length;
    // saved entries, newest first (empty ones are never kept)
    const listHTML = () => {
      const all = JR.all(), keys = Object.keys(all).filter(k => (all[k].text || '').trim()).sort((a, b) => (all[b].updated || b).localeCompare(all[a].updated || a));
      return keys.length ? `<div class="unit-title"><h2>${bi('以前的日记', 'Past entries')}</h2><span>${keys.length}</span></div>
        <div class="j-list">${keys.map(k => { const j = JR.parse(k); return `<div class="j-item-wrap"><a href="#/journal/${encodeURIComponent(k)}" class="j-item ${k === ekey ? 'on' : ''}"><b>${esc(j.date)}</b><span lang="fr">${esc((promptOf(j.pid) || {}).fr || '')}</span><small>${words(all[k].text)} ${bi('词', 'words')}</small></a>
          <button class="err-del j-del" data-k="${esc(k)}" title="${bi('删除这篇', 'Delete this entry')}" aria-label="${bi('删除这篇', 'Delete this entry')}">×</button></div>`; }).join('')}</div>` : '';
    };
    main.innerHTML = `
      <p class="kicker" lang="fr">Mon journal</p><h1>${bi('法语日记', 'French journal')}</h1>
      <div class="journal">
        <div class="j-page">
          <div class="j-date"><span lang="fr">${esc(d)}</span>${k0 ? `<a href="#/journal" class="btn ghost small">${bi('回到今天', 'Today')}</a>` : ''}</div>
          <div class="j-prompt"><b lang="fr">${esc(p().fr)}</b><span>${P2(p().t)}</span>
            <select id="j-pick">${(window.JOURNAL_PROMPTS || []).map(x => `<option value="${x.id}" ${x.id === p().id ? 'selected' : ''}>${esc(x.fr)}</option>`).join('')}</select></div>
          <textarea id="j-text" lang="fr" spellcheck="false" autocapitalize="sentences" placeholder="${bi('用法语写几句……点右边的句子开头可以直接插入。', 'Write a few sentences in French… tap a starter on the right to insert it.')}">${esc(entry.text || '')}</textarea>
          <div class="toolbar"><span class="kbd" id="j-count"></span><span class="spacer"></span>
            <button class="btn ghost small" id="j-read">${ICON.play} ${bi('朗读', 'Read aloud')}</button>
            <button class="btn ghost small" id="j-back">${bi('回译成中文', 'Translate back')}</button>
            <button class="btn ghost small" id="j-pdf">PDF</button>
            <button class="btn" id="j-check">${bi('检查', 'Check')}</button>
            <button class="btn" id="j-save">${bi('保存', 'Save')}</button></div>
          <div id="j-res"></div>
        </div>
        <aside class="j-hints">
          <section><h3>${bi('句子开头', 'Starters')}</h3><div class="chips" id="j-starters">${p().starters.map(s => `<button class="wchip j-ins" data-ins="${esc(s.replace(/…/g, '').trim())}"><span lang="fr">${esc(s)}</span></button>`).join('')}</div></section>
          ${p().lecons.length ? `<section><h3>${bi('可以用的词', 'Useful words')} <small>L${p().lecons.join(', L')}</small></h3><div class="chips j-words">${p().lecons.flatMap(n => (findLecon(BOOKS[0], n) || { lecon: { vocab: [] } }).lecon.vocab).filter(v => !/^\p{Lu}/u.test(v.fr)).slice(0, 36).map(v => `<button class="wchip j-ins" data-ins="${esc(forms(v.fr).accept.filter(x => !/[(/]/.test(x))[0] || v.fr)}" title="${esc(Gt(v))}"><span lang="fr">${esc(v.fr)}</span><small>${G(v)}</small></button>`).join('')}</div></section>` : ''}
          <section><h3>${bi('语法提示', 'Grammar tip')}</h3><p class="j-tip">${P2(p().tip)}</p></section>
          <section><details><summary>${bi('看一段例文', 'See an example')}</summary><p lang="fr" class="j-ex">${esc(p().example)} ${playBtn(p().example)}</p></details></section>
          <section><h3>${bi('怎么说？', 'How do I say…?')}</h3><div class="j-how"><input id="j-q" class="typed-recite" placeholder="${bi('输入中文或英文', 'Chinese or English')}"><button class="btn small" id="j-qgo">→ FR</button></div><div id="j-qres" class="j-qres"></div></section>
        </aside>
      </div>
      <section class="unit" id="j-listwrap">${listHTML()}</section>`;
    const ta = $('#j-text', main), count = $('#j-count', main), res = $('#j-res', main);
    const wrap = $('#j-listwrap', main);
    const bindList = () => {
      $$('.j-del', wrap).forEach(b => b.onclick = () => {
        if (!confirm(bi('删除这篇日记？删除后不能恢复。', 'Delete this entry? This cannot be undone.'))) return;
        JR.del(b.dataset.k);
        if (b.dataset.k === ekey) { ta.value = ''; save(); } else { wrap.innerHTML = listHTML(); bindList(); }
      });
    };
    const save = () => {
      if (ta.value.trim()) JR.put(ekey, { prompt: p().id, text: ta.value }); else JR.del(ekey);
      wrap.innerHTML = listHTML(); bindList();
      const n = words(ta.value);
      count.textContent = bi(`${n} 个词`, `${n} words`) + (n >= 20 ? ' ✓' : bi(' · 写满 20 个词算一篇', ' · 20 words make an entry'));
      if (n >= 20 && d === today && !store.get('jxp:' + today)) { store.set('jxp:' + today, 1); XP.gain(10, bi('写了一篇日记', 'Journal entry')); }
    };
    let t; ta.oninput = () => { clearTimeout(t); t = setTimeout(save, 500); };
    save();
    $('#j-save', main).onclick = () => { clearTimeout(t); save(); toast('✓', ta.value.trim() ? bi('已保存', 'Saved') : bi('还没有内容', 'Nothing to save yet')); };
    // each topic has its own page: switching keeps what was written here and opens that topic's entry
    $('#j-pick', main).onchange = e => { clearTimeout(t); save(); store.set('jprompt:' + today, e.target.value); location.hash = `#/journal/${encodeURIComponent(today + '~' + e.target.value)}`; };
    $('.journal', main).addEventListener('click', e => {
      const b = e.target.closest('.j-ins'); if (!b) return;
      const s = b.dataset.ins, pos = ta.selectionStart ?? ta.value.length, before = ta.value.slice(0, pos), after = ta.value.slice(pos);
      const sep = before && !/\s$/.test(before) ? ' ' : '';
      ta.value = before + sep + s + (/[.!?]$/.test(s) ? ' ' : ' ') + after;
      ta.focus(); ta.selectionStart = ta.selectionEnd = (before + sep + s + ' ').length; save();
      TTS.say(s);
    });
    $('#j-pdf', main).onclick = async () => {
      const el = document.createElement('div'); el.className = 'pdf-render j-pdf';
      el.innerHTML = `<p class="j-pdf-date">${esc(d)}</p><h1>${esc(p().fr)}</h1><div class="j-pdf-text">${esc(ta.value).replace(/\n/g, '<br>')}</div><p class="j-pdf-foot">Mon journal · ${esc(words(ta.value))} mots</p>`;
      await savePdf(el.outerHTML, `journal-${d}.pdf`, { margin: 16 });
    };
    $('#j-read', main).onclick = () => { if (ta.value.trim()) speakSeq(ta.value.split(/(?<=[.!?])\s+/).filter(Boolean), () => { }); };
    $('#j-check', main).onclick = () => {
      const found = checkJournal(ta.value);
      res.innerHTML = !ta.value.trim() ? '' : !found.length ? `<div class="feedback ok"><span class="lab">${bi('没发现常见错误', 'No common mistakes found')}</span>${bi('（只能检查拼写和几种常见语法；意思对不对可以点「回译成中文」看看）', '(only spelling and a few common rules are checked; use "Translate back" to see if it says what you mean)')}</div>`
        : `<div class="feedback accent"><span class="lab">${bi('可以再看看这些地方', 'Have another look at these')}</span>
          <ul class="j-issues">${found.map(f => f.kind === 'rule'
            ? `<li><s lang="fr">${esc(f.at)}</s>${f.fix ? ` → <b lang="fr">${esc(f.fix)}</b>` : ''} <span>${P2(f.why)}</span></li>`
            : `<li><b lang="fr">${esc(f.at)}</b> <span>${bi('网站词库里没有这个词，检查一下拼写？', 'Not in the site\'s word lists — check the spelling?')}</span> <a href="#" data-look="${esc(f.at)}">${bi('查一查', 'Look up')}</a></li>`).join('')}</ul></div>`;
      $$('[data-look]', res).forEach(a => a.onclick = e => { e.preventDefault(); openLookup(a.dataset.look); });
    };
    $('#j-back', main).onclick = async () => {
      if (!ta.value.trim()) return;
      res.innerHTML = `<p class="kbd">${bi('翻译中…', 'Translating…')}</p>`;
      try { const zh = await mymemory(ta.value, 'fr', L() === 'en' ? 'en' : 'zh-CN'); res.innerHTML = `<div class="feedback ok"><span class="lab">${bi('机器回译（看看意思是不是你想说的）', 'Machine back-translation (does it say what you meant?)')}</span><div class="j-backtext">${esc(zh)}</div></div>`; }
      catch { res.innerHTML = `<p class="notice">${bi('翻译服务连不上，稍后再试。', 'Translation service unavailable, try later.')}</p>`; }
    };
    const qgo = async () => {
      const q = $('#j-q', main).value.trim(); if (!q) return;
      const out = $('#j-qres', main); out.textContent = bi('翻译中…', 'Translating…');
      try { const fr = await mymemory(q, /[㐀-鿿]/.test(q) ? 'zh-CN' : 'en', 'fr'); out.innerHTML = `${playBtn(fr)} <span lang="fr">${esc(fr)}</span> <button class="btn ghost small j-ins" data-ins="${esc(fr)}">${bi('插入', 'Insert')}</button>`; }
      catch { out.textContent = bi('翻译服务连不上', 'Translation unavailable'); }
    };
    $('#j-qgo', main).onclick = qgo;
    $('#j-q', main).onkeydown = e => { if (e.key === 'Enter') qgo(); };
  }

  function viewTools(tab, q) {
    document.title = bi('工具', 'Tools') + bi(' · 你好法语', ' · Hello French');
    const pair = store.get('trpair', 'fr|zh-CN');
    main.innerHTML = `
      <p class="kicker" lang="fr">Outils</p><h1 style="font-size:44px">${bi('工具', 'Tools')}</h1>
      <nav class="tabs" role="tablist">
        <button class="tab" data-tt="lookup" aria-selected="${!['translate', 'reader', 'numbers'].includes(tab)}"><b>1</b>${bi('随手查', 'Look up')}</button>
        <button class="tab" data-tt="translate" aria-selected="${tab === 'translate'}"><b>2</b>${bi('翻译', 'Translate')}</button>
        <button class="tab" data-tt="reader" aria-selected="${tab === 'reader'}"><b>3</b>${bi('朗读器', 'Reader')}</button>
        <button class="tab" data-tt="numbers" aria-selected="${tab === 'numbers'}"><b>4</b>${bi('数字时间', 'Numbers & time')}</button>
        <a class="tab" href="#/mine" style="text-decoration:none"><b>5</b>${bi('生词本', 'My words')}</a>
        <a class="tab" href="#/journal" style="text-decoration:none"><b>6</b>${bi('法语日记', 'Journal')}</a>
      </nav><section id="tpane"></section>`;
    $$('[data-tt]', main).forEach(b => b.onclick = () => { location.hash = '#/tools/' + b.dataset.tt; });
    const pane = $('#tpane');
    if (tab === 'reader') return readerTool(pane);
    if (tab === 'numbers') return numbersTool(pane, q);
    if (tab !== 'translate') {
      pane.innerHTML = `<input type="search" class="typed-recite" id="tl-in" lang="fr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${bi('输入法语、中文或英文', 'Type French, Chinese or English')}" value="${esc(q || '')}">
        <p class="kbd" style="margin:6px 2px 10px">${bi('在任何页面按 / 键，或点右上角的放大镜，都能随时打开随手查。', 'Press / on any page, or tap the magnifier at the top, to look something up anytime.')}</p><div id="tl-res"></div>`;
      const inp = $('#tl-in', pane), res = $('#tl-res', pane);
      inp.oninput = () => { res.innerHTML = lookupHTML(inp.value); };
      res.innerHTML = lookupHTML(inp.value); inp.focus();
      return;
    }
    const [from, to] = pair.split('|');
    pane.innerHTML = `<div class="tr-box">
        <div class="toolbar"><select id="tr-from">${Object.entries(LANGS).map(([k, n]) => `<option value="${k}" ${k === from ? 'selected' : ''}>${bi(...n)}</option>`).join('')}</select>
          <button class="btn ghost small" id="tr-swap" title="${bi('交换', 'Swap')}">⇄</button>
          <select id="tr-to">${Object.entries(LANGS).map(([k, n]) => `<option value="${k}" ${k === to ? 'selected' : ''}>${bi(...n)}</option>`).join('')}</select></div>
        <textarea id="tr-in" class="typed-recite" rows="4" placeholder="${bi('输入要翻译的文字…', 'Text to translate…')}">${esc(q || '')}</textarea>
        <div class="toolbar"><button class="btn" id="tr-go">${bi('翻译', 'Translate')}</button><button class="btn ghost small" id="tr-say">${ICON.play} ${bi('朗读原文', 'Read the original')}</button>
          <span class="spacer"></span><span class="kbd" id="tr-n"></span></div>
        <div id="tr-out" class="tr-out" hidden></div>
        <p class="kbd" style="margin-top:14px">${bi('翻译由免费的 MyMemory 服务提供：文字会发送给这个服务，每天大约可翻译 5000 字，长句可能不够准确。也可以在 DeepL 或 Google 翻译里打开：', 'Translations come from the free MyMemory service: your text is sent to it, about 5,000 characters a day, and long sentences may be rough. You can also open the text in DeepL or Google Translate:')}
          <a href="#" id="tr-deepl">DeepL ↗</a> · <a href="#" id="tr-google">Google ↗</a></p></div>`;
    const $f = $('#tr-from', pane), $t = $('#tr-to', pane), $in = $('#tr-in', pane), out = $('#tr-out', pane);
    const savePair = () => store.set('trpair', $f.value + '|' + $t.value);
    $f.onchange = $t.onchange = savePair;
    $('#tr-swap', pane).onclick = () => { [$f.value, $t.value] = [$t.value, $f.value]; savePair(); };
    $in.oninput = () => { $('#tr-n', pane).textContent = $in.value.length ? $in.value.length + ' / 500' : ''; };
    $('#tr-say', pane).onclick = () => { if ($f.value === 'fr' && $in.value.trim()) TTS.say($in.value); };
    const go = async () => {
      const text = $in.value.trim().slice(0, 500);
      if (!text) return;
      if ($f.value === $t.value) { out.hidden = false; out.innerHTML = esc(text); return; }
      out.hidden = false; out.innerHTML = `<span class="kbd">${bi('翻译中…', 'Translating…')}</span>`;
      try {
        const r = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${$f.value}|${$t.value}`);
        const j = await r.json();
        const t = j && j.responseData && j.responseData.translatedText;
        if (!t || j.responseStatus !== 200) throw new Error(j && j.responseDetails || 'error');
        const div = document.createElement('div'); div.innerHTML = t; const plain = div.textContent;
        out.innerHTML = `<div class="tr-res" lang="${$t.value === 'fr' ? 'fr' : $t.value === 'en' ? 'en' : 'zh'}">${esc(plain)}</div>
          <div class="toolbar" style="margin:8px 0 0">${$t.value === 'fr' ? `<button class="btn ghost small" data-say="${esc(plain)}">${ICON.play} ${bi('朗读', 'Read')}</button>` : ''}
          <button class="btn ghost small" id="tr-copy">${bi('复制', 'Copy')}</button></div>`;
        const c = $('#tr-copy', out); if (c) c.onclick = () => { navigator.clipboard && navigator.clipboard.writeText(plain); c.textContent = bi('已复制', 'Copied'); };
      } catch (e) {
        out.innerHTML = `<p class="notice" style="margin:0">${bi('翻译服务暂时连不上（可能是今天的免费额度用完了，或网络问题）。可以点下面的 DeepL / Google 链接。', 'The translation service is not reachable (the free daily quota may be used up, or the network is down). Try the DeepL / Google links below.')}</p>`;
      }
    };
    $('#tr-go', pane).onclick = go;
    $in.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) go(); });
    const gl = l => l === 'zh-CN' ? 'zh' : l;
    $('#tr-deepl', pane).onclick = e => { e.preventDefault(); window.open(`https://www.deepl.com/translator#${gl($f.value)}/${gl($t.value)}/${encodeURIComponent($in.value)}`, '_blank', 'noopener'); };
    $('#tr-google', pane).onclick = e => { e.preventDefault(); window.open(`https://translate.google.com/?sl=${$f.value}&tl=${$t.value}&text=${encodeURIComponent($in.value)}`, '_blank', 'noopener'); };
    $in.oninput(); if (q) go(); else $in.focus();
  }

  function viewMe() {
    document.title = bi('我的 · 打卡与邮册', 'Streak & stamps');
    const log = XP.log(), g = XP.goal(), got = store.get('stamps', {});
    const book = BOOKS[0], lecons = book.units.flatMap(u => u.lecons);
    const flatBooks = BOOKS.filter(b => b.flat), flatLecons = flatBooks.flatMap(b => b.units.flatMap(u => u.lecons.map(l => ({ b, l }))));
    const albumLecons = flatLecons.filter(({ b, l }) => !b.wordsOnly || got[`${b.id}:${l.n}:v`]);
    // 12-week calendar
    const days = []; const d = new Date(); d.setDate(d.getDate() - 83 - ((d.getDay() + 6) % 7 === 6 ? 0 : 0));
    for (let i = 0; i < 84; i++) { days.push(dayStr(d)); d.setDate(d.getDate() + 1); }
    const lvl = x => !x ? 0 : x < g / 2 ? 1 : x < g ? 2 : x < g * 2 ? 3 : 4;
    const s = XP.streak(), stampCount = Object.keys(got).length;
    const lastB = store.get('lastBackup', ''), lastA = store.get('lastAuto', '');
    const fsOK = 'showSaveFilePicker' in window;
    main.innerHTML = `
      <p class="kicker" lang="fr">Mon carnet</p>
      <h1 style="font-size:44px">${bi('我的打卡与邮册', 'My streak & stamp album')}</h1>
      <div class="review-stats">
        <div><b>${s}</b><span>连续天数</span></div>
        <div><b>${XP.best()}</b><span>最长连续</span></div>
        <div><b>${XP.today().xp}<small>/${g}</small></b><span>今日分数</span></div>
        <div><b>${XP.total()}</b><span>总分</span></div>
        <div><b>${stampCount}<small>/${lecons.length * 2 + flatLecons.length}</small></b><span>邮票</span></div>
      </div>
      <div class="toolbar"><span class="kbd">每日目标</span>${[20, 30, 50, 80].map(x => `<button class="mode" data-goal="${x}" aria-pressed="${x === g}">${x} 分</button>`).join('')}</div>
      <p class="hint-text">怎么得分：单词第一次写对 +2，新掌握一个词 +3，句子/课文一行全对 +3，填空每空 +1，复习答对 +3，变位答对 +1；一课词汇通过 +20、课文通过 +30。达到每日目标就算打卡。</p>
      <section class="unit"><div class="unit-title"><h2>最近 12 周</h2></div>
        <div class="cal">${days.map(k => `<i class="c${lvl((log[k] || {}).xp)} ${k === dayStr() ? 'today' : ''}" title="${k} · ${(log[k] || {}).xp || 0} 分"></i>`).join('')}</div>
        <div class="badges">${STREAK_BADGES.map(n => `<div class="badge ${XP.best() >= n ? 'on' : ''}"><b>${n}</b><span>天</span></div>`).join('')}</div>
      </section>
      <section class="unit"><div class="unit-title"><h2>邮册</h2><span>每课词汇通过、课文通过各得一枚</span></div>
        <div class="album">${lecons.map(l => `<div class="album-cell"><div class="pair">${stampSVG(l.n, 'v', got[`${book.id}:${l.n}:v`])}${stampSVG(l.n, 't', got[`${book.id}:${l.n}:t`])}</div><a href="#/${book.id}/${l.n}" lang="fr">Leçon ${l.n}</a></div>`).join('')}</div>
        ${albumLecons.length ? `<div class="album nlf-album">${albumLecons.map(({ b, l }) => `<div class="album-cell"><div class="pair">${stampSVG(l.n, 'v', got[`${b.id}:${l.n}:v`])}</div><a href="#/${b.id}/${l.n}" lang="fr">${l.label ? esc(l.label) : 'Unité ' + (l.n % 100)}</a></div>`).join('')}</div>` : ''}
      </section>
      <section class="unit"><div class="unit-title"><h2>云同步</h2><span>手机和电脑共用进度</span></div><div id="cloud"></div></section>
      <section class="unit" id="backup"><div class="unit-title"><h2>保存与恢复</h2></div>
        <p class="hint-text" style="margin:0 0 14px">所有进度（掌握的单词、错题本、打卡、邮票）只存在这个浏览器里。清除 Chrome 的 Cookie 和网站数据会把它们一起删掉，所以记得备份。</p>
        <div class="toolbar">
          <button class="btn" id="bk-dl">下载完整备份</button>
          <label class="btn ghost" style="cursor:pointer">从备份恢复<input type="file" id="bk-up" accept=".json" hidden></label>
          <span class="kbd">${lastB ? `上次下载备份：${lastB}` : '还没有下载过备份'}</span>
        </div>
        ${fsOK ? `<div class="toolbar" style="margin-top:8px">
          <button class="btn ghost" id="bk-auto">${BACKUP.handle ? '自动保存已开启 · 更换文件' : '自动保存到电脑上的文件'}</button>
          <button class="btn ghost small" id="bk-resume" hidden>继续自动保存到上次的文件</button>
          <span class="kbd">${BACKUP.handle ? `每次练习后自动写入${lastA ? ' · 最近 ' + lastA.slice(0, 16).replace('T', ' ') : ''}` : '选一个文件后，每次练习都会自动写进去（仅 Chrome / Edge 电脑版）'}</span>
        </div>` : ''}
      </section>`;
    refreshCloudUI();
    $$('[data-goal]', main).forEach(b => b.onclick = () => { store.set('goal', +b.dataset.goal); renderStatus(); viewMe(); });
    $('#bk-dl', main).onclick = () => { BACKUP.download(); viewMe(); };
    $('#bk-up', main).onchange = async e => {
      try { BACKUP.merge(JSON.parse(await e.target.files[0].text())); toast('已恢复', '备份已合并进来'); renderStatus(); viewMe(); }
      catch { alert(tr('这个文件读不出来。').replace(' · ', '\n')); }
    };
    if (fsOK) {
      $('#bk-auto', main).onclick = async () => { try { await BACKUP.pickFile(); toast('已开启', '自动保存'); viewMe(); } catch { } };
      if (!BACKUP.handle) idbGet('handle').then(h => {
        const b = $('#bk-resume', main); if (!h || !b) return;
        b.hidden = false; b.textContent = `继续自动保存到 ${h.name}`;
        b.onclick = async () => { if (await BACKUP.resume()) { toast('已开启', '自动保存'); viewMe(); } };
      });
    }
  }
  function backupNag() {
    const last = store.get('lastBackup', ''), have = Object.keys(localStorage).some(k => k.startsWith('nh:master:') || k === 'nh:srs');
    if (!have || BACKUP.handle) return '';
    const days = last ? Math.round((new Date(dayStr()) - new Date(last)) / 864e5) : 99;
    return days >= 7 ? `<a class="notice" href="#/me" style="display:block;text-decoration:none;color:inherit">${last ? `已经 ${days} 天没备份了` : '你还没有备份过进度'}，点这里下载一份，防止浏览器清除数据后丢失。</a>` : '';
  }

  /* ---------- text helpers ---------- */
  const strip = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  const norm = s => s.normalize('NFC').toLowerCase()
    .replace(/[’`´]/g, "'").replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .replace(/…|\.\.\./g, ' ').replace(/[¹²³*]/g, '')
    .replace(/[.!?。！？]+$/, '').replace(/\s+/g, ' ').trim();
  const TOKEN = /[\p{L}\p{N}@]+(?:[-.@][\p{L}\p{N}]+)*'?/gu;
  const tokens = s => s.normalize('NFC').replace(/[’`]/g, "'").match(TOKEN) || [];
  const key = t => norm(t);
  const loose = t => strip(norm(t));

  // Expand "étudiant(e)", "appeler (s')", "directeur(trice)" … into accepted answers + what to read aloud
  function fem(base, suf) {
    if (/^(e|ne|le|te|se|s)$/.test(suf)) return base + suf;
    const k = strip(suf[0]);
    for (let i = base.length - 1; i >= 0; i--) if (strip(base[i]) === k) return base.slice(0, i) + suf;
    return base + suf;
  }
  function forms(fr) {
    const nf = window.NLF_FORMS && window.NLF_FORMS[fr]; if (nf) return nf;
    let s = fr.replace(/[¹²³*]/g, '').trim();
    const acc = new Set([s]);
    let say = s, m;
    if ((m = s.match(/^(.*), pl\.m\. (\S+)$/))) { acc.add(m[2]); s = m[1]; acc.add(s); }
    if (s.includes('(-)')) { [s.replace('(-)', '-'), s.replace('(-)', ' ')].forEach(x => acc.add(x)); say = s.replace('(-)', ' '); return { accept: [...acc], say }; }
    if ((m = s.match(/^(.*?)(\S+) \/ (\S+)(.*)$/))) { acc.add(m[1] + m[2] + m[4]); acc.add(m[1] + m[3] + m[4]); return { accept: [...acc], say: m[1] + m[3] + m[4] }; }
    if ((m = s.match(/^(.+?)\((la|le|les|l')\)$/))) { const art = m[2] === "l'" ? "l'" : m[2] + ' '; [m[1], art + m[1]].forEach(x => acc.add(x)); return { accept: [...acc], say: art + m[1] }; }
    if ((m = s.match(/^(\S+)\s*\((se|s')\)$/))) {
      const v = m[1], pro = /^[aeiouyhâéèêî]/i.test(v) ? "s'" : 'se ';
      [v, pro + v, 'se ' + v, v + ' (' + m[2] + ')'].forEach(x => acc.add(x));
      return { accept: [...acc], say: pro + v };
    }
    if ((m = s.match(/^(.*) \(pl\. (.*)\)$/))) { acc.add(m[1]); say = m[1]; }
    else if ((m = s.match(/^(.*) \(s'\)$/))) { acc.add(m[1]); acc.add("s'" + m[1]); acc.add('se ' + m[1]); say = "s'" + m[1]; }
    else if ((m = s.match(/^(.*) \((de)\)$/))) { acc.add(m[1]); acc.add(m[1] + ' de'); say = m[1] + ' de'; }
    else if ((m = s.match(/^(\S+) \((\S+)\)$/))) { acc.add(m[1]); acc.add(m[2]); say = m[1] + ', ' + m[2]; }
    else if ((m = s.match(/^(.*?)\((\p{L}+)\)$/u))) {
      const f = fem(m[1], m[2]); acc.add(m[1]); acc.add(f); acc.add(m[1] + '/' + f);
      say = m[1] === f ? m[1] : m[1] + ', ' + f;
    } else if (s.includes(', ')) s.split(', ').forEach(x => acc.add(x));
    return { accept: [...acc], say };
  }
  function checkWord(input, fr) {
    const a = norm(input); if (!a) return 'empty';
    const acc = forms(fr).accept.map(norm);
    if (acc.includes(a)) return 'ok';
    // a one-word answer typed with stray spaces (e.g. "au jourd'hui", copied from the syllable display)
    const sq = x => x.replace(/\s+/g, '');
    if (a.includes(' ') && acc.some(x => !x.includes(' ') && x === sq(a))) return 'ok';
    if (acc.map(strip).includes(strip(a))) return settings.lenient ? 'ok' : 'accent';
    return 'bad';
  }

  // LCS word diff: returns status per target token + extra input tokens
  function diff(target, input) {
    const T = tokens(target), I = tokens(input);
    const n = T.length, m = I.length;
    const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
      L[i][j] = loose(T[i]) === loose(I[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const st = new Array(n).fill('miss'), extra = [];
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (loose(T[i]) === loose(I[j])) { st[i] = key(T[i]) === key(I[j]) ? 'ok' : 'accent'; i++; j++; }
      else if (L[i + 1][j] >= L[i][j + 1]) i++;
      else { extra.push(I[j]); j++; }
    }
    while (j < m) extra.push(I[j++]);
    const ok = st.filter(x => x === 'ok').length, ac = st.filter(x => x === 'accent').length;
    const score = n ? (ok + ac * (settings.lenient ? 1 : 0.5)) / Math.max(n, n + extra.length * 0.5) : 1;
    return { st, extra, score, perfect: ok + (settings.lenient ? ac : 0) === n && !extra.length };
  }
  // wrap the tokens of a string in spans with given classes
  function markup(str, cls) {
    let out = '', last = 0, i = 0;
    for (const m of str.normalize('NFC').matchAll(TOKEN)) {
      out += esc(str.slice(last, m.index)) + `<span class="${cls(i, m[0])}" data-i="${i}">${esc(m[0])}</span>`;
      last = m.index + m[0].length; i++;
    }
    return out + esc(str.slice(last));
  }
  const marked = (str, st) => markup(str, i => 'w-' + st[i]);

  function lev(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    const d = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let prev = d[0]; d[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const t = d[j];
        d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = t;
      }
    }
    return d[b.length];
  }
  const NUM = { un: '1', une: '1', deux: '2', trois: '3', quatre: '4', cinq: '5', six: '6', sept: '7', huit: '8', neuf: '9', dix: '10' };
  function close(spoken, target) {
    const a = loose(spoken).replace(/'$/, '').replace(/-/g, ''), b = loose(target).replace(/'$/, '').replace(/-/g, '');
    if (a === b || NUM[a] === b || NUM[b] === a) return true;
    if (b.length <= 2) return a === b;
    return lev(a, b) <= (b.length > 6 ? 2 : 1);
  }

  /* ---------- speech synthesis ---------- */
  const TTS = {
    voices: [], voice: null, ok: 'speechSynthesis' in window,
    pick() {
      if (!this.ok) return;
      this.voices = speechSynthesis.getVoices().filter(v => /^fr/i.test(v.lang));
      const fr = this.voices.filter(v => /fr[-_]FR/i.test(v.lang));
      this.voice = this.voices.find(v => v.name === settings.voice)
        || fr.find(v => /premium|enhanced|amélie|amelie|thomas|google/i.test(v.name))
        || fr[0] || this.voices[0] || null;
    },
    say(text, onend, retried = false, slow = false) {
      if (!this.ok) { onend && onend(); return; }
      if (!this.voice) this.pick();
      const my = this.tok = (this.tok || 0) + 1;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text.replace(/^–\s*/, '').replace(/…/g, ', ').replace(/[¹²³*]/g, ''));
      u.lang = 'fr-FR'; if (this.voice && !retried) u.voice = this.voice;
      u.rate = slow ? Math.max(0.4, Math.min(settings.rate, 1) * 0.6) : settings.rate;   // slow = 60% of the chosen speed
      u.volume = settings.volume;
      let done = false, started = false;
      const fin = () => { if (!done) { done = true; onend && onend(); } };
      u.onstart = () => { started = true; };
      u.onend = fin;
      // a chosen voice that fails (offline network voice, revoked, …): try once with the browser's default French voice
      u.onerror = e => {
        if (!retried && my === this.tok && e && e.error !== 'canceled' && e.error !== 'interrupted') { done = true; this.voice = null; this.say(text, onend, true, slow); } else fin();
      };
      // some browsers drop speak() when it comes right after cancel(), or leave the queue paused
      setTimeout(() => {
        if (my !== this.tok || done) return;
        if (speechSynthesis.paused) speechSynthesis.resume();
        speechSynthesis.speak(u);
        setTimeout(() => { if (my === this.tok && !done && !started && !speechSynthesis.speaking && !speechSynthesis.pending && !retried) { done = true; this.voice = null; this.say(text, onend, true, slow); } }, 1500);
      }, 60);
    },
    stop() { if (this.ok) speechSynthesis.cancel(); },
  };
  if (TTS.ok) { TTS.pick(); speechSynthesis.onvoiceschanged = () => TTS.pick(); }

  const ICON = {
    play: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>',
    stop: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="4" width="8" height="8" fill="currentColor"/></svg>',
    mic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>',
  };
  const playBtn = (text, extra = '') => `<button class="play ${extra}" data-say="${esc(text)}" aria-label="朗读" title="朗读">${ICON.play}</button>`;
  // slow reading (60% of the chosen speed): the same button with a snail-slow label
  const slowBtn = (text, extra = '') => `<button class="play slow ${extra}" data-say="${esc(text)}" data-slow="1" aria-label="${bi('慢速朗读', 'Read slowly')}" title="${bi('慢速朗读', 'Read slowly')}">${bi('慢', 'slow')}</button>`;
  /* NLF books keep their in-depth cards in deep-nlf/<a1|a2|b>-<zh|en>.js, loaded the first time the book is opened */
  const DEEP_FILE = { nlf: 'a1', 'nlf-a2': 'a2', 'nlf-b': 'b' };
  const MEM_FILES = new Set(['a1', 'a2', 'b']);   // books that also have pictures + memory tricks (deep-nlf/<k>-mem.js)
  const X_FILES = new Set(['a1']);   // books with deep-nlf/<k>-x.js: French definition, register labels, antonyms, word formation
  const DEEPX_V = 2;
  const REG = { c: ['courant', '标准', 'standard'], f: ['familier', '口语', 'informal'], s: ['soutenu', '书面·正式', 'formal'] };
  const regTag = r => REG[r] ? `<em class="reg r-${r}"><span lang="fr">${REG[r][0]}</span><small>${bi(REG[r][1], REG[r][2])}</small></em>` : '';
  const deepLoads = {};
  const hasDeep = fr => !!((window.DEEP && DEEP[fr]) || (window.DEEP_EN && DEEP_EN[fr]));
  function deepNeeds(bookId) {
    const k = DEEP_FILE[bookId]; if (!k) return [];
    return [L() !== 'en' && k + '-zh', L() !== 'zh' && k + '-en', MEM_FILES.has(k) && k + '-mem', X_FILES.has(k) && k + '-x'].filter(Boolean);
  }
  const deepReady = bookId => deepNeeds(bookId).every(k => deepLoads[k] === true);
  function loadDeep(bookId) {
    return Promise.all(deepNeeds(bookId).map(k => deepLoads[k] === true ? 0 : (deepLoads[k] = deepLoads[k] || new Promise(res => {
      const sc = document.createElement('script');
      sc.src = `deep-nlf/${k}.js?v=${k.endsWith('-mem') ? 3 : k.endsWith('-x') ? DEEPX_V : 1}`;   // memory files were rebuilt after the picture review
      sc.onload = () => { deepLoads[k] = true; res(); };
      sc.onerror = () => { deepLoads[k] = true; res(); };
      document.head.appendChild(sc);
    }))));
  }
  /* ---------- in-depth word card (words-deep.js): meaning, sound, roots, examples, collocations, register, use ---------- */
  function openDeep(fr) {
    const en = L() === 'en' && window.DEEP_EN && DEEP_EN[fr];
    const d = en || (window.DEEP && DEEP[fr]) || (window.DEEP_EN && DEEP_EN[fr]); if (!d) return;
    const cog = window.DEEP_EN && DEEP_EN[fr] && DEEP_EN[fr].cog;
    const word = fr.replace(/\s*\(pl\..*\)$/, '');
    const xs = window.DEEPX && DEEPX[fr];
    const bil = (zh, en) => L() === 'en' ? esc(en) : L() === 'zhen' ? esc(zh) + `<small class="en-gloss" lang="en">${esc(en)}</small>` : esc(zh);
    // 2 examples from the card, each labelled with its register, plus (when there is a natural one) a third in a contrasting register
    const exHTML = d => {
      const rows = d.ex.map(([f, z], i) => [f, z, xs && xs.rg && xs.rg[i]]);
      if (xs && xs.x3) rows.push([xs.x3[0], L() === 'en' ? xs.x3[2] : xs.x3[1], xs.x3[3]]);
      return `<ul class="dp-ex">${rows.map(([f, z, r]) => `<li><span lang="fr">${playBtn(f)} ${esc(f)}</span> ${regTag(r)}<small>${esc(z)}</small></li>`).join('')}</ul>`
        + (xs && xs.cx ? `<p class="dp-cx">${bil(xs.cx[0], xs.cx[1])}</p>` : '');
    };
    const morHTML = () => {
      const m = xs && xs.mo; if (!m) return '';
      const rows = [['Préfixe', bi('前缀', 'Prefix'), m[0]], ['Racine', bi('词根', 'Root'), m[1]], ['Suffixe', bi('后缀', 'Suffix'), m[2]]].filter(r => r[2] && r[2][0]);
      return `<table class="dp-mo">${rows.map(([f, lab, a]) => `<tr><td class="dp-mo-k"><span lang="fr">${f}</span>${lab}</td><td lang="fr"><b>${esc(a[0])}</b></td><td>${esc(L() === 'en' ? a[2] : a[1])}</td></tr>`).join('')}</table>`
        + (m[3] ? `<p>${bil(m[3], m[4] || m[3])}</p>` : '');
    };
    const verbHTML = () => {
      if (!/^v/i.test(d.pos) || !window.VERBDICT) return '';
      const inf = fr.replace(/\s*\((s'|se)\)/, '').replace(/^(s'|se )/i, '').trim().toLowerCase(), c = VERBDICT.get(inf);
      if (!c) return '';
      return `<div class="dp-conj">${['present', 'pc'].map(t => { const T = VERBDICT.TENSES.find(x => x.id === t); return `<div><h4><span lang="fr">${T.fr}</span> <small>${bi(T.zh, T.en)}</small></h4><ul lang="fr">${c.lines[t].map(l => `<li>${esc(l)}</li>`).join('')}</ul></div>`; }).join('')}</div>
        <p class="dp-aux">${bi('复合过去时助动词', 'Past-tense helper')}${CL()}<b lang="fr">${c.aux}</b> · <a href="#/verbes/${encodeURIComponent(inf)}">${bi('完整变位表', 'Full table')}</a></p>`;
    };
    const coHTML = d => `<ul class="dp-co">${d.co.map(([f, z]) => `<li><b lang="fr">${esc(f)}</b> ${esc(z)}</li>`).join('')}</ul>`;
    const syHTML = d => {
      const have = new Set(d.sy.map(r => String(r[0]).toLowerCase()));
      const an = ((xs && xs.an) || []).filter(a => !have.has(String(a[0]).toLowerCase()));
      return `<table class="dp-sy">${d.sy.map(([w, r, n]) => `<tr><td lang="fr">${esc(w)}</td><td class="dp-reg">${esc(r)}</td><td>${esc(n)}</td></tr>`).join('')}`
        + an.map(([w, z, e]) => `<tr><td lang="fr">${esc(w)}</td><td class="dp-reg">antonyme</td><td>${esc(L() === 'en' ? 'Opposite: ' + e : '反义词：' + z)}</td></tr>`).join('') + '</table>';
    };
    const tryHTML = (q, d) => `<div class="dp-try"><p class="dp-q">${bi('试着翻译', 'Translate')}${CL()}<b>${esc(q)}</b></p>
          <textarea class="answer-in" lang="fr" rows="2" autocapitalize="off" spellcheck="false" placeholder="${bi('用法语写…', 'Write in French…')}"></textarea>
          <button class="btn small dp-show">${bi('对照参考答案', 'Compare with the answer')}</button>
          <div class="dp-ans" hidden><p lang="fr">${playBtn(d.tr.fr)} <b>${esc(d.tr.fr)}</b></p><p lang="fr" class="dp-alt">${bi('更口语', 'More casual')}${CL()}${esc(d.tr.alt)}</p><p class="dp-note">${esc(d.tr.note)}</p></div></div>`;
    let secN = 0;   // sections are numbered as they appear; a section with no body is left out
    const sec = (n, zh, frT, body) => body ? `<section class="dp-sec"><h3><b>${++secN}</b> ${zh} <span lang="fr">${frT}</span></h3>${body}</section>` : '';
    const fdBody = xs && xs.fd ? `<p class="dp-fd" lang="fr">${esc(xs.fd)}</p>` : '';
    const sayAll = forms(fr).say;
    const ov = document.createElement('div');
    ov.className = 'deep-ov';
    ov.innerHTML = `<div class="deep-box" role="dialog" aria-label="${esc(word)}">
      <button class="deep-x" aria-label="${bi('关闭', 'Close')}">×</button>
      <header class="dp-head${gx(d.pos)}"><h2 lang="fr">${playBtn(forms(fr).say)} ${slowBtn(forms(fr).say)} ${esc(word)}</h2><p class="dp-pos">${esc(d.pos)}</p></header>
      ${en ? [
        sec(1, 'Core meaning', 'Sens principal', `<p>${esc(d.s)}</p>`),
        sec(1, 'Definition in French', 'Définition en français', fdBody),
        sec(2, 'English cognates & false friends', 'Connexions avec l\'anglais', `<p>${esc(d.cog)}</p>`),
        sec(3, 'Pronunciation', 'Prononciation', `<p class="dp-ipa" lang="fr">${esc(d.ipa)} ${playBtn(sayAll)} ${slowBtn(sayAll)}</p><p>${esc(d.ph)}</p><p class="dp-trap"><b>Watch out</b> ${esc(d.pi)}</p>`),
        sec(4, 'Etymology, roots & word formation', 'Étymologie', `<p>${esc(d.et)}</p>${morHTML()}`),
        sec(5, 'Real-life examples', 'Exemples', exHTML(d)),
        sec(6, 'Collocations & prepositions', 'Collocations', coHTML(d)),
        sec(6, 'Key conjugations', 'Conjugaison', verbHTML()),
        sec(7, 'Nuance, register & opposites', 'Nuances & registres', syHTML(d)),
        sec(8, 'Naturalness & frequency', 'Usage actuel', `<p>${esc(d.fq)}</p>`),
        sec(9, 'Memory hook & practice', 'Pratique', `<p>${esc(d.me)}</p>${tryHTML(d.tr.en, d)}`),
      ].join('') : [
        sec(1, '核心含义', 'Sens principal', `<p>${esc(d.s)}</p>`),
        sec(1, '法语释义', 'Définition en français', fdBody),
        sec(2, '发音', 'Prononciation', `<p class="dp-ipa" lang="fr">${esc(d.ipa)} ${playBtn(sayAll)} ${slowBtn(sayAll)}</p><p>${esc(d.ph)}</p><p class="dp-trap"><b>易错</b> ${esc(d.pi)}</p>`),
        sec(3, '词源与构词', 'Étymologie', `<p>${esc(d.et)}</p>${morHTML()}${L() === 'zhen' && cog ? `<p class="dp-cog" lang="en">${esc(cog)}</p>` : ''}`),
        sec(4, '真实例句', 'Exemples', exHTML(d)),
        sec(5, '常见搭配', 'Collocations', coHTML(d)),
        sec(5, '常用变位', 'Conjugaison', verbHTML()),
        sec(6, '近义词、反义词与语域', 'Nuances & registres', syHTML(d)),
        sec(7, '频率与语感', 'Fréquence', `<p>${esc(d.fq)}</p>`),
        sec(8, '记忆与练习', 'Mémorisation & pratique', `<p>${esc(d.me)}</p>${tryHTML(d.tr.zh, d)}`),
      ].join('')}
    </div>`;
    document.body.appendChild(ov);
    document.body.classList.add('deep-open');
    const close = () => { ov.remove(); document.body.classList.remove('deep-open'); document.removeEventListener('keydown', esc1); };
    const esc1 = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc1);
    ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('.deep-x')) close(); });
    $('.dp-show', ov).onclick = () => { $('.dp-ans', ov).hidden = false; };
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-deep]');
    if (!b) return;
    e.stopPropagation(); e.preventDefault();
    openDeep(b.dataset.deep);
  }, true);

  // 🖼 Memory button on a vocabulary row: show / hide its picture and memory tricks
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-mem]');
    if (!b) return;
    e.stopPropagation(); e.preventDefault();
    const m = b.closest('.vrow').querySelector('.vmem');
    if (m) m.hidden = !m.hidden;
  }, true);

  // one global handler for every [data-say] button
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-say]');
    if (!b) return;
    e.stopPropagation();
    $$('.play.on').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    TTS.say(b.dataset.say, () => b.classList.remove('on'), false, b.dataset.slow === '1');
  });

  // read a list of lines one after another, calling onLine(i) as each starts
  let seqToken = 0;
  function speakSeq(texts, onLine, onDone) {
    const my = ++seqToken;
    let i = 0;
    const next = () => {
      if (my !== seqToken) return;
      if (i >= texts.length) { onLine(-1); onDone && onDone(); return; }
      onLine(i); TTS.say(texts[i], () => { i++; setTimeout(next, 250); });
    };
    next();
    return () => { seqToken++; TTS.stop(); onLine(-1); };
  }

  /* ---------- settings panel ---------- */
  function renderSettings() {
    const box = $('#settings');
    const vs = TTS.voices;
    box.innerHTML = `
      <label><span class="lab">朗读语速 · <b id="rate-v">${settings.rate.toFixed(2)}</b></span>
        <input type="range" id="s-rate" min="0.5" max="1.2" step="0.05" value="${settings.rate}"></label>
      <label><span class="lab">朗读音量 · <b id="vol-v">${Math.round(settings.volume * 100)}%</b></span>
        <input type="range" id="s-vol" min="0.05" max="1" step="0.05" value="${settings.volume}"></label>
      ${/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? '<p class="kbd" style="margin:-8px 0 12px">iPhone / iPad 的浏览器不支持这个设置，请用机身侧面的音量键调。</p>' : ''}
      <label><span class="lab">法语声音</span>
        <select id="s-voice">${vs.length ? vs.map(v => `<option ${TTS.voice && v.name === TTS.voice.name ? 'selected' : ''}>${esc(v.name)}</option>`).join('') : '<option>（系统没有法语声音）</option>'}</select></label>
 <div class="lab" style="margin-bottom:4px">${bi('外观', 'Look')}</div>
      <div class="modes" style="margin-bottom:14px"><button class="mode" data-look="color" aria-pressed="${settings.look !== 'mono'}">${bi('彩色', 'Colour')}</button><button class="mode" data-look="mono" aria-pressed="${settings.look === 'mono'}">${bi('黑白', 'Black & white')}</button></div>
      <label class="chk"><input type="checkbox" id="s-riso" ${settings.riso !== false ? 'checked' : ''}> ${bi('丝网印刷质感', 'Screen-print texture')}</label>
      <label class="chk"><input type="checkbox" id="s-dust" ${settings.dust !== false ? 'checked' : ''}> ${bi('空气里的浮尘', 'Dust in the light')}</label>
      <label class="chk"><input type="checkbox" id="s-dys" ${settings.dys !== false ? 'checked' : ''}> ${bi('拼写辅助（单词分音节着色、字母间距加宽、写错时对照字母）', 'Spelling aids (syllable colours, wider letter spacing, letter-by-letter comparison)')}</label>
      <label class="chk"><input type="checkbox" id="s-focus" ${settings.focus ? 'checked' : ''}> ${bi('专注模式（练习时只留题目，10 分钟一段，到点提醒休息）', 'Focus mode (only the exercise on screen, 10-minute sprints with break reminders)')}</label>
      <label class="chk"><input type="checkbox" id="s-tw" ${settings.typewriter ? 'checked' : ''}> ${bi('打字机模式（打字声 + 打字机字体）', 'Typewriter mode (key sounds + typewriter font)')}</label>
      <label class="chk"><input type="checkbox" id="s-len" ${settings.lenient ? 'checked' : ''}> 重音写错也算对</label>
      <button class="btn ghost small" data-say="Bonjour ! Je m'appelle Alice. Ça va bien ?">试听</button>
      <p class="kbd" style="margin:12px 0 0">macOS 可在 系统设置 › 辅助功能 › 朗读内容 › 系统声音 下载更自然的法语声音（如 Amélie 高音质）。</p>`;
    $('#s-rate').oninput = e => { settings.rate = +e.target.value; $('#rate-v').textContent = settings.rate.toFixed(2); saveSettings(); };
    $('#s-vol').oninput = e => { settings.volume = +e.target.value; window.NH_VOLUME = settings.volume; $('#vol-v').textContent = Math.round(settings.volume * 100) + '%'; saveSettings(); };
    $('#s-vol').onchange = () => TTS.say('Bonjour !');
    $('#s-voice').onchange = e => { settings.voice = e.target.value; TTS.pick(); saveSettings(); };
    $$('[data-look]', box).forEach(b => b.onclick = () => {
      settings.look = b.dataset.look; saveSettings();
      document.documentElement.classList.toggle('mono', settings.look === 'mono');
      $$('[data-look]', box).forEach(x => x.setAttribute('aria-pressed', x === b));
    });
    $('#s-riso').onchange = e => { settings.riso = e.target.checked; saveSettings(); document.documentElement.classList.toggle('no-riso', !settings.riso); };
    $('#s-dust').onchange = e => { settings.dust = e.target.checked; saveSettings(); if (window.DUST) DUST.set(settings.dust); };
    $('#s-dys').onchange = e => { settings.dys = e.target.checked; saveSettings(); applyDys(); route(); };
    $('#s-focus').onchange = e => setFocus(e.target.checked);
    $('#s-tw').onchange = e => { settings.typewriter = e.target.checked; saveSettings(); document.documentElement.classList.toggle('tw', settings.typewriter); if (settings.typewriter && window.TYPEWRITER) TYPEWRITER.ret(); };
    $('#s-len').onchange = e => { settings.lenient = e.target.checked; saveSettings(); };
  }
  $('#settings-btn').onclick = () => {
    const box = $('#settings');
    if (box.hidden) renderSettings();
    box.hidden = !box.hidden;
  };
  document.addEventListener('click', e => {
    const box = $('#settings');
    if (!box.hidden && !box.contains(e.target) && !e.target.closest('#settings-btn')) box.hidden = true;
  });

  /* ---------- data helpers ---------- */
  const findBook = id => BOOKS.find(b => b.id === id);
  function findLecon(book, n) {
    for (const u of book.units) for (const l of u.lecons) if (l.n === n) return { unit: u, lecon: l };
    return null;
  }
  // practice sentences: split prose paragraphs when Chinese and French sentence counts agree
  function sentences(lecon) {
    const out = [];
    let head = '';
    for (const r of lecon.text) {
      if (r.h) { head = r.h; continue; }
      const zs = r.zh.replace(/^–\s*/, '').split(/(?<=[。！？])(?=.)/);
      const fs = r.fr.replace(/^–\s*/, '').split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý–])/);
      const es = (r.en || '').replace(/^–\s*/, '').split(/(?<=[.!?])\s+(?=[A-Z–])/);
      if (!r.fr.startsWith('–') && zs.length > 1 && zs.length === fs.length) zs.forEach((z, i) => out.push({ zh: z.trim(), fr: fs[i].trim(), en: (es.length === fs.length ? es[i] : r.en || '').trim(), head }));
      else out.push({ zh: r.zh.replace(/^–\s*/, ''), fr: r.fr.replace(/^–\s*/, ''), en: (r.en || '').replace(/^–\s*/, ''), head });
    }
    return out;
  }
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function coverHTML(book, tag = 'a') {
    if (book.flat) return `<${tag} class="cover sons nlf${book.wordsOnly ? ' tcf' : ''}" ${tag === 'a' ? `href="#/${book.id}"` : ''} aria-label="${esc(book.title)}">
      <div class="c-zh">${book.wordsOnly ? bi('备考<br>' + book.level, 'Ready for<br>' + book.level) : bi('通往<br>' + (book.level || 'A1'), 'Road<br>to ' + (book.level || 'A1'))}</div><div class="c-fr" lang="fr">${esc(book.fr)}</div><div class="c-num" lang="fr">${esc(book.level || 'A1')}</div>
      <svg viewBox="0 0 200 90" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" aria-hidden="true">
        <path d="M0 86 Q60 70 100 78 T200 60"/><path d="M0 90 Q70 76 110 84 T200 70" stroke-width=".7"/>
        <path d="M40 74V40M40 40l-12 8M40 40l12 8M40 52l-9 7M40 52l9 7"/><path d="M120 70V30M120 30l-14 10M120 30l14 10M120 46l-11 9M120 46l11 9"/>
        <path d="M168 20q6-8 12 0q-6 8-12 0z" stroke-width=".8"/>
      </svg></${tag}>`;
    return `<${tag} class="cover" ${tag === 'a' ? `href="#/${book.id}"` : ''} aria-label="${esc(book.title)}">
      <div class="c-zh">${bi('你好<br>法语', 'Hello<br>French')}</div><div class="c-fr" lang="fr">${esc(book.fr)}</div><div class="c-num">1</div>
      <svg viewBox="0 0 200 90" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" aria-hidden="true">
        <path d="M0 88h200M8 88V52h26v36M12 52l9-12 9 12M14 60h5v6h-5zM24 60h5v6h-5zM14 72h5v6h-5zM24 72h5v6h-5z"/>
        <path d="M44 88V38h34v50M44 38l17-14 17 14M50 46h7v9h-7zM65 46h7v9h-7zM50 62h7v9h-7zM65 62h7v9h-7zM57 78h8v10h-8z"/>
        <path d="M70 26v-6h4v6"/>
        <path d="M120 88l14-70 14 70M126 58h16M129 40h10M134 18v-8M124 88q10-16 20 0"/>
        <path d="M160 88V60h30v28M160 60l15-10 15 10M166 66h6v8h-6zM178 66h6v8h-6z"/>
        <path d="M92 20q6-6 12 0M98 14q5-5 10 0" stroke-width=".8"/>
      </svg></${tag}>`;
  }

  /* ---------- router ---------- */
  let cleanup = () => { };
  window.NH_LANG = () => L();
  function applyDys() { document.documentElement.classList.toggle('dys', settings.dys !== false); }
  applyDys();
  function setFocus(v) {
    settings.focus = !!v; saveSettings();
    const c = $('#s-focus'); if (c) c.checked = settings.focus;
    const b = $('#focus-btn'); if (b) b.setAttribute('aria-pressed', settings.focus);
    if (window.FOCUS) FOCUS.set(settings.focus);
  }
  window.NH_SET_FOCUS = setFocus;
  if (window.FOCUS) FOCUS.set(!!settings.focus);
  { const b = $('#focus-btn'); if (b) { b.setAttribute('aria-pressed', !!settings.focus); b.onclick = () => setFocus(!settings.focus); } }
  function route() {
    CLOUD.flush();
    cleanup(); cleanup = () => { };
    TTS.stop(); seqToken++;
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    const crumbs = $('#crumbs');
    // NLF books: fetch their in-depth cards before the first page that shows them
    const deepBooks = parts[0] === 'review' ? [...new Set(Object.values(SRS.all()).map(e => e.book))] : [parts[0]];
    const deepPending = deepBooks.filter(b => DEEP_FILE[b] && !deepReady(b));
    if (deepPending.length) {
      const h = location.hash;
      main.innerHTML = `<p class="deep-wait">${bi('加载中…', 'Loading…')}</p>`;
      Promise.all(deepPending.map(loadDeep)).then(() => { if (location.hash === h) route(); });
      return;
    }
    // focus mode only kicks in on practice pages
    if (window.FOCUS) FOCUS.page((BOOKS.some(b => b.id === parts[0]) && parts.length >= 2) || (parts[0] === 'review' && !!parts[1]) || (parts[0] === 'study' && !!parts[1]) || (parts[0] === 'sons' && parts.length >= 2));
    // curtain colour of the reading plate, by section
    document.body.dataset.drape = { journal: 'green', sons: 'blue', review: 'red', tools: 'cream', mine: 'green', verbes: 'blue', me: 'red', today: 'green', study: 'green' }[parts[0]] || 'yellow';
    window.scrollTo(0, 0);
    if (!parts.length) { crumbs.innerHTML = ''; return viewHome(); }
    if (parts[0] === 'today' || parts[0] === 'study') {
      crumbs.innerHTML = `<a href="#/today">${bi('今日学习', 'Today')}</a>`;
      if (!window.STUDY) { location.hash = '#/'; return; }
      return STUDY.view(parts);
    }
    if (parts[0] === 'journal') { crumbs.innerHTML = `<span>${bi('法语日记', 'Journal')}</span>`; return viewJournal(parts[1]); }
    if (parts[0] === 'mine') { crumbs.innerHTML = `<span>${bi('生词本', 'My words')}</span>`; return viewMine(parts[1]); }
    if (parts[0] === 'tools') {
      crumbs.innerHTML = `<span>${bi('工具', 'Tools')}</span>`;
      const [t, qs] = (parts[1] || 'lookup').split('?');
      return viewTools(t, qs ? decodeURIComponent((qs.match(/q=([^&]*)/) || [])[1] || '') : '');
    }
    if (parts[0] === 'sons') {
      crumbs.innerHTML = `<a href="#/sons">${esc(SB().title)}</a>`;
      return parts[1] ? viewSoundLesson(parts[1], parts[2] || 'learn') : viewSounds();
    }
    if (parts[0] === 'verbes' && parts[1] === 'practice') { crumbs.innerHTML = `<span>${bi('动词练习', 'Verb practice')}</span>`; return viewVerbPractice(); }
    if (parts[0] === 'verbes') { crumbs.innerHTML = `<span>${bi('动词词典', 'Verb dictionary')}</span>`; return viewVerbs(decodeURIComponent(parts[1] || '')); }
    if (parts[0] === 'me') { crumbs.innerHTML = `<span>${bi('我的打卡与邮册', 'My streak & stamp album')}</span>`; return viewMe(); }
    if (parts[0] === 'cards') { crumbs.innerHTML = `<span>${bi('今日闪卡', 'Flashcards today')}</span>`; return viewCards(); }
    if (parts[0] === 'review') { crumbs.innerHTML = `<span>${bi('错题本 · 每日复习', 'Mistake book · daily review')}</span>`; return viewReview(parts[1]); }
    const book = findBook(parts[0]);
    if (!book) { location.hash = '#/'; return; }
    if (parts.length === 1) {
      crumbs.innerHTML = `<a href="#/${book.id}">${esc(book.title)}</a>`;
      return viewBook(book);
    }
    const n = +parts[1].replace(/\D/g, '');
    const found = findLecon(book, n);
    if (!found) { location.hash = '#/' + book.id; return; }
    crumbs.innerHTML = found.lecon.label ? `<a href="#/${book.id}">${esc(book.title)}</a><span class="sep">›</span><span>${esc(found.lecon.label)}</span>`
      : `<a href="#/${book.id}">${esc(book.title)}</a><span class="sep">›</span><a href="#/${book.id}">Unité ${found.unit.n}</a><span class="sep">›</span><span>Leçon ${n}</span>`;
    viewLecon(book, found.unit, found.lecon, parts[2] || 'vocab');
  }
  window.addEventListener('hashchange', route);

  /* ---------- views ---------- */
  function reviewBanner() {
    const due = SRS.due().length + verbItems(VSRS.due()).length;
    const total = Object.values(SRS.all()).filter(e => !e.done).length + verbItems(VSRS.active()).length;
    if (!total) return '';
    return `<a class="review-banner" href="#/review"><span class="rb-n">${due}</span>
      <span><b>${due ? '今天要复习' : '今天的复习完成了'}</b><br><span class="kbd">错题本里共 ${total} 条 · 点击进入</span></span></a>`;
  }

  // what was written instead of this item: stored attempts, plus older typo-log entries for words
  function wrongTries(e) {
    const out = (e.tries || []).map(x => x.t);
    if (e.kind === 'word') {
      const acc = new Set([e.fr, ...forms(e.fr).accept].map(norm));
      ERRS.all().filter(x => !x.q && acc.has(norm(x.c))).reverse().forEach(x => { if (!out.includes(x.t)) out.push(x.t); });
    }
    return out.slice(0, 3);
  }
  const isWord = e => e.kind === 'word' || e.kind === 'meaning';
  const itemWhere = e => e.kind === 'verb' ? bi('动词变位', 'Verbs') : leconName(e.n);
  const itemSay = e => e.kind === 'verb' ? vpSay(e.fr) : isWord(e) ? forms(e.fr).say : e.fr;
  // what a verb item asks for: être · nous — présent 现在时
  const verbAsk = e => `<span lang="fr">${esc(e.verb)} · ${esc(VP_PERSON[e.i])}</span> · <span lang="fr">${esc(vpTense(e.t).fr)}</span> ${esc(bi(vpTense(e.t).zh, vpTense(e.t).en))}`;
  const itemMean = e => e.kind === 'cloze' ? esc(e.zh) : e.kind === 'verb' ? verbAsk(e) : G(e);
  const triesHTML = e => {
    const t = wrongTries(e); if (!t.length) return '';
    const cut = x => x.length > 60 ? x.slice(0, 58) + '…' : x;
    return `<div class="err-tries">${e.kind === 'meaning' ? bi('选成过', 'You picked') : bi('写成过', 'You wrote')}${CL()}${t.map(x => `<s lang="fr">${esc(cut(x))}</s>`).join('<span class="sep">·</span>')}</div>`;
  };
  // tips under a mistake-book row: the word's own memory tip (always visible) and, on tap, picture + memory tricks + example
  function errTipHTML(e) {
    const v = realV(e), tip = e.pos === '变位' ? verbTip(e.zh.split(' · ')[0].replace(/^(se |s')/, '')) : wordTip(e.n, v), more = e.pos === '变位' ? '' : exBox(v);
    return (tip ? `<div class="err-tip">${tip}</div>` : '') + (more ? `<button class="deep-btn" data-errmore type="button">${bi('图片 · 记忆窍门', 'Picture · memory tricks')}</button><div class="err-more" hidden>${more}</div>` : '');
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-errmore]');
    if (!b) return;
    e.stopPropagation(); e.preventDefault();
    const m = b.nextElementSibling; if (m) m.hidden = !m.hidden;
  }, true);
  function viewReview(sub) {
    document.title = bi('错题本 · 每日复习', 'Mistake book · daily review');
    // (the tag column is narrow: a short English word, and no added translation in the three-language mode)
    const KIND = { word: '单词', meaning: L() === 'en' ? 'Quiz' : '<span data-tr>选意思</span>', cloze: '填空', sentence: '句子' };
    const items = Object.entries(SRS.all()).map(([id, e]) => ({ id, ...e })).filter(e => !e.moved);
    const words = items.filter(e => !e.done), verbs = verbItems(VSRS.active()).sort((a, b) => a.due.localeCompare(b.due));
    const due = [...SRS.due(), ...verbItems(VSRS.due())];
    const active = [...words, ...verbs];
    const doneN = items.length - words.length + verbItems(Object.values(VSRS.all()).filter(e => e.done)).length;
    if (sub === 'learn' || sub === 'early-learn') {
      main.innerHTML = '<div class="toolbar"><a class="btn ghost small" href="#/review">‹ 返回错题本</a></div><div id="drill"></div>';
      return reviewLearn($('#drill'), sub === 'learn' ? due : active, sub === 'learn' ? '#/review/go' : '#/review/early');
    }
    if (sub === 'go' || sub === 'listen' || sub === 'early' || sub === 'early-listen') {
      main.innerHTML = '<div class="toolbar"><a class="btn ghost small" href="#/review">‹ 返回错题本</a></div><div id="drill"></div>';
      return reviewDrill($('#drill'), shuffle(sub.startsWith('early') ? active : due));
    }
    const byLecon = {};
    words.sort((a, b) => a.n - b.n || a.due.localeCompare(b.due)).forEach(e => (byLecon[e.n] = byLecon[e.n] || []).push(e));
    const old = words.filter(mqOld);
    const today = dayStr();
    const meta = e => `<span class="err-meta">错 ${e.wrong} 次<br>${e.due <= today ? '<b class="w-miss">&nbsp;今天&nbsp;</b>' : e.due.slice(5).replace('-', '/') + ' 复习'}</span>
          <button class="err-del" data-id="${esc(e.id)}" ${e.kind === 'verb' ? 'data-verb' : ''} title="移出错题本" aria-label="移出错题本">×</button>`;
    const verbRow = e => `<div class="err-row">
          <span class="err-kind">${bi('动词', 'Verb')}</span>
          <div class="err-body"><div lang="fr">${playBtn(itemSay(e))} ${esc(e.fr)}</div><div class="lzh">${verbAsk(e)} · ${esc(vpMean(window.VERBDICT.get(e.verb)))}</div>${triesHTML(e)}${verbTip(e.verb) ? `<div class="err-tip">${verbTip(e.verb)}</div>` : ''}</div>
          ${meta(e)}
        </div>`;
    const wordRow = e => `<div class="err-row${gx(e.pos)}">
          <span class="err-kind">${KIND[e.kind]}</span>
          <div class="err-body"><div lang="fr">${playBtn(itemSay(e))} ${esc(e.fr)}${isWord(e) && hasDeep(e.fr) ? `<button class="deep-btn" data-deep="${esc(e.fr)}" lang="zh">${bi('详解', 'In depth')}</button>` : ''}</div><div class="lzh">${e.kind === 'cloze' ? esc(e.zh) : G(e)}${e.pos ? ' · ' + esc(e.pos) : ''}</div>${triesHTML(e)}${e.kind === 'word' ? spotLine(e) : ''}${isWord(e) ? errTipHTML(e) : ''}${old.includes(e) ? `<button class="deep-btn" data-tomq="${esc(e.id)}" type="button">${bi('改成选意思', 'Review as meaning quiz')}</button>` : ''}</div>
          ${meta(e)}
        </div>`;
    const section = (title, list, row, lang = ' lang="fr"') => `
        <section class="unit"><div class="unit-title"><h2${lang}>${title}</h2><span>${list.length} 条</span></div>
        ${list.map(row).join('')}</section>`;
    main.innerHTML = `
      <p class="kicker" lang="fr">Révision du jour</p>
      <h1 style="font-size:44px">错题本</h1>
      <p class="hint-text" style="margin-top:8px">${bi('练习里写错、选意思选错、动词变位写错、用了提示或背漏的内容会自动记下来。第二天出现在这里，选意思选错的复习时还是选意思。答对后隔 2、4、7、15 天再复习，连续答对 5 次就算掌握；答错会重新从明天开始。', 'Whatever you write wrong, pick wrong in the meaning quiz, conjugate wrong, take a hint for or leave out when reciting is saved here. It comes back tomorrow; meaning-quiz misses come back as meaning questions. After a right answer it returns in 2, 4, 7 and 15 days, and 5 in a row means learned; a wrong answer starts again from tomorrow.')}</p>
      <div class="toolbar"><a class="btn ghost small" href="#/verbes/practice">${bi('动词练习', 'Verb practice')} ›</a></div>
      <div class="review-stats">
        <div><b>${due.length}</b><span>今天到期</span></div>
        <div><b>${active.length}</b><span>还在复习</span></div>
        <div><b>${doneN}</b><span>已掌握</span></div>
      </div>
      <div class="toolbar">
        ${due.length ? `<a class="btn ghost" href="#/review/learn">${bi('先学一遍', 'Study first')}</a><a class="btn" href="#/review/go">开始今天的复习（${due.length}）</a>`
          : `<span class="btn ghost" aria-disabled="true">今天没有要复习的</span>`}
        ${active.length && !due.length ? `<a class="btn ghost" href="#/review/early-learn">${bi('先学一遍', 'Study first')}</a><a class="btn ghost" href="#/review/early">提前复习全部</a>` : ''}
        <span class="spacer"></span>
        <button class="btn ghost small" id="exp">导出备份</button>
        <label class="btn ghost small" style="cursor:pointer">导入<input type="file" id="imp" accept=".json" hidden></label>
      </div>
      ${old.length ? `<div class="notice"><p style="margin:0 0 10px">${bi(`以前「选意思」选错的词是按默写存的，网站分不清哪些是。下面带「改成选意思」按钮的 ${old.length} 个词可能是：选意思错的，就点它的按钮。`, `Meaning-quiz misses used to be saved as words to write, and the site cannot tell which ones they were. The ${old.length} words below with a "Review as meaning quiz" button may be some: press it on the ones you missed in the quiz.`)}</p>
        <div class="toolbar" style="margin:0"><button class="btn ghost small" id="mq-old-all">${bi(`这 ${old.length} 个全部改成选意思`, `Switch all ${old.length}`)}</button><button class="btn ghost small" id="mq-old-no">${bi('剩下的保持默写', 'Keep the rest as writing')}</button></div></div>` : ''}
      ${errorAnalysisHTML()}
      ${active.length ? (verbs.length ? section(bi('动词变位', 'Verbs'), verbs, verbRow, '') : '') + Object.entries(byLecon).map(([n, list]) => section(leconName(+n), list, wordRow)).join('')
        : '<p class="notice">错题本还是空的。去做几课练习吧，写错的会自动出现在这里。</p>'}`;
    $$('.err-del', main).forEach(b => b.onclick = () => { (b.hasAttribute('data-verb') ? VSRS : SRS).remove(b.dataset.id); viewReview(); });
    $$('[data-tomq]', main).forEach(b => b.onclick = () => { SRS.toMeaning([b.dataset.tomq]); viewReview(); });
    const oldAll = $('#mq-old-all', main); if (oldAll) oldAll.onclick = () => { SRS.toMeaning(old.map(e => e.id)); viewReview(); };
    const oldNo = $('#mq-old-no', main); if (oldNo) oldNo.onclick = () => { store.set('mqsplit-done', true); viewReview(); };
    $('#exp', main).onclick = () => BACKUP.download();
    $('#imp', main).onchange = async e => {
      try { BACKUP.merge(JSON.parse(await e.target.files[0].text())); viewReview(); }
      catch { alert(tr('这个文件读不出来。').replace(' · ', '\n')); }
    };
  }

  const promptSay = e => e.kind === 'cloze' ? e.zh.replace('____', e.fr).replace(/^–\s*/, '') : isWord(e) && e.pos !== '变位' ? forms(e.fr).say : e.fr;
  // round 1 is the real review (updates the schedule); later rounds practise the misses until all are right
  /* ---------- spelling aids (dys.js): syllable chunks, letter comparison, spell aloud, tiles ---------- */
  const dysOn = () => settings.dys !== false && !!window.DYS;
  const frHTML = t => dysOn() ? DYS.chunk(t) : esc(t);
  // everything you have written instead of this word (typo log + stored attempts)
  function attemptsFor(e) {
    const acc = new Set([e.fr, ...forms(e.fr).accept].map(norm));
    const out = ERRS.all().filter(x => !x.q && acc.has(norm(x.c))).map(x => x.t);
    const have = new Set(out.map(norm));
    (e.tries || []).forEach(x => { if (!have.has(norm(x.t))) out.push(x.t); });
    return out;
  }
  // where in the word you usually slip: { text, marks, target } or null
  function spotInfo(e) {
    if (!window.DYS || e.kind !== 'word') return null;
    const target = closest(e.fr, '');
    const at = attemptsFor(e).filter(t => /\s/.test(norm(t)) === /\s/.test(norm(target)));
    const r = at.length ? DYS.spots(target, at, L()) : null;
    return r ? { ...r, target } : null;
  }
  const spotLine = e => { const r = spotInfo(e); return r ? `<p class="err-spot">${bi('提醒', 'Watch')}${CL()}${esc(r.text)}</p>` : ''; };
  const dysCompare = (c, typed) => window.DYS && typed && String(typed).trim() ? DYS.compare(c, typed, L()) : '';
  const dysTools = () => window.DYS ? `<button class="btn ghost small" id="dys-spell" type="button">${bi('读字母', 'Say the letters')}</button><button class="btn ghost small" id="dys-tiles" type="button">${bi('字母拼块', 'Letter tiles')}</button>` : '';
  function bindDys(box, getWord, inp) {
    const sp = $('#dys-spell', box), tl = $('#dys-tiles', box); if (!sp) return;
    const panel = () => { let p = $('#dys-panel', box); if (!p) { p = document.createElement('div'); p.id = 'dys-panel'; (inp.closest('.drill') || box).insertBefore(p, $('.drill-actions', box)); } return p; };
    sp.onclick = () => { const p = panel(), w = getWord(); p.innerHTML = `<div class="dys-box"><div class="sp-syl" lang="fr">${DYS.chunk(w)}</div>${DYS.spellRow(w)}</div>`; DYS.spell(w, p.querySelector('.sp-row'), (t, cb) => TTS.say(t, cb)); };
    tl.onclick = () => { const p = panel(), w = getWord(); if (/\s/.test(w.trim())) { p.innerHTML = `<p class="kbd">${bi('这个词有空格，拼块只适合单个词。', 'Tiles work for single words only.')}</p>`; return; } p.innerHTML = '<div class="dys-box"></div>'; DYS.tiles(p.firstChild, w, v => { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); }); };
  }
  // study pass before the review: one card per item — word, sound, meaning, tip, in-depth card — then go to the drill
  // points for studying: +1 per card the first time it is seen today, +5 / +3 for finishing the pass (once a day)
  function learnPoints(e, pass) {
    const t = dayStr(); let d = store.get('learned', {});
    if (d.d !== t) d = { d: t, ids: [], done: [] };
    const id = `${e.book || ''}|${e.n}|${e.fr}`;
    if (d.ids.includes(id)) return 0;
    d.ids.push(id); store.set('learned', d); XP.gain(1, bi('先学一遍', 'Study first')); return 1;
  }
  function learnBonus(key, pts) {
    const t = dayStr(); let d = store.get('learned', {});
    if (d.d !== t) d = { d: t, ids: [], done: [] };
    if (d.done.includes(key)) return 0;
    d.done.push(key); store.set('learned', d); XP.gain(pts, bi('学完一遍', 'Finished a study pass')); return pts;
  }
  function reviewLearn(box, list, next, opts = {}) {
    const items = opts.onNext ? [...list] : [...list].sort((a, b) => (a.n ?? 1e9) - (b.n ?? 1e9));   // verbs (no leçon) last
    let i = 0, earned = 0;
    const advance = () => { earned += learnPoints(items[i]); i++; draw(); };
    const draw = () => {
      if (i >= items.length) {
        const bonus = learnBonus('pass:' + (opts.title || next), opts.onNext ? 5 : 3); earned += bonus;
        box.innerHTML = `<div class="drill learn-done"><h2>${bi('学完了', 'All studied')}</h2>
          <div class="score">${earned ? '+' + earned : '0'}<small> ${bi('分', 'pts')}</small></div>
          <p class="hint-text">${earned ? bi(`${items.length} 个都看过一遍了。看一个新词 +1 分，学完整遍 +${opts.onNext ? 5 : 3} 分（每天各算一次）。`, `All ${items.length} studied. +1 for each new card, +${opts.onNext ? 5 : 3} for finishing (once a day).`) : bi(`${items.length} 个今天都已经学过，积分已经算过了。`, `You studied all ${items.length} today already — points were counted.`)} ${opts.onNext ? bi('现在默写巩固一下。', 'Now write them out.') : bi('现在默写巩固一下。', 'Now write them out.')}</p>
          <div class="toolbar">${opts.onNext ? `<button class="btn" id="lr-go">${opts.nextLabel}</button>` : `<a class="btn" href="${next}">${bi('开始复习', 'Start the review')}</a>`}<button class="btn ghost" id="lr-again">${bi('再看一遍', 'Go through again')}</button></div></div>`;
        $('#lr-again', box).onclick = () => { i = 0; earned = 0; draw(); };
        if (opts.onNext) $('#lr-go', box).onclick = opts.onNext;
        return;
      }
      const e = items[i], word = isWord(e), verb = e.kind === 'verb';
      const say = itemSay(e);
      const tip = verb ? verbTip(e.verb) : word ? wordTip(e.n, realV(e)) : '';
      box.innerHTML = `<div class="drill learn-card ${word && gender(e.pos) ? 'g-' + gender(e.pos) : ''}${word ? gx(e.pos) : ''}">
        <div class="prog-line"><span class="kbd">${i + 1} / ${items.length}</span><span class="kbd" ${verb ? '' : 'lang="fr"'}>${esc(itemWhere(e))}</span></div>
        <div class="lc-fr" lang="fr">${playBtn(say)} ${word ? artHint(e) : ''}<b>${word ? frHTML(e.fr) : esc(e.fr)}</b></div>
        <div class="lc-mean">${verb ? `${verbAsk(e)} · ${esc(vpMean(window.VERBDICT.get(e.verb)))}` : e.kind === 'cloze' ? esc(e.zh) : G(e)}${e.pos ? ` <span class="pos ${gender(e.pos) ? 'g-' + gender(e.pos) : ''}">${esc(e.pos)}</span>` : ''}</div>
        ${e.wrong ? `<p class="kbd">${bi(`写错过 ${e.wrong} 次`, `Missed ${e.wrong} times`)}</p>` : ''}
        ${triesHTML(e)}
        ${(() => { const r = spotInfo(e); return r ? `<div class="lc-spot" lang="fr">${DYS.marked(r.target, r.marks)}</div>${spotLine(e)}` : ''; })()}
        ${tipBox(tip)}${word ? exBox(realV(e)) : ''}
        ${word && hasDeep(e.fr) ? `<button class="deep-btn lc-deep" data-deep="${esc(e.fr)}">${bi('看详解', 'In-depth card')}</button>` : ''}
        <div class="toolbar lc-nav">
          <button class="btn ghost" id="lr-prev" ${i ? '' : 'disabled'}>‹ ${bi('上一个', 'Back')}</button>
          <span class="spacer"></span>
          <button class="btn" id="lr-next">${i + 1 < items.length ? bi('下一个', 'Next') + ' ›' : bi('学完了', 'Done') + ' ✓'}</button>
        </div>
        <p class="kbd">${bi('← → 键翻页，空格再听一遍', '← → to move, Space to hear again')}</p></div>`;
      $('#lr-prev', box).onclick = () => { if (i) { i--; draw(); } };
      $('#lr-next', box).onclick = advance;
      TTS.say(say);
    };
    const key = ev => {
      if (!box.isConnected) return document.removeEventListener('keydown', key);
      if (document.querySelector('.deep-ov') || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
      if (ev.key === 'ArrowRight') { ev.preventDefault(); if (i < items.length) advance(); }
      else if (ev.key === 'ArrowLeft') { ev.preventDefault(); if (i) { i--; draw(); } }
      else if (ev.key === ' ' && i < items.length) { ev.preventDefault(); TTS.say(itemSay(items[i])); }
    };
    document.addEventListener('keydown', key);
    draw();
  }

  function reviewDrill(box, queue, round = 1) {
    const practice = round > 1;
    // errorless review: wrong answers are copied right once (the wrong spelling is cleared away),
    // "I'm stuck" shows the answer to memorise instead of guessing; words missed 3+ times are shown automatically before you write
    let i = 0, answered = false, right = 0, stage = 'ask', peeked = false;
    let offKeys = null;   // keys 1–4 / Enter of a meaning question
    const wrong = [];
    const answerOf = e => e.kind === 'word' ? closest(e.fr, '') : e.fr;
    const countHTML = e => `<div class="count">${practice ? bi(`练习 ${round - 1} · `, `Practice ${round - 1} · `) : ''}${i + 1} / ${queue.length} · ${itemWhere(e)}</div>
        <div class="bar"><i style="width:${i / queue.length * 100}%"></i></div>`;
    // move the schedule in whichever book the item lives in; returns the feedback label
    const record = (e, good, typed) => {
      const bk = e.kind === 'verb' ? VSRS : SRS;
      if (peeked && good) {
        if (!practice) bk.again(e);
        return bi('写对了（先看过答案）· 明天再巩固一次', 'Right (after a look) · once more tomorrow');
      }
      if (practice) {
        if (good) XP.gain(1, bi('练习答对', 'Practice right'));
        return good ? bi('对了', 'Right') : bi('还没对，等下再来', 'Not yet — it will come back');
      }
      if (!good) { bk.miss(e, typed); return '明天再来一次'; }
      const early = e.kind === 'verb' && e.due > dayStr();   // the verb book only moves on when the form was due
      bk.hit(e); XP.gain(3, '复习答对');
      if (early) return bi('答对了 · 还是按原来的日期复习', 'Correct · its review date stays the same');
      return `答对了 · ${(e.box || 0) + 1 >= GAPS.length ? '已掌握' : GAPS[Math.min((e.box || 0) + 1, GAPS.length - 1)] + ' 天后再复习'}`;
    };
    // a word missed in the Meaning quiz comes back as one: pick its meaning, nothing to type
    const drawMeaning = e => {
      const { v, pool } = mqEntry(e);
      const { list: opts, pics } = mqOptions(v, pool, mqUsePics(v));
      box.innerHTML = `<div class="drill mq-card">
        ${countHTML(e)}
        ${mqQuestionHTML(v, opts, pics)}
        <div class="drill-actions"><span class="spacer"></span><span class="kbd"><kbd>1</kbd>–<kbd>4</kbd> ${bi('选择', 'choose')} · <kbd>Enter</kbd> ${bi('下一个', 'next')}</span></div>
        <div id="fb"></div></div>`;
      if (store.get('vauto', false)) setTimeout(() => { if (queue[i] === e && !answered && box.isConnected) TTS.say(forms(v.fr).say); }, 200);
      const next = () => { i++; draw(); };
      const choose = k => {
        if (answered) return; answered = true;
        const good = opts[k] === v;
        mqMark(box, opts, v, k);
        if (good) right++; else wrong.push(e);
        const lab = record(e, good, k < 0 ? '' : opts[k].fr);
        MASTER.know(e.book, e.n, e.fr, good);
        $('#fb', box).innerHTML = `<div class="feedback ${good ? 'ok' : 'bad'}"><span class="lab">${lab}</span>
          ${good ? '' : mqAnswerHTML(v, opts, pics, k) + tipBox(wordTip(e.n, v)) + exBox(v)}
          <div class="drill-actions"><button class="btn small" id="mq-next">${i + 1 >= queue.length ? bi('看结果', 'See the result') : bi('下一个 ›', 'Next ›')}</button></div></div>`;
        const nb = $('#mq-next', box); nb.onclick = next; nb.focus({ preventScroll: true });
        if (good) setTimeout(() => { if (nb.isConnected) next(); }, pics ? 1500 : 1000);
        else TTS.say(forms(v.fr).say);
      };
      mqBind(box, opts, choose);
      const keys = ev => {
        if (!box.isConnected) return document.removeEventListener('keydown', keys);
        if (document.querySelector('.deep-ov') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || ev.metaKey || ev.ctrlKey || ev.altKey) return;
        if (ev.key >= '1' && ev.key <= '4' && +ev.key <= opts.length) { ev.preventDefault(); choose(+ev.key - 1); }
        else if (ev.key === 'Enter' && answered) { ev.preventDefault(); next(); }
      };
      document.addEventListener('keydown', keys);
      offKeys = () => document.removeEventListener('keydown', keys);
    };
    const draw = () => {
      if (offKeys) { offKeys(); offKeys = null; }
      if (i >= queue.length) {
        const allRight = !wrong.length;
        box.innerHTML = `<div class="drill summary"><p class="kicker" lang="fr">${practice ? bi(`第 ${round - 1} 轮练习`, `Practice round ${round - 1}`) : 'Bilan'}</p>
          <div class="score">${right} / ${queue.length}</div>
          <p>${allRight ? (practice ? bi('全部答对了！今天的错题都练会了。', 'All right! You have learned today\'s misses.') : bi('全部答对！', 'All correct!'))
            : practice ? bi(`还有 ${wrong.length} 个没写对，再来一轮。`, `${wrong.length} still wrong — one more round.`)
            : bi('答错的明天会再出现。现在可以先把它们练对。', 'The ones you missed come back tomorrow. Practise them now until they are right.')}</p>
          ${wrong.length ? `<ul>${wrong.map(e => `<li><span lang="fr">${esc(e.fr)}</span><span class="w-zh">${itemMean(e)}</span></li>`).join('')}</ul>` : ''}
          <div class="drill-actions" style="justify-content:center">
            ${wrong.length ? `<button class="btn" id="again-wrong">${bi(`练习答错的（${wrong.length}）`, `Practise the misses (${wrong.length})`)}</button>` : ''}
            <a class="btn ${wrong.length ? 'ghost' : ''}" href="#/review">${bi('回到错题本', 'Back to mistake book')}</a>${slipBtn('slip')}</div></div>`;
        $('#slip', box).onclick = () => printSlip(practice ? bi(`错题练习 · 第 ${round - 1} 轮`, `PRATIQUE · TOUR ${round - 1}`) : bi('今日复习', 'RÉVISION DU JOUR'),
          [pad(bi('题数', 'Questions'), queue.length), pad(bi('答对', 'Justes'), right), pad(bi('今日分数', 'Points'), XP.today().xp), pad(bi('连续天数', 'Série'), XP.streak()),
            ...(wrong.length ? ['', bi('要再看看：', 'À revoir :'), ...wrong.slice(0, 12).map(e => '  ' + e.fr.slice(0, 26))] : ['', bi('全部答对！', 'Sans faute !')])]);
        if (wrong.length) $('#again-wrong', box).onclick = () => reviewDrill(box, shuffle(wrong), round + 1);
        return;
      }
      const e = queue[i]; answered = false; stage = 'ask'; peeked = false;
      if (e.kind === 'meaning') return drawMeaning(e);
      const word = e.kind !== 'sentence', verb = e.kind === 'verb';
      const tense = verb && vpTense(e.t);
      box.innerHTML = `<div class="drill">
        ${countHTML(e)}
        <div class="prompt${gx(e.pos)}">${verb
          ? `<div class="pzh" lang="fr" style="font-family:var(--serif)">${esc(e.verb)} · <b>${esc(VP_PERSON[e.i])}</b></div><div class="ppos">${esc(vpMean(window.VERBDICT.get(e.verb)))} · <span lang="fr">${esc(tense.fr)}</span> <small>${esc(bi(tense.zh, tense.en))}</small></div>`
          : `${e.kind === 'cloze'
          ? `<div class="pzh long" lang="fr" style="font-family:var(--serif)">${esc(e.zh).replace('____', '<u>&emsp;?&emsp;</u>')}</div><div class="ppos">填出空缺的词</div>`
          : `<div class="pmean ${e.zh.length > 30 ? 'long' : ''}">${MEAN(e)}</div>`}
          <div class="ppos">${playBtn(promptSay(e))} ${esc(e.kind === 'cloze' ? '' : e.pos || '')}</div>`}</div>
        ${word ? `<input class="answer-in" id="ans" lang="fr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${verb ? bi('例如：nous parlons', 'e.g. nous parlons') : bi('用法语写…', 'Write in French…')}">`
          : `<textarea class="answer-in" id="ans" lang="fr" rows="2" autocapitalize="off" spellcheck="false" placeholder="${bi('写出法语句子…', 'Write the French sentence…')}"></textarea>`}
        ${e.kind === 'word' ? spotLine(e) : ''}
        <div id="peek"></div>
        <div class="drill-actions"><button class="btn ghost small" id="skip">${bi('不会，看答案', 'Show answer')}</button>
          <button class="btn ghost small peek-btn" id="stuck">${bi('卡住了，先看一眼', 'Stuck — show me first')}</button>
          ${word && !verb ? dysTools() : ''}
          <span class="spacer"></span><span class="kbd"><kbd>Enter</kbd> 检查 / 下一个</span></div>
        <div id="fb"></div></div>`;
      const inp = $('#ans', box); inp.focus();
      if (!verb && store.get('vauto', false)) setTimeout(() => TTS.say(promptSay(e)), 200);   // for a verb the sound would be the answer
      inp.onkeydown = ev => {
        if (ev.key !== 'Enter' || ev.shiftKey) return;
        ev.preventDefault();
        if (stage === 'copy') return copyCheck();
        answered ? (i++, draw()) : check();
      };
      $('#skip', box).onclick = () => check(true);
      $('#stuck', box).onclick = () => peek(e);
      if (word && !verb) bindDys(box, () => answerOf(e), inp);
      // missed 3+ times: look first, then write — so the right spelling is the one that gets practised
      if (!practice && (e.wrong || 0) >= 3) peek(e, true);
    };
    // show the answer for a moment, then hide it and write it from memory
    const peek = (e, auto = false) => {
      if (answered) return;
      peeked = !auto; // only a look the learner asked for delays the schedule; the automatic one is just a study aid
      const inp = $('#ans', box), p = $('#peek', box), ans = answerOf(e);
      inp.value = ''; inp.disabled = true; $('#stuck', box).disabled = true;
      p.innerHTML = `<div class="peek-card"><span class="lab">${auto ? bi('这个错过好几次了，先看清楚再写', 'Missed this a few times — look first, then write') : bi('看清楚，记住它', 'Look carefully and remember it')}</span>
        <div class="peek-ans" lang="fr">${playBtn(itemSay(e))} ${e.kind === 'word' ? frHTML(ans) : esc(ans)}</div><i class="peek-bar"></i></div>`;
      TTS.say(itemSay(e));
      const ms = Math.min(7000, 2500 + ans.length * 90);
      p.querySelector('.peek-bar').style.animationDuration = ms + 'ms';
      setTimeout(() => {
        if (queue[i] !== e || answered) return;
        p.innerHTML = `<p class="kbd peek-now">${bi('现在凭记忆写出来', 'Now write it from memory')}</p>`;
        inp.disabled = false; inp.focus();
      }, ms);
    };
    // after a mistake: copy the right answer once, with the wrong one cleared away
    const copyCheck = () => {
      const e = queue[i], inp = $('#ans', box), val = inp.value;
      const ok = e.kind === 'sentence' ? diff(e.fr, val).perfect : e.kind === 'verb' ? vpAccept(e.fr).map(norm).includes(norm(val)) : checkWord(val, e.fr) === 'ok';
      if (!ok) { inp.classList.remove('shake'); void inp.offsetWidth; inp.classList.add('shake'); return; }
      stage = 'done'; answered = true;
      inp.classList.add('copied'); inp.readOnly = true;
      const c = $('#copy-note', box); if (c) c.innerHTML = `✓ ${bi('好，就是这个样子。按 Enter 继续', 'That\'s the one. Press Enter to go on')}`;
    };
    const check = (giveUp = false) => {
      const e = queue[i], val = $('#ans', box).value;
      if (!val.trim() && !giveUp) return;
      answered = true;
      const say = itemSay(e);
      let good, html, r = 'ok';
      if (e.kind === 'sentence') {
        const d = diff(e.fr, giveUp ? '' : val);
        good = d.perfect; html = giveUp ? esc(e.fr) : marked(e.fr, d.st);
        if (!good && !giveUp) ERRS.sentence(e.fr, val);
      } else if (e.kind === 'verb') {
        r = giveUp ? 'bad' : vpCheck(val, e.fr);
        good = r === 'ok'; html = esc(e.fr) + (r === 'accent' ? ' <span class="kbd">（注意重音）</span>' : '');
      } else {
        r = giveUp ? 'bad' : checkWord(val, e.fr);
        if (r !== 'ok' && !giveUp) ERRS.typed(e.kind === 'word' && e.pos !== '变位' ? closest(e.fr, val) : e.fr, val);
        good = r === 'ok'; html = (e.kind === 'word' ? frHTML(e.fr) : esc(e.fr)) + (r === 'accent' ? ' <span class="kbd">（注意重音）</span>' : '');
      }
      if (good) right++; else wrong.push(e);
      const lab = record(e, good, giveUp ? '' : val);
      $('#fb', box).innerHTML = `<div class="feedback ${good ? 'ok' : 'bad'}"><span class="lab">${lab}</span>
        <div class="ans${gx(e.pos)}" lang="fr">${playBtn(say)}<span>${html}</span></div>
        ${!good && !giveUp && e.kind === 'word' && r !== 'accent' ? dysCompare(answerOf(e), val) : ''}
        ${!good && !giveUp && e.kind === 'verb' && r !== 'accent' ? dysCompare(e.fr, val.trim()) : ''}
        ${e.kind === 'word' ? tipBox(e.pos === '变位' ? verbTip(e.zh.split(' · ')[0].replace(/^(se |s')/, '')) : wordTip(e.n, realV(e))) + exBox(realV(e)) : e.kind === 'verb' ? tipBox(verbTip(e.verb)) : ''}
        ${good ? '' : `<p class="copy-note" id="copy-note">${bi('照着上面的正确答案，在输入框里抄一遍', 'Copy the right answer above into the box once')}
          <button class="btn ghost small" id="copy-skip">${bi('跳过', 'Skip')}</button></p>`}</div>`;
      TTS.say(say);
      $('#stuck', box).disabled = true;
      if (!good) {
        // clear the wrong spelling away and make the right one the last thing typed
        const inp = $('#ans', box);
        stage = 'copy'; answered = false;
        inp.value = ''; inp.disabled = false; inp.placeholder = bi('抄一遍正确答案…', 'Copy the right answer…'); inp.focus();
        $('#copy-skip', box).onclick = () => { stage = 'done'; answered = true; i++; draw(); };
      }
    };
    draw();
  }

  function viewHome() {
    const book = BOOKS[0];
    document.title = bi('你好法语 · 默写本', 'Hello French · Cahier de dictée');
    main.innerHTML = `
      <section class="home">
        <div class="shelf">${coverHTML(book)}${soundCover()}${BOOKS.filter(b => b.flat).map(b => coverHTML(b)).join('')}</div>
        <div class="home-text">
          <p class="kicker" lang="fr">Cahier de dictée</p>
          <h1>${bi('今天写哪一课？', 'Which leçon today?')}</h1>
          <p>${bi('照着默写讲义整理的。法语点一下就会读。', 'Built from your dictation handouts. Tap any French to hear it.')}</p>
          <div class="toolbar"><a class="btn" href="#/${book.id}">${bi(`打开《${esc(book.title)}》`, `Open ${esc(book.title)}`)}</a><a class="btn ghost" href="#/sons">${bi(`打开《${esc(SB().title)}》`, `Open ${esc(SB().title)}`)}</a>${BOOKS.filter(b => b.flat).map(b => `<a class="btn ghost" href="#/${b.id}">${bi(`打开《${esc(b.zhTitle || b.title)}》`, `Open ${esc(b.title)}`)}</a>`).join('')}${FC.due().length ? `<a class="btn" href="#/cards">${bi('今日闪卡', 'Flashcards')} (${FC.due().length})</a>` : ''}<a class="btn ghost" href="#/journal">写今天的法语日记</a></div>
          ${backupNag()}${window.STUDY ? STUDY.banner() : ''}${reviewBanner()}
        </div>
      </section>`;
  }

  function progHTML(book, l, big = false) {
    const st = MASTER.stats(book.id, l);
    const bar = (label, a, b, done, cls = '', tip = '') => `<div class="pbar ${cls} ${done ? 'done' : ''}"><span class="pl" ${tip ? `title="${esc(tip)}"` : ''}>${label}</span>
      <span class="pt"><i style="width:${b ? a / b * 100 : 0}%"></i></span><span class="pn">${done ? '通过' : `${a}/${b}`}</span></div>`;
    // two bars for the words: the Meaning quiz (you know what it means) and typing (you can write it: this one decides 通过)
    return `<div class="prog ${big ? 'big' : ''}">${bar(bi('选意思', 'Meaning'), st.known, st.totalWords, false, 'mq', bi('在「选意思」里选对了意思的词', 'Words whose meaning you picked right in the Meaning quiz'))}${bar(bi('默写', 'Dictation'), st.words, st.totalWords, st.vocabDone, '', bi('默写、首测里写对的词（全部写对才算通过）', 'Words you wrote correctly in Dictation / First test (all of them = passed)'))}${book.flat ? '' : bar('课文', st.lines, st.totalLines, st.textDone)}</div>`;
  }
  // refresh the unit header's bars right away (after a Meaning-quiz answer)
  const refreshProg = (book, lecon) => { const hp = $('.lecon-head .prog'); if (hp) hp.outerHTML = progHTML(book, lecon, true); };

  function viewBook(book) {
    document.title = book.title + bi(' · 默写本', ' · Dictation');
    const PARTS = ['vocab', 'phrases', 'full', 'recite'];
    main.innerHTML = `
      <div class="book-head">${coverHTML(book, 'div')}<div><p class="kicker" lang="fr">${esc(book.fr)}</p><h1>${esc(L() === 'en' ? book.title : (book.zhTitle || book.title))}</h1></div></div>
      ${reviewBanner()}
      ${book.wordsOnly ? `<p class="hint-text">${bi('按级别分区，每课 100 个，考题里出现得越多排得越前。「Écrit et oral」区是只在写作和口语里常见的词。', 'Grouped by level, 100 per leçon, most frequent in the exam first. “Écrit et oral” holds words common only in writing and speaking.')}</p>
        <div class="modes sec-jump">${book.units.map(u => `<button class="mode" data-jump="${u.n}" lang="fr">${esc(u.label)}</button>`).join('')}</div>` : ''}
      ${book.units.map(u => `
        <section class="unit" id="unit-${u.n}">
          <div class="unit-title"><h2 lang="fr">${u.label ? esc(u.label) : 'Unité ' + u.n}</h2>${book.flat ? (u.label ? `<span>${bi(u.zh, u.en)}</span>` : '') : `<span>Leçon ${u.lecons[0].n}–${u.lecons[u.lecons.length - 1].n}</span>`}</div>
          <div class="lecons">${u.lecons.map(l => {
            const p = getProg(book.id, l.n);
            return `<a class="lecon-card" href="#/${book.id}/${l.n}">${lessonArt(l.n)}
              <div class="n" lang="fr">${l.label ? esc(l.label) : book.flat ? 'Unité ' + (l.n % 100) : 'Leçon ' + l.n}</div>
              <h3 lang="fr">${esc(l.title)}</h3>
              <div class="zh">${esc(l.zh)}</div>
              ${progHTML(book, l)}
            </a>`;
          }).join('')}</div>
        </section>`).join('')}
      <p class="footer-note">进度保存在这台设备的浏览器里。</p>
      <p class="credit">${bi('图片来源', 'Image credits')}${CL()}<a href="https://commons.wikimedia.org/wiki/File:ARCHITECTURE_ORDERS_Greeks_Etruscan_Roman_(Doric_Ionic_Corinthian_Tuscan_Composite)_by_Paolo_Villa_ENG_edition.pdf" target="_blank" rel="noopener">${bi('柱式', 'Architectural orders')} Paolo Villa, CC BY-SA 4.0</a> · <a href="https://commons.wikimedia.org/wiki/Category:Urania%27s_Mirror" target="_blank" rel="noopener">Urania's Mirror, Sidney Hall 1825 ${bi('（公有领域）', '(public domain)')}</a></p>`;
      $$('[data-jump]', main).forEach(btn => btn.onclick = () => $('#unit-' + btn.dataset.jump, main).scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  const ALLTABS = [['vocab', '词汇', 'Vocabulary'], ['phrases', '句子', 'Sentences'], ['full', '全文默写', 'Full dictation'], ['recite', '背诵', 'Recite']];
  function viewLecon(book, unit, lecon, tab) {
    const TABS = book.wordsOnly ? ALLTABS.filter(t => t[0] === 'vocab') : book.flat ? ALLTABS.filter(t => t[0] === 'vocab' || t[0] === 'phrases') : ALLTABS;
    if (!TABS.some(t => t[0] === tab)) tab = 'vocab';
    document.title = `${leconName(lecon.n)} · ${lecon.title}`;
    const all = book.units.flatMap(u => u.lecons);
    const idx = all.indexOf(lecon);
    const prev = all[idx - 1], next = all[idx + 1];
    main.innerHTML = `
      <header class="lecon-head">
        <p class="kicker" lang="fr">${lecon.label ? esc(book.title + ' · ' + lecon.label) : book.flat ? 'Unité ' + unit.n : `Unité ${unit.n} · Leçon ${lecon.n}`}</p>
        <h1 lang="fr">${esc(lecon.title)}</h1>
        <div class="zh">${esc(lecon.zh)}</div>
        ${progHTML(book, lecon, true)}
      </header>
      <nav class="tabs" role="tablist" ${TABS.length < 2 ? 'hidden' : ''}>${TABS.map((t, i) => `<button class="tab" role="tab" aria-selected="${t[0] === tab}" data-tab="${t[0]}"><b>${i + 1}</b>${bi(t[1], t[2])}</button>`).join('')}</nav>
      <section id="pane"></section>
      <div class="toolbar" style="margin-top:40px">
        ${prev ? `<a class="btn ghost small" href="#/${book.id}/${prev.n}">‹ ${leconName(prev.n)}</a>` : ''}
        <span class="spacer"></span>
        ${next ? `<a class="btn ghost small" href="#/${book.id}/${next.n}">${leconName(next.n)} ›</a>` : ''}
      </div>
      <div class="toolbar" style="justify-content:center"><button class="btn ghost small" id="worksheet">${bi('打印这一课的默写纸', 'Print a worksheet for this leçon')}</button>
        <button class="btn ghost small" id="worksheet-pdf">${bi('下载默写纸 PDF', 'Download the worksheet as PDF')}</button></div>`;
    $('#worksheet', main).onclick = () => printWorksheet(book, lecon);
    $('#worksheet-pdf', main).onclick = () => worksheetPdf(book, lecon);
    $$('.tab', main).forEach(b => b.onclick = () => { history.replaceState(null, '', `#/${book.id}/${lecon.n}/${b.dataset.tab}`); route(); });
    const pane = $('#pane');
    const ctx = { book, lecon, pane, save: (part, s) => setProg(book.id, lecon.n, part, s) };
    ({ vocab: paneVocab, phrases: panePhrases, full: paneFull, recite: paneRecite })[tab](ctx);
  }

  function modeBar(modes, cur, onPick, extra = '') {
    return `<div class="modes">${modes.map(([k, label]) => `<button class="mode" data-mode="${k}" aria-pressed="${k === cur}">${label}</button>`).join('')}<span class="spacer"></span>${extra}</div>`;
  }
  function bindModes(root, onPick) {
    $$('.mode', root).forEach(b => b.onclick = () => onPick(b.dataset.mode));
  }

  /* ----- custom word order (per leçon, within each part-of-speech group) ----- */
  const orderKey = (book, n) => `order:${book}:${n}`;
  function orderedVocab(book, lecon) {
    const saved = store.get(orderKey(book, lecon.n), null);
    if (!saved) return lecon.vocab.slice();
    const groups = [];
    lecon.vocab.forEach(v => { let g = groups.find(x => x.g === v.g); if (!g) groups.push(g = { g: v.g, items: [] }); g.items.push(v); });
    for (const g of groups) {
      const want = saved[g.g || ''] || [];
      const pos = v => { const i = want.indexOf(v.fr); return i < 0 ? 1e6 + g.items.indexOf(v) : i; };
      g.items.sort((a, b) => pos(a) - pos(b));
    }
    return groups.flatMap(g => g.items);
  }
  function saveOrder(book, n, pane) {
    const o = {};
    $$('.vgroup', pane).forEach(g => { o[g.dataset.g] = $$('.vrow', g).map(r => r.dataset.fr); });
    store.set(orderKey(book, n), o);
  }
  // drag a row by its handle; works with mouse and touch, only inside its own group
  function enableDrag(pane, onDone) {
    let drag = null;
    const pointY = ev => (ev.touches && ev.touches[0] ? ev.touches[0].clientY : ev.clientY);
    const start = (ev, h) => {
      const row = h.closest('.vrow');
      drag = { row, group: row.parentElement };
      row.classList.add('dragging');
      document.body.classList.add('is-dragging');
    };
    const move = ev => {
      if (!drag) return;
      if (ev.cancelable) ev.preventDefault();          // keep the page from scrolling while dragging
      const y = pointY(ev);
      const rows = $$('.vrow', drag.group).filter(r => r !== drag.row);
      let before = null;
      for (const r of rows) { const b = r.getBoundingClientRect(); if (y < b.top + b.height / 2) { before = r; break; } }
      if (before !== drag.row.nextElementSibling) before ? drag.group.insertBefore(drag.row, before) : drag.group.appendChild(drag.row);
      if (y < 80) window.scrollBy(0, -10); else if (y > window.innerHeight - 60) window.scrollBy(0, 10);
    };
    const end = () => {
      if (!drag) return;
      drag.row.classList.remove('dragging');
      document.body.classList.remove('is-dragging');
      drag = null;
      onDone();
    };
    // touch (iPhone / iPad): touch events with a non-passive move so we can stop scrolling
    pane.addEventListener('touchstart', e => { const h = e.target.closest('.vdrag'); if (h) { e.preventDefault(); start(e, h); } }, { passive: false });
    // mouse / pen
    pane.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') return; const h = e.target.closest('.vdrag'); if (h) { e.preventDefault(); start(e, h); } });
    const opts = { passive: false };
    document.addEventListener('touchmove', move, opts);
    const pmove = e => { if (e.pointerType !== 'touch') move(e); }, pup = e => { if (e.pointerType !== 'touch') end(); };
    document.addEventListener('pointermove', pmove); document.addEventListener('pointerup', pup);
    document.addEventListener('touchend', end); document.addEventListener('touchcancel', end);
    const off = () => {
      document.removeEventListener('touchmove', move, opts); document.removeEventListener('pointermove', pmove); document.removeEventListener('pointerup', pup);
      document.removeEventListener('touchend', end); document.removeEventListener('touchcancel', end);
    };
    const prev = cleanup; cleanup = () => { off(); prev && prev(); };
    pane.addEventListener('click', e => { if (e.target.closest('.vdrag')) e.stopPropagation(); }, true);
  }

  /* ----- 1 · vocabulary ----- */
  function paneVocab(ctx, mode = store.get('vmode', 'list')) {
    if (mode === 'listen') { mode = 'write'; store.set('vauto', true); }
    const { lecon, pane } = ctx;
    const noConj = !!ctx.book.wordsOnly;
    if (!(noConj && mode === 'conj')) store.set('vmode', mode); else mode = 'list';
    const head = modeBar([['list', bi('浏览', 'Browse')], ['learn', bi('先学一遍', 'Study first')], ['cards', bi('闪卡', 'Flashcards')], ['choose', bi('选意思', 'Meaning quiz')], ['test', bi('首测', 'First test')], ['write', bi('默写', 'Dictation')], ['conj', bi('动词变位', 'Conjugation')]].filter(m => !(noConj && m[0] === 'conj')), mode);
    if (mode === 'list') {
      const groups = [];
      orderedVocab(ctx.book.id, lecon).forEach(v => { let g = groups.find(x => x.g === v.g); if (!g) groups.push(g = { g: v.g, items: [] }); g.items.push(v); });
      const custom = !!store.get(orderKey(ctx.book.id, lecon.n), null);
      const mst = MASTER.get(ctx.book.id, lecon.n);
      const hide = store.get('vhide', false), showTip = store.get('vtip', true);
      pane.innerHTML = head.replace('<span class="spacer"></span>', `<span class="spacer"></span>
          <label class="kbd" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="vhide" ${hide ? 'checked' : ''}> ${bi('遮住法语', 'Hide French')}</label>
          <label class="kbd" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="vtip" ${showTip ? 'checked' : ''}> ${bi('记忆提示', 'Memory tips')}</label>
          <button class="btn ghost small" id="vplay">${ICON.play} ${bi('全部朗读', 'Read all')}</button>`) +
        `${ctx.book.wordsOnly ? `<p class="hint-text">${bi('词性下面的 ×数字 是它在 TCF 题目里出现的次数。', 'The ×number under the word class is how often it appears in the TCF material.')}</p>` : ''}<p class="hint-text">${bi('按住左边的 ⠿ 拖动，可以在同一组里调整单词顺序。', 'Drag ⠿ on the left to reorder words within a group.')}${dysOn() ? ` <span class="dys-legend">${bi('灰色字母 = 不发音；点线字母 = 只让前面的元音变鼻音。', 'Grey letters are silent; dotted letters only nasalise the vowel before them.')}</span>` : ''}${custom ? ` <a href="#" id="vreset">${bi('恢复课本顺序', 'Restore book order')}</a>` : ''}</p>` +
        groups.map(g => `<div class="vgroup" data-g="${esc(g.g || '')}"><h3>${esc(g.g || '')}</h3>${g.items.map(v => `
          <div class="vrow${gx(v.pos)} ${hide ? 'hidefr' : ''} ${mst.w[v.fr] ? 'mastered' : ''} ${gender(v.pos) ? 'g-' + gender(v.pos) : ''}" data-say="${esc(forms(v.fr).say)}" data-fr="${esc(v.fr)}">
            <span class="vdrag" title="${bi('拖动调整顺序', 'Drag to reorder')}" aria-label="${bi('拖动调整顺序', 'Drag to reorder')}">⠿</span>
            <span class="play">${ICON.play}</span>
            <span class="vfr" lang="fr">${artHint(v)}${frHTML(v.fr)}${hasDeep(v.fr) ? `<button class="deep-btn" data-deep="${esc(v.fr)}" lang="zh">${bi('详解', 'In depth')}</button>` : ''}${window.MEM && MEM[v.fr] ? `<button class="deep-btn mem-btn" data-mem lang="zh">${MEM[v.fr].i ? '🖼 ' : '💡 '}${bi('记忆', 'Memory')}</button>` : ''}</span>
            <span class="pos">${esc(v.pos)}${v.f != null ? `<i class="vfreq" title="${esc(bi('在 TCF 题目里出现的次数', 'Times it appears in TCF material'))}">×${v.f}</i>` : ''}</span><span class="vzh">${G(v)}</span>
            ${wordTip(lecon.n, v) ? `<span class="vtip" ${showTip ? '' : 'hidden'}>${wordTip(lecon.n, v)}</span>` : ''}${window.MEM && MEM[v.fr] ? `<span class="vtip vmem" hidden>${memBox(v)}</span>` : ''}${v.ex ? `<span class="vex" lang="fr">${esc(v.ex[0])}<small>${L() === 'en' ? esc(v.ex[2]) : L() === 'zhen' ? esc(v.ex[1]) + ' · ' + esc(v.ex[2]) : esc(v.ex[1])}</small></span>` : ''}</div>`).join('')}</div>`).join('');
      enableDrag(pane, () => { saveOrder(ctx.book.id, lecon.n, pane); if (!$('#vreset', pane)) paneVocab(ctx, 'list'); });
      const rs = $('#vreset', pane); if (rs) rs.onclick = e => { e.preventDefault(); store.set(orderKey(ctx.book.id, lecon.n), null); paneVocab(ctx, 'list'); };
      $('#vtip').onchange = e => { store.set('vtip', e.target.checked); $$('.vtip', pane).forEach(t => t.hidden = !e.target.checked); };
      $('#vhide').onchange = e => { store.set('vhide', e.target.checked); $$('.vrow', pane).forEach(r => r.classList.toggle('hidefr', e.target.checked)); };
      let stopper = null;
      $('#vplay').onclick = e => {
        const btn = e.currentTarget;
        if (stopper) { stopper(); stopper = null; btn.innerHTML = ICON.play + ' 全部朗读'; return; }
        const rows = $$('.vrow', pane);
        btn.innerHTML = ICON.stop + ' 停止';
        stopper = speakSeq(rows.map(r => r.dataset.say), i => {
          rows.forEach((r, k) => r.style.background = k === i ? 'var(--wash-blue)' : '');
          if (i >= 0) rows[i].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }, () => { stopper = null; btn.innerHTML = ICON.play + ' 全部朗读'; });
        const prevC = cleanup; cleanup = () => { stopper && stopper(); prevC && prevC(); };
      };
    } else {
      if (mode === 'conj') { pane.innerHTML = head + '<div id="drill"></div>'; bindModes(pane, m => paneVocab(ctx, m)); return conjPane(ctx, $('#drill', pane)); }
      pane.innerHTML = head + '<div id="drill"></div>';
      const box = $('#drill', pane);
      if (mode === 'cards') { bindModes(pane, m => paneVocab(ctx, m)); return fcLesson(ctx, box); }
      if (mode === 'choose') { bindModes(pane, m => paneVocab(ctx, m)); return meaningQuiz(ctx, box); }
      if (mode === 'learn') {
        bindModes(pane, m => paneVocab(ctx, m));
        const items = lecon.vocab.filter(v => !/^\*/.test(v.fr) || true).map(v => ({ ...v, kind: 'word', book: ctx.book.id, n: lecon.n }));
        return reviewLearn(box, items, null, { onNext: () => paneVocab(ctx, 'write'), nextLabel: bi('去默写', 'Go to dictation'), title: leconName(lecon.n) });
      }
      if (mode === 'test') {
        const st = MASTER.stats(ctx.book.id, lecon);
        const saved = store.get(`ftest:${ctx.book.id}:${lecon.n}`, null);
        box.innerHTML = `<div class="drill summary"><p class="kicker" lang="fr">Premier test</p>
          <h2 style="font-size:30px;margin-bottom:10px">本课词汇首测</h2>
          <p class="hint-text" style="margin:0 0 18px">把这一课 ${lecon.vocab.length} 个词全部默写一遍，不能用提示。<br>写对的直接算掌握，以后不用再复习；写错的<b>不进错题本</b>，之后在「默写」里练，第一次就写对也算掌握。同一个词在首测里累计错满 3 次，会自动加入错题本。</p>
          ${st.test ? `<p class="kbd">上次首测：${st.test}</p>` : ''}
          ${saved ? `<p class="kbd" style="margin-bottom:10px">${bi(`有一场没做完的首测：${saved.i} / ${saved.q.length}`, `An unfinished first test: ${saved.i} / ${saved.q.length}`)}</p>
            <button class="btn" id="resume">${bi('继续首测', 'Continue the test')}</button> ` : ''}
          <button class="btn ${saved ? 'ghost' : ''}" id="go">${saved ? bi('重新开始', 'Start over') : st.test ? '再测一次' : '开始首测'}</button></div>`;
        $('#go', box).onclick = () => { store.set(`ftest:${ctx.book.id}:${lecon.n}`, null); wordDrill(ctx, box, 'test', lecon.vocab); };
        if (saved) $('#resume', box).onclick = () => wordDrill(ctx, box, 'test', lecon.vocab, true);
      } else {
        const m = MASTER.get(ctx.book.id, lecon.n);
        const onlyNew = store.get('vonlynew', true);
        const rest = lecon.vocab.filter(v => !m.w[v.fr]);
        const words = onlyNew ? rest : lecon.vocab;
        box.insertAdjacentHTML('beforebegin', `<label class="kbd" style="display:flex;gap:6px;align-items:center;justify-content:center;margin:0 0 14px"><input type="checkbox" id="onlynew" ${onlyNew ? 'checked' : ''}> 只练还没掌握的词（${rest.length} 个）</label>`);
        $('#onlynew', pane).onchange = e => { store.set('vonlynew', e.target.checked); paneVocab(ctx, mode); };
        if (!words.length) box.innerHTML = `<div class="drill summary"><div class="score" style="font-size:44px">通过</div><p>这一课的词汇已经全部掌握。取消上面的勾选可以再全部练一遍。</p></div>`;
        else wordDrill(ctx, box, mode, words);
      }
    }
    bindModes(pane, m => paneVocab(ctx, m));
  }

  function wordDrill(ctx, box, mode, words, resume = false) {
    const order = store.get('vorder', 'shuffle');
    const mine = orderedVocab(ctx.book.id, ctx.lecon);
    let queue = order === 'shuffle' ? shuffle(words) : words.slice().sort((a, b) => mine.indexOf(a) - mine.indexOf(b));
    let i = 0, wrong = [], firstTry = 0, answered = false, hintN = 0;
    const test = mode === 'test', auto = store.get('vauto', false);
    // the first test can be paused and continued later: progress is kept per leçon
    const fkey = `ftest:${ctx.book.id}:${ctx.lecon.n}`;
    const saveT = (at = i) => { if (test) store.set(fkey, { q: queue.map(v => v.fr), i: at, firstTry, wrong: wrong.map(v => v.fr) }); };
    if (test && resume) {
      const sv = store.get(fkey, null), by = new Map(words.map(v => [v.fr, v]));
      const q = sv ? sv.q.map(f => by.get(f)).filter(Boolean) : [];
      if (sv && q.length === sv.q.length) { queue = q; i = Math.min(sv.i, q.length); firstTry = sv.firstTry || 0; wrong = (sv.wrong || []).map(f => by.get(f)).filter(Boolean); }
    }
    const draw = () => {
      if (i >= queue.length) return done();
      saveT();
      const v = queue[i]; answered = false; hintN = 0;
      box.innerHTML = `<div class="drill">
        <div class="count">${i + 1} / ${queue.length}</div>
        <div class="bar"><i style="width:${i / queue.length * 100}%"></i></div>
        <div class="prompt${gx(v.pos)}"><div class="pmean">${MEAN(v)}</div>
          <div class="ppos">${playBtn(forms(v.fr).say)} <span class="pos ${gender(v.pos) ? 'g-' + gender(v.pos) : ''}">${esc(v.pos)}</span>${v.g ? ' · ' + esc(tr(v.g)) : ''}</div></div>
        <input class="answer-in" id="ans" lang="fr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${bi('用法语写…', 'Write in French…')}">
        <div class="drill-actions">
          ${test ? '' : '<button class="btn ghost small" id="hint">提示一个字母</button>'}
          <button class="btn ghost small" id="skip">${bi('不会，看答案', 'Show answer')}</button>
          <button class="btn ghost small stuck-btn" id="stuck">${bi('卡住了', 'I\'m stuck')}</button>
          ${dysTools()}
          ${test ? `<button class="btn ghost small" id="pause">${bi('暂停', 'Pause')}</button>` : ''}
          <span class="spacer"></span>
          <span class="kbd"><kbd>Enter</kbd> 检查 / 下一个</span>
        </div>
        <div id="fb"></div>
        <div class="kbd" style="margin-top:14px;display:flex;gap:18px;flex-wrap:wrap"><span>顺序：
          <a href="#" id="ord">${order === 'shuffle' ? '随机（点击改为列表顺序）' : '列表顺序（点击改为随机）'}</a></span>
          <label><input type="checkbox" id="vauto" ${auto ? 'checked' : ''}> ${bi('每题自动朗读', 'Play each word automatically')}</label></div>
      </div>`;
      const inp = $('#ans', box);
      inp.focus();
      if (auto) setTimeout(() => TTS.say(forms(v.fr).say), 200);
      $('#vauto', box).onchange = e => { store.set('vauto', e.target.checked); wordDrill(ctx, box, mode, words, test); };
      inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); answered ? (i++, draw()) : check(); } };
      if (!test) $('#hint', box).onclick = () => {
        const target = forms(v.fr).accept[0];
        hintN = Math.min(hintN + 1, target.length);
        inp.value = target.slice(0, hintN); inp.focus();
      };
      $('#skip', box).onclick = () => check(true);
      if (test) $('#pause', box).onclick = () => { saveT(answered ? i + 1 : i); paneVocab(ctx, 'test'); };
      // "I'm stuck": first a nudge (sound + first letter), then put the word at the end of this round
      let stuckN = 0;
      $('#stuck', box).onclick = () => {
        const inp = $('#ans', box);
        if (!stuckN++) {
          TTS.say(forms(v.fr).say);
          if (!test) { hintN = Math.max(hintN, 1); inp.value = forms(v.fr).accept[0].slice(0, hintN); }
          $('#stuck', box).textContent = bi('还是不会，先跳过', 'Still stuck — skip for now');
          inp.focus();
        } else if (queue.length - i > 1) { queue.push(queue.splice(i, 1)[0]); draw(); }
        else check(true);
      };
      bindDys(box, () => forms(v.fr).accept.find(x => !/[(/]/.test(x)) || forms(v.fr).accept[0], inp);
      $('#ord', box).onclick = e => { e.preventDefault(); store.set('vorder', order === 'shuffle' ? 'book' : 'shuffle'); wordDrill(ctx, box, mode, words, test); };
    };
    const check = (giveUp = false) => {
      const v = queue[i], inp = $('#ans', box);
      const r = giveUp ? 'bad' : checkWord(inp.value, v.fr);
      if (r === 'empty') return;
      answered = true;
      const fb = $('#fb', box);
      const good = r === 'ok';
      if (good && !hintN) firstTry++;
      const it = { book: ctx.book.id, n: ctx.lecon.n, kind: 'word', fr: v.fr, zh: v.zh, en: v.en, pos: v.pos };
      const bk = ctx.book.id, ln = ctx.lecon.n;
      if (good && !hintN) XP.gain(2, '一次写对');
      if (!good && !giveUp && inp.value.trim()) ERRS.typed(closest(v.fr, inp.value), inp.value);
      let toBook = false, missN = 0;
      if (!good || hintN) {
        wrong.push(v);
        if (!test) { SRS.miss(it, giveUp ? '' : inp.value); MASTER.word(bk, ln, v.fr, false); }
        else {
          // the first test keeps misses out of the mistake book — unless the same word is missed 3 times
          const tk = `testmiss:${bk}:${ln}`, tm = store.get(tk, {});
          tm[v.fr] = (tm[v.fr] || 0) + 1; store.set(tk, tm);
          if (tm[v.fr] >= 3 && !inReview(bk, ln, v.fr)) { SRS.miss(it, giveUp ? '' : inp.value); toBook = true; }
          missN = tm[v.fr];
        }
      } else {
        // written right without a hint: mastered now; a word that is also in the mistake book keeps its review schedule
        MASTER.word(bk, ln, v.fr);
        if (!test && inReview(bk, ln, v.fr)) SRS.hit(it);
      }
      fb.innerHTML = `<div class="feedback ${r}">
        <span class="lab">${good ? (hintN ? '对了（用了提示）' : '完全正确') : r === 'accent' ? '差一点：注意重音符号' : giveUp ? '答案' : '不对，正确答案是'}</span>
        <div class="ans${gx(v.pos)}" lang="fr">${playBtn(forms(v.fr).say)} ${r === 'accent' ? accentDiff(inp.value.trim(), v.fr) : frHTML(v.fr)}</div>
        ${!good && !giveUp && r !== 'accent' ? dysCompare(closest(v.fr, inp.value), inp.value) : ''}
        ${r === 'accent' ? `<span class="lab acc-note">${bi('拼写正确，注意标出的重音符号', 'Spelling is right — check the marked accents')}</span>` : ''}
        ${test && missN ? `<span class="lab">${toBook ? bi(`首测已经错了 ${missN} 次，加入错题本了`, `Missed ${missN} times in first tests — added to the mistake book`) : missN >= 3 ? bi('已经在错题本里了', 'Already in the mistake book') : bi(`首测错了 ${missN} 次（错满 3 次会进错题本）`, `Missed ${missN} times in first tests (3 puts it in the mistake book)`)}</span>` : ''}
        ${tipBox(wordTip(ctx.lecon.n, v))}${exBox(v)}</div>`;
      TTS.say(forms(v.fr).say);
      if (good && !hintN) setTimeout(() => { if (answered && queue[i] === v) { i++; draw(); } }, wordTip(ctx.lecon.n, v) ? 1800 : 1100);
    };
    const done = () => {
      if (test) store.set(fkey, null);
      if (test) { const m = MASTER.get(ctx.book.id, ctx.lecon.n); m.test = dayStr(); MASTER.put(ctx.book.id, ctx.lecon.n, m); }
      const st = MASTER.stats(ctx.book.id, ctx.lecon);
      const score = firstTry / queue.length;
      if (queue.length === words.length || score === 1) ctx.save('vocab', score);
      box.innerHTML = `<div class="drill summary">
        <p class="kicker" lang="fr">Bilan</p>
        <div class="score">${Math.round(score * 100)}%</div>
        <p>${queue.length} 个里一次写对 ${firstTry} 个 · 本课词汇已掌握 ${st.words}/${st.totalWords}${st.vocabDone ? ' · <b>词汇通过</b>' : ''}</p>
        ${test && wrong.length ? '<p class="kbd">写错的词没有进错题本，去「默写」里练它们。</p>' : ''}
        ${wrong.length ? `<ul>${wrong.map(v => `<li><span lang="fr">${esc(v.fr)}</span><span class="w-zh">${G(v)}</span></li>`).join('')}</ul>` : '<p>全部正确，很棒。</p>'}
        <div class="drill-actions" style="justify-content:center">
          ${wrong.length ? '<button class="btn" id="again-wrong">只练错的</button>' : ''}
          <button class="btn ghost" id="again">重新开始</button>${slipBtn('slip')}</div></div>`;
      $('#slip', box).onclick = () => printSlip(`${ctx.lecon.label ? 'TCF ' + ctx.lecon.label.toUpperCase() : ctx.lecon.n ? 'LEÇON ' + ctx.lecon.n : bi('生词本', 'MES MOTS')} · ${test ? bi('首测', 'PREMIER TEST') : bi('默写', 'DICTÉE')}`,
        [pad(bi('题数', 'Mots'), queue.length), pad(bi('一次写对', 'Du premier coup'), firstTry), pad(bi('正确率', 'Score'), Math.round(score * 100) + ' %'), pad(bi('已掌握', 'Appris'), st.words + '/' + st.totalWords),
          ...(wrong.length ? ['', bi('要再看看：', 'À revoir :'), ...wrong.slice(0, 12).map(v => '  ' + v.fr)] : ['', bi('全部正确！', 'Sans faute !')])]);
      const w = wrong.slice();
      $('#again', box).onclick = () => route();
      if (w.length) $('#again-wrong', box).onclick = () => { queue = shuffle(w); i = 0; wrong = []; firstTry = 0; draw(); };
    };
    draw();
  }

  /* ----- Meaning quiz: see the French word, pick its meaning (4 choices; the wrong ones are look-alike words) -----
     Recognition only: it never marks words as mastered. A wrong pick goes to the mistake book as a 'meaning' item,
     which the daily review asks again in this same form (see reviewDrill).
     Progress is saved after every answer (nh:mquiz:<book>:<n>), so it can be paused and continued. */
  const mqCore = fr => norm(fr).split(' / ')[0].replace(/\([^)]*\)/g, '').replace(/^(le |la |les |l'|un |une |des |du |de la |de l'|d'|un\(e\) )/, '').trim();
  // two meanings that would both be a fair answer (same text, one inside the other, a shared long word)
  const mqSame = (a, b) => {
    const x = norm(a), y = norm(b);
    if (!x || !y || x === y || x.includes(y) || y.includes(x)) return true;
    const w = s => s.split(/[\s/,;()（）、，；·]+/).filter(Boolean), wa = w(x), wb = w(y);
    return wa.some(t => t.length > 3 && wb.includes(t));
  };
  const mqLabel = x => { const en = L() === 'zhen' ? (enFill(x).en || '') : ''; return esc(Gt(x)) + (en ? `<span class="en-gloss" lang="en">${esc(en)}</span>` : ''); };
  const mqPic = w => { const m = window.MEM && MEM[w.fr]; return m && m.i && m.i.u && m.i.q !== 0 ? m.i : null; };   // a word's photo, if it is clear enough to be a quiz choice (q: 0 = memory card only)
  const mqAll = bk => (bk.units || []).flatMap(u => u.lecons.flatMap(l => l.vocab.filter(v => Gt(v)).map(v => ({ ...v, n: l.n }))));
  let mqWide = null;   // every book: only when one has too few different meanings
  // where a unit's wrong choices come from: its own words, then the rest of the book (TCF: the same level only)
  function mqPool(book, lecon) {
    const own = lecon.vocab.filter((v, k, a) => Gt(v) && a.findIndex(x => x.fr === v.fr) === k), frs = new Set(own.map(v => v.fr));
    const near = book.wordsOnly ? { units: book.units.filter(u => u.lecons.includes(lecon)) } : book;
    return [...own.map(v => ({ ...v, n: lecon.n })), ...mqAll(near).filter(v => !frs.has(v.fr) || v.n !== lecon.n)];
  }
  // the vocabulary entry behind a mistake-book item, and the pool for its wrong choices
  function mqEntry(e) {
    const book = e.book === 'mine' ? mineBook().book : findBook(e.book);
    const lecons = book ? book.units.flatMap(u => u.lecons) : [];
    const has = l => l.vocab.some(x => x.fr === e.fr && Gt(x));
    const lecon = lecons.find(l => l.n === e.n && has(l)) || lecons.find(has) || lecons.find(l => l.n === e.n);
    const v = (lecon && lecon.vocab.find(x => x.fr === e.fr && Gt(x))) || enFill({ fr: e.fr, zh: e.zh, en: e.en, pos: e.pos, kind: 'word', book: e.book, n: e.n });
    return { v, pool: lecon ? mqPool(book, lecon) : [] };
  }
  // three wrong answers that look like real candidates: same group / type / unit, similar spelling
  // pics: the choices are photos (only words that have one, never two photos of the same thing); falls back to text when there are too few
  function mqOptions(v, pool, pics = false) {
    const mine = Gt(v), a = mqCore(v.fr), tricky = store.get('tricky', true);
    const rank = list => tricky
      ? list.filter(x => x.fr !== v.fr).map(x => {
        const c = mqCore(x.fr), d = lev(a, c);
        let sc = Math.random() * 2;
        if (x.g && x.g === v.g) sc += 3;
        if (x.pos && x.pos === v.pos) sc += 2;
        if (x.n === v.n) sc += 2;
        if (d <= 2) sc += 5; else if (d <= 3) sc += 2;
        let p = 0; while (p < a.length && p < c.length && a[p] === c[p]) p++;
        if (p >= 4) sc += 3; else if (p >= 3) sc += 1;
        if (a.length > 4 && c.length > 4 && a.slice(-4) === c.slice(-4)) sc += 1.5;
        return [sc, x];
      }).sort((p, q) => q[0] - p[0]).map(t => t[1])
      : [...shuffle(list.filter(x => x.fr !== v.fr && x.pos === v.pos)), ...shuffle(list.filter(x => x.fr !== v.fr && x.pos !== v.pos))];
    const seen = [mine], pick = [], imgs = pics ? [mqPic(v).u, mqPic(v).w] : [];
    const take = list => {
      for (const x of list) {
        const m = Gt(x); if (pick.length >= 3) break;
        if (!m || seen.some(s => mqSame(s, m))) continue;
        if (pics) { const p = mqPic(x); if (!p || imgs.includes(p.u) || imgs.includes(p.w)) continue; imgs.push(p.u, p.w); }
        seen.push(m); pick.push(x);
      }
    };
    take(rank(pics ? pool.filter(mqPic) : pool));
    if (pics && pick.length < 3) return mqOptions(v, pool, false);
    if (pick.length < 3) { mqWide = mqWide || BOOKS.flatMap(mqAll); take(shuffle(mqWide)); }
    return { list: shuffle([v, ...pick]), pics };
  }
  const mqUsePics = v => store.get('mqpic', true) && !!mqPic(v);
  const mqExQ = v => (!store.get('mqex', true) || !v.ex || !v.ex[0] ? '' : `<div class="q-ex" lang="fr">${playBtn(v.ex[0])} ${esc(v.ex[0])}</div>`);
  const mqOptHTML = (o, k, pics) => !pics
    ? `<button class="opt" data-k="${k}"><span class="opt-n">${k + 1}</span><span class="opt-t">${mqLabel(o)}</span></button>`
    : `<button class="opt pic" data-k="${k}" aria-label="${bi('图片', 'Picture')} ${k + 1}"><span class="opt-n">${k + 1}</span><img src="${esc(mqPic(o).u)}" alt="" loading="eager" referrerpolicy="no-referrer"><span class="opt-cap"><b lang="fr">${esc(o.fr)}</b><small>${mqLabel(o)}</small></span></button>`;
  const mqQuestionHTML = (v, opts, pics) => `<div class="prompt choose-prompt${gx(v.pos)}"><div class="q-fr" lang="fr">${playBtn(forms(v.fr).say)} <b>${frHTML(v.fr)}</b></div>
          <div class="ppos"><span class="pos ${gender(v.pos) ? 'g-' + gender(v.pos) : ''}">${esc(v.pos || '')}</span></div>${mqExQ(v)}</div>
        <div class="opts${pics ? ' pics' : ''}">${opts.map((o, k) => mqOptHTML(o, k, pics)).join('')}</div>
        <div class="skip-row"><button class="btn ghost small" id="mq-idk">${bi('不会，看答案', "I don't know · show it")}</button></div>`;
  function mqBind(box, opts, choose) {
    $$('.opt', box).forEach(b => b.onclick = () => choose(+b.dataset.k));
    // a photo that will not load (offline, blocked) turns that choice back into its text meaning
    $$('.opt.pic img', box).forEach(im => im.onerror = () => {
      const b = im.closest('.opt'); if (!b) return;
      const t = document.createElement('span'); t.className = 'opt-t'; t.innerHTML = mqLabel(opts[+b.dataset.k]);
      im.replaceWith(t); b.classList.add('nopic');
    });
    $('#mq-idk', box).onclick = () => choose(-1);
  }
  function mqMark(box, opts, v, k) {
    $$('.opt', box).forEach((b, j) => { b.disabled = true; b.classList.toggle('right', opts[j] === v); b.classList.toggle('wrong', j === k && opts[k] !== v); });
    $('.opts', box).classList.add('done');   // photo choices reveal their French word + meaning once answered
    $('#mq-idk', box).disabled = true;
  }
  // after a miss: the right word and meaning, and which word the picked choice belongs to
  const mqAnswerHTML = (v, opts, pics, k) => `<div class="ans${gx(v.pos)}" lang="fr">${playBtn(forms(v.fr).say)} ${frHTML(v.fr)}</div>
            <div class="mq-mean">${mqLabel(v)}</div>
            ${k >= 0 ? `<div class="mq-picked"><span class="lab">${pics ? bi('你选的图片是', 'The picture you picked shows') : bi('你选的意思其实是这个词', 'What you picked is the meaning of')}</span>
              <div class="mq-pk-row"><span class="mq-pk-fr" lang="fr">${playBtn(forms(opts[k].fr).say)} ${frHTML(opts[k].fr)}</span><span class="mq-pk-mean">${mqLabel(opts[k])}</span></div></div>` : ''}`;
  function meaningQuiz(ctx, box) {
    const { book, lecon } = ctx;
    const key = `mquiz:${book.id}:${lecon.n}`, lastKey = `mquiz-last:${book.id}:${lecon.n}`;
    const items = lecon.vocab.filter((v, k, a) => Gt(v) && a.findIndex(x => x.fr === v.fr) === k);
    const by = new Map(items.map(v => [v.fr, v]));
    const pool = mqPool(book, lecon);

    function run(st, persist) {
      const total = st.q.length, auto = store.get('vauto', false);
      let answered = false, offKeys = null, gen = 0, pre = null;   // pre: the next question's choices, made early so its photos can load while this one is answered
      const save = () => { if (persist) store.set(key, st); };
      const prevC = cleanup; cleanup = () => { offKeys && offKeys(); prevC && prevC(); };
      const leave = () => { gen++; offKeys && offKeys(); offKeys = null; meaningQuiz(ctx, box); };   // gen++: a pending "next question" timer must not redraw over the intro
      const draw = () => {
        offKeys && offKeys(); offKeys = null; gen++;
        if (st.i >= total) return finish();
        save();
        const v = by.get(st.q[st.i]), mygen = gen;
        const { list: opts, pics } = (pre && pre.fr === v.fr && pre.o) || mqOptions(v, pool, mqUsePics(v));
        pre = null;
        answered = false;
        box.innerHTML = `<div class="drill mq-card">
          <div class="count">${st.i + 1} / ${total}${persist ? ` <span class="kbd">· ${bi('已保存', 'saved')}</span>` : ''}</div>
          <div class="bar"><i style="width:${st.i / total * 100}%"></i></div>
          ${mqQuestionHTML(v, opts, pics)}
          <div class="drill-actions"><button class="btn ghost small" id="mq-pause">${persist ? bi('暂停', 'Pause') : bi('退出', 'Leave')}</button><span class="spacer"></span>
            <span class="kbd"><kbd>1</kbd>–<kbd>4</kbd> ${bi('选择', 'choose')} · <kbd>Enter</kbd> ${bi('下一个', 'next')}</span></div>
          <div id="fb"></div></div>`;
        if (auto) setTimeout(() => { if (gen === mygen && box.isConnected) TTS.say(forms(v.fr).say); }, 200);
        const nv = by.get(st.q[st.i + 1]);
        if (nv) { pre = { fr: nv.fr, o: mqOptions(nv, pool, mqUsePics(nv)) }; if (pre.o.pics) pre.o.list.forEach(o => { const im = new Image(); im.referrerPolicy = 'no-referrer'; im.src = mqPic(o).u; }); }
        const choose = k => {
          if (answered) return; answered = true;
          const good = opts[k] === v;
          mqMark(box, opts, v, k);
          (good ? st.ok : st.bad).push(v.fr); st.i++; save();
          MASTER.know(book.id, lecon.n, v.fr, good); refreshProg(book, lecon);   // lights the "Meaning" bar; never marks the word as mastered
          // a wrong pick (or "I don't know") goes to the mistake book, to be asked again tomorrow; a right pick never changes mastery or the review schedule
          if (!good) SRS.miss({ book: book.id, n: lecon.n, kind: 'meaning', fr: v.fr, zh: v.zh, en: v.en, pos: v.pos }, k < 0 ? '' : opts[k].fr);
          if (good) { XP.gain(1, bi('选意思答对', 'Meaning quiz')); setTimeout(() => { if (gen === mygen && box.isConnected) draw(); }, pics ? 1200 : 650); return; }   // photo choices stay a bit longer so the captions can be read
          $('#fb', box).innerHTML = `<div class="feedback bad">
            <span class="lab">${k < 0 ? bi('答案', 'Answer') : bi('不对，正确答案是', 'Not quite — the answer is')}</span>
            ${mqAnswerHTML(v, opts, pics, k)}
            <span class="lab mq-booked">${bi('已加入错题本：明天复习，还是选意思', 'Added to the mistake book: tomorrow it is asked again as a meaning question')}</span>
            ${tipBox(wordTip(lecon.n, v))}${exBox(v)}
            <div class="drill-actions"><button class="btn small" id="mq-next">${st.i >= total ? bi('看结果', 'See the result') : bi('下一个 ›', 'Next ›')}</button></div></div>`;
          $('#mq-next', box).onclick = draw; $('#mq-next', box).focus({ preventScroll: true });
          TTS.say(forms(v.fr).say);
        };
        mqBind(box, opts, choose);
        $('#mq-pause', box).onclick = leave;
        const keys = e => {
          if (!box.isConnected) return document.removeEventListener('keydown', keys);
          if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
          if (e.key >= '1' && e.key <= '4' && +e.key <= opts.length) { e.preventDefault(); choose(+e.key - 1); }
          else if (e.key === 'Enter' && answered) { e.preventDefault(); draw(); }
        };
        document.addEventListener('keydown', keys);
        offKeys = () => document.removeEventListener('keydown', keys);
      };
      const finish = () => {
        const score = Math.round(st.ok.length / Math.max(1, total) * 100);
        let bonus = 0;
        if (persist) { store.set(key, null); store.set(lastKey, { score, date: dayStr() }); bonus = learnBonus('mq:' + book.id + ':' + lecon.n, 3); }
        const missed = st.bad.map(f => by.get(f)).filter(Boolean);
        box.innerHTML = `<div class="drill summary mq-card"><p class="kicker" lang="fr">Bilan</p>
          <div class="score">${score}%</div>
          <p>${bi(`${total} 个里选对 ${st.ok.length} 个${bonus ? ` · 完成奖励 +${bonus} 分` : ''}`, `${st.ok.length} of ${total} right${bonus ? ` · +${bonus} points for finishing` : ''}`)}</p>
          ${missed.length ? `<ul>${missed.map(v => `<li><span lang="fr">${playBtn(forms(v.fr).say)} ${esc(v.fr)}</span><span class="w-zh">${mqLabel(v)}</span></li>`).join('')}</ul>
            <p class="kbd">${bi('这些词已经进了错题本，明天复习时还是选意思。这个测验不算掌握，要记牢拼写去「默写」里写。', 'These words are now in the mistake book: tomorrow they are asked again as meaning questions. This quiz does not count as mastered; spelling is learned in Dictation.')}</p>` :`<p>${bi('全部选对，很棒。', 'Every word right. Great work!')}</p>`}
          <div class="drill-actions" style="justify-content:center">
            ${missed.length ? `<button class="btn" id="mq-missed">${bi(`只练选错的（${missed.length}）`, `Quiz the misses (${missed.length})`)}</button>` : ''}
            <button class="btn ${missed.length ? 'ghost' : ''}" id="mq-again">${bi('再测一次', 'Quiz again')}</button>
            <button class="btn ghost" id="mq-first">${bi('去首测', 'Go to the first test')}</button></div></div>`;
        const m = $('#mq-missed', box); if (m) m.onclick = () => run({ q: shuffle(missed.map(v => v.fr)), i: 0, ok: [], bad: [] }, false);
        $('#mq-again', box).onclick = () => run({ q: shuffle(items.map(v => v.fr)), i: 0, ok: [], bad: [] }, true);
        $('#mq-first', box).onclick = () => paneVocab(ctx, 'test');
      };
      draw();
    }

    // intro: start / continue
    let saved = store.get(key, null);
    if (saved && !(Array.isArray(saved.q) && saved.i < saved.q.length && saved.q.every(f => by.has(f)))) saved = null;
    const last = store.get(lastKey, null);
    if (!items.length) { box.innerHTML = `<div class="drill summary"><p>${bi('这一课没有可测的词。', 'No words to quiz in this unit.')}</p></div>`; return; }
    box.innerHTML = `<div class="drill summary test-intro mq-card">
      <p class="kicker" lang="fr">Quiz de sens</p>
      <h2 style="font-size:30px;margin-bottom:10px">${bi('选意思', 'Meaning quiz')}</h2>
      <p class="hint-text" style="margin:0 0 18px">${bi(`看到法语词，从 4 个选项里选出它的意思，这一课 ${items.length} 个词，不用打字。错的选项是长得像的词，要看仔细。<br>选对的词会点亮上面的「选意思」进度条，但<b>不算掌握</b>；<b>选错的词会进错题本</b>，复习时还是选意思。「默写」那条进度条只看你写对的词，记住拼写要靠默写。`,
        `You see a French word and pick its meaning from 4 choices: all ${items.length} words of this unit, no typing. The wrong choices are look-alike words, so read carefully.<br>Right answers fill the "Meaning" bar above, but they do <b>not</b> count as mastered. <b>Wrong answers go into the mistake book</b>, where they are reviewed as meaning questions. The "Dictation" bar only counts words you wrote correctly: spelling is learned there.`)}</p>
      ${last ? `<p class="kbd">${bi('上次：', 'Last time: ')}${last.score}% · ${last.date}</p>` : ''}
      ${saved ? `<p class="kbd" style="margin-bottom:10px">${bi(`有一场没做完的：${saved.i} / ${saved.q.length}`, `An unfinished quiz: ${saved.i} / ${saved.q.length}`)}</p>` : ''}
      <label class="kbd tricky-opt"><input type="checkbox" id="mq-ex" ${store.get('mqex', true) ? 'checked' : ''}> ${bi('在每个词下面显示一个例句', 'Show a small example sentence under each word')}</label>
      <label class="kbd tricky-opt"><input type="checkbox" id="mq-tricky" ${store.get('tricky', true) ? 'checked' : ''}> ${bi('难一点：错的选项是拼写相近的词', 'Tricky choices: wrong answers are similar words')}</label>
      ${items.some(mqPic) ? `<label class="kbd tricky-opt"><input type="checkbox" id="mq-pic" ${store.get('mqpic', true) ? 'checked' : ''}> ${bi('有照片的词：选项用图片（选图）', 'Words that have a photo: choose the picture')}</label>` : ''}
      <label class="kbd tricky-opt"><input type="checkbox" id="mq-auto" ${store.get('vauto', false) ? 'checked' : ''}> ${bi('每题自动朗读', 'Say each word out loud automatically')}</label>
      <div class="drill-actions" style="justify-content:center">
        ${saved ? `<button class="btn" id="mq-go">${bi('继续', 'Continue')}</button><button class="btn ghost" id="mq-new">${bi('重新开始', 'Start over')}</button>` : `<button class="btn" id="mq-go">${bi('开始', 'Start')}</button>`}
      </div></div>`;
    $('#mq-ex', box).onchange = e => store.set('mqex', e.target.checked);
    $('#mq-tricky', box).onchange = e => store.set('tricky', e.target.checked);
    $('#mq-auto', box).onchange = e => store.set('vauto', e.target.checked);
    const picToggle = $('#mq-pic', box); if (picToggle) picToggle.onchange = e => store.set('mqpic', e.target.checked);
    const fresh = () => ({ q: shuffle(items.map(v => v.fr)), i: 0, ok: [], bad: [] });
    $('#mq-go', box).onclick = () => run(saved || fresh(), true);
    const nw = $('#mq-new', box); if (nw) nw.onclick = () => run(fresh(), true);
  }

  /* ----- verb conjugation (présent) ----- */
  const IRREG = {
    'être': 'suis es est sommes êtes sont', 'avoir': 'ai as a avons avez ont',
    'aller': 'vais vas va allons allez vont', 'faire': 'fais fais fait faisons faites font',
    'prendre': 'prends prends prend prenons prenez prennent', 'partir': 'pars pars part partons partez partent',
    'appeler': 'appelle appelles appelle appelons appelez appellent',
    'dormir': 'dors dors dort dormons dormez dorment', 'endormir': 'endors endors endort endormons endormez endorment',
    'sortir': 'sors sors sort sortons sortez sortent', 'écrire': 'écris écris écrit écrivons écrivez écrivent',
    'lire': 'lis lis lit lisons lisez lisent', 'voir': 'vois vois voit voyons voyez voient',
    'reprendre': 'reprends reprends reprend reprenons reprenez reprennent', 'détendre': 'détends détends détend détendons détendez détendent',
    'lever': 'lève lèves lève levons levez lèvent', 'promener': 'promène promènes promène promenons promenez promènent',
    'manger': 'mange manges mange mangeons mangez mangent', 'nager': 'nage nages nage nageons nagez nagent',
    'commencer': 'commence commences commence commençons commencez commencent',
    'acheter': 'achète achètes achète achetons achetez achètent', 'boire': 'bois bois boit buvons buvez boivent',
    'venir': 'viens viens vient venons venez viennent', 'revenir': 'reviens reviens revient revenons revenez reviennent',
    'pouvoir': 'peux peux peut pouvons pouvez peuvent', 'vouloir': 'veux veux veut voulons voulez veulent', 'savoir': 'sais sais sait savons savez savent',
    'dire': 'dis dis dit disons dites disent', 'choisir': 'choisis choisis choisit choisissons choisissez choisissent',
    'connaître': 'connais connais connaît connaissons connaissez connaissent', 'offrir': 'offre offres offre offrons offrez offrent',
    'tenir': 'tiens tiens tient tenons tenez tiennent', 'réussir': 'réussis réussis réussit réussissons réussissez réussissent',
    'vendre': 'vends vends vend vendons vendez vendent', 'répondre(à)': 'réponds réponds répond répondons répondez répondent',
    'descendre': 'descends descends descend descendons descendez descendent', 'recommencer': 'recommence recommences recommence recommençons recommencez recommencent',
  };
  const TIPS = {
    'être': '完全不规则，整串背：je suis · tu es · il est / nous sommes · vous êtes · ils sont。',
    'avoir': "j'ai · tu as · il a / nous avons · vous avez · ils ont。小心 ils ont（有，s 连读成 z）和 ils sont（是）。",
    'aller': '单数和 ils 都以 v 开头：vais · vas · va · vont；只有 nous / vous 用词根 all-：allons · allez。',
    'faire': 'fais · fais · fait（单数发音一样）；vous faites（不是 faisez！），ils font。',
    'prendre': '单数 prend-（d 不发音）：prends · prends · prend；nous/vous 去掉 d：prenons · prenez；ils 双 n：prennent。',
    'partir': '单数去掉词根的 t：pars · pars · part；复数把 t 加回来：partons · partez · partent。',
    'dormir': '单数去掉 m：dors · dors · dort；复数保留 m：dormons · dormez · dorment。同类：sortir、partir（去掉辅音再加 -s -s -t）。',
    'endormir': "en + dormir，变位和 dormir 一样：je m'endors · nous nous endormons。",
    'sortir': '同 partir、dormir：单数去掉 t → sors · sors · sort；复数加回：sortons · sortez · sortent。',
    'écrire': '单数 écri- + s s t：écris · écris · écrit；复数多一个 v：écrivons · écrivez · écrivent。',
    'lire': '单数 li- + s s t：lis · lis · lit；复数加 s 读 [z]：lisons · lisez · lisent。',
    'voir': '单数 voi- + s s t；nous/vous 的 i 变 y：voyons · voyez；ils voient（回到 i）。',
    'reprendre': 're + prendre，变位完全同 prendre：reprends · reprenons · reprennent。',
    'détendre': '-re 规则动词：去掉 -re 得词根 détend-，加 -s · -s · （无）· -ons · -ez · -ent：il se détend（d 不发音）。',
    'lever': '词尾不发音时 e 变 è：lève · lèves · lève · lèvent；nous/vous 不变：levons · levez。同类：promener。',
    'promener': '同 lever：词尾不发音时 e 变 è：promène · promènent；nous promenons。',
    'manger': '只有 nous 特殊：mangeons 加 e，让 g 保持 [ʒ] 音；其他按 -er 规则。同类：nager。',
    'nager': '同 manger：nous nageons 加 e 保持 g 软音。',
    'commencer': '只有 nous 特殊：commençons 用 ç，让 c 在 o 前保持 [s] 音。同类：recommencer。',
    'recommencer': 're + commencer：nous recommençons 用 ç。',
    'acheter': '词尾不发音时 e 变 è：achète · achètes · achète · achètent；nous / vous 不变：achetons · achetez。同 lever。',
    'boire': '完全不规则：bois · bois · boit / buvons · buvez · boivent。nous / vous 用 buv-，ils 用 boiv-。',
    'venir': '单数 vien- + s s t：viens · viens · vient；nous / vous 用 ven-：venons · venez；ils 双 n：viennent。复合过去时用 être。',
    'revenir': 're + venir，变位完全同 venir：reviens · revenons · reviennent。',
    'pouvoir': '整串背：peux · peux · peut / pouvons · pouvez · peuvent。后接动词原形：vous pouvez fumer；否定：vous ne pouvez pas。',
    'vouloir': '整串背：veux · veux · veut / voulons · voulez · veulent。je voudrais（我想要）比 je veux 客气。',
    'savoir': '整串背：sais · sais · sait / savons · savez · savent。知道事实或「会」做某事（je sais nager）；认识人 / 地方用 connaître。',
    'dire': 'dis · dis · dit / disons · dites · disent。vous dites（不是 disez）；ils disent 的 -ent 不发音。',
    'choisir': '-ir 规则动词：去掉 -ir 加 -is · -is · -it · -issons · -issez · -issent。复数多一个 -iss-。同类：réussir。',
    'connaître': 'connais · connais · connaît / connaissons · connaissez · connaissent。il connaît 保留 î；nous / vous / ils 词根变成 connaiss-。',
    'offrir': '虽然是 -ir，却像 -er 动词变位：offre · offres · offre · offrons · offrez · offrent。过去分词 offert。',
    'tenir': '同 venir：单数 tiens · tiens · tient；nous / vous 用 ten-：tenons · tenez；ils 双 n：tiennent。',
    'réussir': '-ir 规则动词：réussis · réussis · réussit · réussissons · réussissez · réussissent。réussir à + 动词原形。',
    'vendre': '-re 规则动词：vends · vends · vend · vendons · vendez · vendent。il vend 的 d 不发音；同类：répondre, descendre。',
    'répondre(à)': '-re 规则动词：réponds · réponds · répond · répondons · répondez · répondent。répondre à qqn（后接 à）。',
    'descendre': '-re 规则动词：去掉 -re 得 descend-，加 -s · -s · （无）· -ons · -ez · -ent：il descend（d 不发音）。复合过去时用 être。',
    'appeler': "词根 appel + er。词尾不发音的 je / tu / il / ils 写双 l：appelle · appelles · appelle · appellent；nous / vous 单 l：appelons · appelez。代词跟着人称变：me · te · se · nous · vous · se，元音前省略成 m' t' s'。",
  };
  function verbTip(fr) {
    if (L() === 'zhen') return verbTipIn(fr, 'zh') + `<span class="tip-en" lang="en">${verbTipIn(fr, 'en')}</span>`;
    return verbTipIn(fr, L());
  }
  function verbTipIn(fr, lang) {
    const inf = fr.replace(/\s*\((s'|se)\)/, '').trim();
    const root = inf.slice(0, -2);
    if (lang === 'en') {
      const E = window.VERB_TIPS_EN || {};
      if (E[inf]) return esc(E[inf]);
      return `<b lang="fr">${esc(root)}</b> + <b lang="fr">er</b> — a regular -er verb. Drop -er to get the stem ${esc(root)}-, then add -e · -es · -e · -ons · -ez · -ent. je / tu / il / ils all sound the same (-es and -ent are silent).` +
        (vowel(inf) ? ` It starts with a vowel, so je becomes <span lang="fr">j'${esc(root)}e</span>.` : '');
    }
    if (TIPS[inf]) return TIPS[inf];
    return `<b lang="fr">${esc(root)}</b> + <b lang="fr">er</b>，第一组规则动词。去掉 -er 留下词根 ${esc(root)}-，再加词尾 -e · -es · -e · -ons · -ez · -ent。je / tu / il / ils 四个读音一样（-es、-ent 不发音）。` +
      (vowel(inf) ? `以元音开头，所以 je 要省略成 <span lang="fr">j'${esc(root)}e</span>。` : '');
  }
  const PRON = ['je', 'tu', 'il/elle', 'nous', 'vous', 'ils/elles'];
  const REFL = ['me', 'te', 'se', 'nous', 'vous', 'se'];
  const vowel = w => /^[aeiouyhâàéèêîïôûœ]/i.test(w);
  function conjugate(fr) {
    const refl = /\((s'|se)\)/.test(fr);
    const inf = fr.replace(/\s*\((s'|se)\)/, '').trim();
    const forms = IRREG[inf] ? IRREG[inf].split(' ')
      : inf.endsWith('er') ? ['e', 'es', 'e', 'ons', 'ez', 'ent'].map(e => inf.slice(0, -2) + e) : null;
    if (!forms) return null;
    return forms.map((f, i) => {
      let pr = PRON[i];
      if (i === 2 || i === 5) pr = pr.split('/')[Math.random() < .5 ? 0 : 1];
      let body = f;
      if (refl) body = (vowel(f) && REFL[i].length === 2 && i !== 3 && i !== 4 ? REFL[i][0] + "'" : REFL[i] + ' ') + f;
      const text = i === 0 && vowel(body) ? "j'" + body : pr + ' ' + body;
      return { p: PRON[i], text, form: f, body, i };
    });
  }
  function wordTip(n, v) {
    const pick = T => T[n + ':' + v.fr] || T[v.fr];
    const fmt = t => esc(t).replace(/\{([^}]+)\}/g, '<b lang="fr">$1</b>');
    const zh = 'tip' in v ? v.tip : pick(window.TIPS || {}), en = 'tipEn' in v ? v.tipEn : pick(window.TIPS_EN || {});
    if (L() === 'en' && en) return fmt(en);
    if (L() === 'zhen' && zh && en) return fmt(zh) + `<span class="tip-en" lang="en">${fmt(en)}</span>`;
    if (zh) return fmt(zh);
    return v.pos && v.pos.startsWith('v') && !v.nc && conjugate(v.fr) ? verbTip(v.fr) : '';
  }
  // a mistake-book item only stores fr / zh / en / pos: look up the real vocabulary entry (own tip, example) for tips and memory aids
  const realV = e => {
    if (!e || !isWord(e) || e.pos === '变位') return e;
    const b = findBook(e.book), f = b && findLecon(b, e.n), v = f && f.lecon.vocab.find(x => x.fr === e.fr);
    return v || e;
  };
  const tipBox = html => html ? `<div class="tip"><span class="tip-lab">记忆提示</span>${html}</div>` : '';
  // the example sentence that comes with a word of the NLF book
  // picture (Wikipedia) + memory tricks: sound-alike hook, root link, picture sentence
  const memBox = v => {
    const m = v && window.MEM && MEM[v.fr]; if (!m) return '';
    const x = L() === 'en' ? m.e : m.z;
    const rows = [['🔊', bi('谐音', 'Sounds like'), x.h], ['🔗', bi('词根联想', 'Link'), x.r], ['🎬', bi('想象一下', 'Picture it'), x.s]].filter(r => r[2]);
    return `<div class="mem-box">${m.i ? `<figure class="mem-img"><img src="${esc(m.i.u)}" alt="${esc(v.fr)}" loading="lazy" referrerpolicy="no-referrer"><figcaption><a href="https://en.wikipedia.org/wiki/${esc(m.i.w)}" target="_blank" rel="noopener">Wikipedia</a></figcaption></figure>` : ''}
      <div class="mem-rows">${rows.map(([ic, lab, t]) => `<p><b>${ic} ${esc(lab)}</b> ${esc(t)}</p>`).join('')}</div></div>`;
  };
  const exBox = v => {
    if (!v) return '';
    const mem = memBox(v);
    if (!v.ex) return mem;
    const tr = L() === 'en' ? esc(v.ex[2]) : L() === 'zhen' ? esc(v.ex[1]) + `<span class="en-gloss" lang="en">${esc(v.ex[2])}</span>` : esc(v.ex[1]);
    return mem + `<div class="ex-line"><span class="ex-fr" lang="fr">${playBtn(v.ex[0])} ${esc(v.ex[0])}</span><span class="ex-tr">${tr}</span></div>`;
  };

  const isSpecial = fr => !!IRREG[fr.replace(/\s*\((s'|se)\)/, '').trim()];
  const lessonVerbs = lecon => lecon.vocab.filter(v => v.pos.startsWith('v') && conjugate(v.fr)).map(v => ({ ...v, n: lecon.n }))
    .filter((v, i, a) => a.findIndex(x => x.fr === v.fr) === i);

  // 动词变位: a table to study every form, plus a dictation of the irregular ones only
  function conjPane(ctx, box, view = store.get('conjview', 'table')) {
    store.set('conjview', view);
    const verbs = lessonVerbs(ctx.lecon), special = verbs.filter(v => isSpecial(v.fr));
    box.innerHTML = `<div class="modes sub">
        <button class="mode" data-cv="table" aria-pressed="${view === 'table'}">${bi('变位表', 'Conjugation table')}</button>
        <button class="mode" data-cv="drill" aria-pressed="${view === 'drill'}">${bi('特殊变位听写', 'Irregular verbs dictation')}${special.length ? ` (${special.length})` : ''}</button>
      </div><div id="cv"></div>`;
    $$('[data-cv]', box).forEach(b => b.onclick = () => conjPane(ctx, box, b.dataset.cv));
    const inner = $('#cv', box);
    if (!verbs.length) { inner.innerHTML = '<p class="notice">这一课没有要变位的动词。</p>'; return; }
    if (view === 'drill') {
      if (!special.length) { inner.innerHTML = '<p class="notice">这一课的动词都是规则变化，看变位表记住词尾就好。</p>'; return; }
      return conjDrill(ctx, inner, special);
    }
    conjTable(ctx, inner, verbs);
  }

  function conjTable(ctx, box, verbs) {
    const cover = store.get('conjcover', false);
    const ends = ['e', 'es', 'e', 'ons', 'ez', 'ent'];
    const row = (v, c) => {
      const inf = v.fr.replace(/\s*\((s'|se)\)/, '').trim();
      const reg = inf.endsWith('er') ? inf.slice(0, -2) + ends[c.i] : null;
      const pron = c.i === 0 && /^j'/.test(c.text) ? "j'" : PRON[c.i];
      const pre = c.body.slice(0, c.body.length - c.form.length);
      let verb;
      if (reg && c.form === reg && !isSpecial(v.fr)) verb = `${esc(pre)}${esc(inf.slice(0, -2))}<b class="ce">${esc(ends[c.i])}</b>`;
      else if (reg && c.form === reg) verb = `${esc(pre)}${esc(c.form)}`;
      else verb = `${esc(pre)}<b class="ci">${esc(c.form)}</b>`;
      const say = (pron === "j'" ? '' : pron.split('/')[0] + ' ') + (pron === "j'" ? c.text : c.body);
      return `<tr data-say="${esc(say)}"><td class="cp">${esc(pron)}</td><td class="cf" lang="fr">${verb}</td></tr>`;
    };
    box.innerHTML = `<div class="toolbar">
        <label class="kbd" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="ccover" ${cover ? 'checked' : ''}> ${bi('遮住变位（自测）', 'Cover the forms (self-test)')}</label>
        <span class="spacer"></span><span class="kbd">${bi('蓝色 = 规则词尾 · 红色 = 特殊变化 · 点一行听发音', 'blue = regular ending · red = irregular · tap a row to hear it')}</span></div>
      <div class="ctables ${cover ? 'covered' : ''}">${verbs.map(v => {
        const cs = conjugate(v.fr).map((c, i) => ({ ...c, i }));
        const all = cs.map(c => c.text.replace(/^(il|elle|ils|elles) /, m => m)).join(', ');
        return `<section class="ctable">
          <header><span class="cinf" lang="fr">${esc(forms(v.fr).say)}</span>${playBtn(all)}
            <span class="ctag ${isSpecial(v.fr) ? 'sp' : ''}">${isSpecial(v.fr) ? bi('特殊', 'irregular') : bi('规则', 'regular')}</span>
            <div class="cmean">${G(v)}</div></header>
          <table>${cs.map(c => row(v, c)).join('')}</table>
          ${tipBox(verbTip(v.fr))}</section>`;
      }).join('')}</div>`;
    $('#ccover', box).onchange = e => { store.set('conjcover', e.target.checked); $('.ctables', box).classList.toggle('covered', e.target.checked); };
  }

  function conjDrill(ctx, box, verbs) {
    const { book, lecon } = ctx;
    let see = store.get('conjsee', false);
    const queue = shuffle(verbs.flatMap(v => conjugate(v.fr).map(c => ({ v, c }))));
    let i = 0, answered = false, right = 0;
    const draw = () => {
      if (i >= queue.length) {
        box.innerHTML = `<div class="drill summary"><p class="kicker" lang="fr">Bilan</p><div class="score">${right} / ${queue.length}</div>
          <p>${verbs.map(v => esc(v.fr)).join(' · ')}</p>
          <div class="drill-actions" style="justify-content:center"><button class="btn" id="again">再来一遍</button></div></div>`;
        $('#again', box).onclick = () => conjDrill(ctx, box, verbs);
        return;
      }
      const { v, c } = queue[i]; answered = false;
      box.innerHTML = `<div class="drill">
        <div class="count">${i + 1} / ${queue.length}</div>
        <div class="bar"><i style="width:${i / queue.length * 100}%"></i></div>
        <div class="prompt">${see
          ? `<div class="pzh" lang="fr" style="font-family:var(--serif)">${esc(forms(v.fr).say)} · <b>${esc(c.text.split(' ')[0].replace(/^j'.*/, 'je'))}</b></div><div class="ppos">${G(v)} · 现在时</div>`
          : `${playBtn(c.text, 'big')}<div class="ppos">听，然后写下「主语 + 动词」· 现在时</div>`}</div>
        <input class="answer-in" id="ans" lang="fr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="例如：nous parlons">
        <div class="drill-actions">
          <button class="btn ghost small" id="skip">${bi('不会，看答案', 'Show answer')}</button><span class="spacer"></span>
          <span class="kbd"><kbd>Enter</kbd> 检查 / 下一个</span></div>
        <div id="fb"></div>
        <details class="tips-all"><summary>本组动词的记忆提示</summary>${verbs.map(x => `<div class="tip"><span class="tip-lab" lang="fr">${esc(x.fr)}</span>${verbTip(x.fr)}</div>`).join('')}</details>
        <div class="kbd" style="margin-top:14px;display:flex;gap:16px;flex-wrap:wrap">
          <label><input type="checkbox" id="see" ${see ? 'checked' : ''}> 看提示写（不听）</label>
        </div></div>`;
      const inp = $('#ans', box); inp.focus();
      if (!see) setTimeout(() => TTS.say(c.text), 200);
      inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); answered ? (i++, draw()) : check(); } };
      $('#skip', box).onclick = () => check(true);
      $('#see', box).onchange = e => { see = e.target.checked; store.set('conjsee', see); draw(); };
    };
    const check = (giveUp = false) => {
      const { v, c } = queue[i], val = $('#ans', box).value;
      if (!val.trim() && !giveUp) return;
      answered = true;
      const a = norm(val), t = norm(c.text);
      const pronounFree = norm(c.text.replace(/^(je|j'|tu|il|elle|nous|vous|ils|elles)\s*/, ''));
      let r = giveUp ? 'bad' : (a === t ? 'ok' : strip(a) === strip(t) ? (settings.lenient ? 'ok' : 'accent') : a === pronounFree ? 'pron' : 'bad');
      const good = r === 'ok';
      if (!good && !giveUp && r !== 'pron') ERRS.typed(c.text, val);
      if (good) { right++; XP.gain(1, '变位正确'); }
      const it = { book: book.id, n: v.n, kind: 'word', fr: c.text, zh: `${forms(v.fr).say} · ${c.p}（现在时）`, en: `${forms(v.fr).say} · ${c.p} (present tense)`, pos: '变位' };
      good ? SRS.hit(it) : SRS.miss(it, giveUp ? '' : val);
      $('#fb', box).innerHTML = `<div class="feedback ${good ? 'ok' : r === 'bad' ? 'bad' : 'accent'}">
        <span class="lab">${good ? '正确' : r === 'accent' ? '差一点：注意重音' : r === 'pron' ? '动词对了，记得连主语一起写' : '正确答案'}</span>
        <div class="ans" lang="fr">${playBtn(c.text)} ${esc(c.text)} <span class="kbd" style="font-family:var(--zh)">${esc(v.fr)} · ${G(v)}</span></div>
        <div class="tip"><span class="tip-lab">记忆提示</span>${verbTip(v.fr)}</div></div>`;
      if (see || !good) TTS.say(c.text);
      if (good) setTimeout(() => { if (answered && queue[i] && queue[i].c === c) { i++; draw(); } }, 1600);
    };
    draw();
  }

  /* ----- 2 · sentences ----- */
  function panePhrases(ctx, mode = store.get('pmode', 'cloze')) {
    const { lecon, pane } = ctx;
    store.set('pmode', mode);
    pane.innerHTML = modeBar([['cloze', bi('课文填空', 'Fill the gaps')], ['zh2fr', bi('逐句中译法', L() === 'zhen' ? '逐句翻译' : 'Translate')], ['dictee', bi('逐句听写', 'Dictation')]], mode) + '<div id="pbody"></div>';
    bindModes(pane, m => panePhrases(ctx, m));
    const body = $('#pbody', pane);
    if (mode === 'cloze') cloze(ctx, body);
    else sentenceDrill(ctx, body, mode);
  }

  function cloze(ctx, body) {
    const { lecon } = ctx;
    if (!lecon.cloze) { body.innerHTML = '<p class="notice">这一课没有填空题。</p>'; return; }
    let blank = 0;
    const heads = new Set(lecon.text.filter(r => r.h).map(r => r.h));
    const lineText = row => row.map(s => typeof s === 'string' ? s : s.b).join('');
    body.innerHTML = `<p class="hint-text">根据记忆补全课文里的空。<kbd>Enter</kbd> 跳到下一个空，最后点「检查」。</p>
      <div class="textblock">${lecon.cloze.map(row => {
        const blanks = row.filter(s => typeof s !== 'string').length;
        const full = lineText(row);
        if (!blanks && heads.has(full.trim())) return `<div class="tline h" lang="fr">${esc(full)}</div>`;
        return `<div class="tline"><div class="row">${playBtn(full)}<div class="body lfr" lang="fr">${row.map(s => typeof s === 'string' ? esc(s)
          : `<input class="cloze-in" data-i="${blank++}" data-a="${esc(s.b)}" size="${Math.max(3, s.b.length + 1)}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="填空">`).join('')}</div></div></div>`;
      }).join('')}</div>
      <div class="toolbar" style="margin-top:16px"><button class="btn" id="ccheck">${bi('检查', 'Check')}</button><button class="btn ghost" id="cshow">${bi('显示答案', 'Show answers')}</button><button class="btn ghost" id="cclear">${bi('清空', 'Clear')}</button><span class="spacer"></span><span class="scorebox" id="cscore"></span></div>`;
    const ins = $$('.cloze-in', body);
    ins.forEach((inp, k) => inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); (ins[k + 1] || $('#ccheck', body)).focus(); } });
    ins[0] && ins[0].focus();
    const clearMarks = () => { $$('.cloze-fix', body).forEach(x => x.remove()); ins.forEach(i => i.classList.remove('ok', 'bad', 'accent')); };
    $('#ccheck', body).onclick = () => {
      clearMarks();
      let ok = 0;
      ins.forEach(inp => {
        let r = checkWord(inp.value, inp.dataset.a);
        if (r === 'empty') r = 'bad';
        inp.classList.add(r);
        const row = inp.closest('.lfr');
        const ctxLine = [...row.childNodes].map(nd => nd === inp ? '____' : nd.nodeType === 3 ? nd.textContent : nd.tagName === 'INPUT' ? nd.dataset.a : '').join('');
        const it = { book: ctx.book.id, n: ctx.lecon.n, kind: 'cloze', fr: inp.dataset.a, zh: ctxLine.trim() };
        if (r === 'ok') { ok++; SRS.hit(it); }
        else SRS.miss(it, inp.value), inp.value.trim() && ERRS.typed(inp.dataset.a, inp.value), inp.insertAdjacentHTML('afterend', `<span class="cloze-fix">${esc(inp.dataset.a)}</span>`);
      });
      XP.gain(ok, `填空 ${ok} 个正确`);
      const s = ok / ins.length;
      $('#cscore', body).innerHTML = `<b>${ok}</b> / ${ins.length}`;
      ctx.save('phrases', s);
    };
    $('#cshow', body).onclick = () => { clearMarks(); ins.forEach(i => { i.value = i.dataset.a; }); };
    $('#cclear', body).onclick = () => { clearMarks(); ins.forEach(i => { i.value = ''; }); $('#cscore', body).textContent = ''; ins[0].focus(); };
  }

  function sentenceDrill(ctx, body, mode) {
    const list = sentences(ctx.lecon);
    const dictee = mode === 'dictee';
    let i = 0, answered = false;
    const scores = new Array(list.length).fill(null);
    const draw = () => {
      if (i >= list.length) return done();
      const s = list[i]; answered = false;
      body.innerHTML = `<div class="drill">
        <div class="count">${i + 1} / ${list.length}</div>
        <div class="bar"><i style="width:${i / list.length * 100}%"></i></div>
        <div class="prompt">${dictee ? playBtn(s.fr, 'big') + '<div class="ppos">听，然后写下来 · 可反复点播放</div>'
          : `<div class="pzh ${s.zh.length > 30 ? 'long' : ''}">${G(s)}</div>`}</div>
        <textarea class="answer-in" id="ans" lang="fr" rows="2" autocapitalize="off" spellcheck="false" placeholder="${bi('写出法语句子…', 'Write the French sentence…')}"></textarea>
        <div class="drill-actions">
          ${dictee ? '' : playBtn(s.fr)}
          <button class="btn ghost small" id="prev" ${i ? '' : 'disabled'}>上一句</button>
          <button class="btn ghost small" id="skip">看答案</button>
          <span class="spacer"></span><span class="kbd"><kbd>Enter</kbd> 检查 / 下一句 · <kbd>Shift</kbd>+<kbd>Enter</kbd> 换行</span>
        </div><div id="fb"></div></div>`;
      const inp = $('#ans', body);
      inp.focus();
      if (dictee) setTimeout(() => TTS.say(s.fr), 250);
      inp.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); answered ? (i++, draw()) : check(); } };
      $('#prev', body).onclick = () => { i--; draw(); };
      $('#skip', body).onclick = () => check(true);
    };
    const check = (giveUp = false) => {
      const s = list[i], val = $('#ans', body).value;
      if (!val.trim() && !giveUp) return;
      answered = true;
      const d = diff(s.fr, giveUp ? '' : val);
      if (scores[i] == null) {
        scores[i] = d.score;
        if (d.perfect) XP.gain(3, '句子全对');
        const it = { book: ctx.book.id, n: ctx.lecon.n, kind: 'sentence', fr: s.fr, zh: s.zh, en: s.en };
        d.perfect ? SRS.hit(it) : SRS.miss(it, giveUp ? '' : val);
        if (!d.perfect && !giveUp) ERRS.sentence(s.fr, val);
      }
      const cls = d.perfect ? 'ok' : d.score > 0.7 ? 'accent' : 'bad';
      $('#fb', body).innerHTML = `<div class="feedback ${cls}">
        <span class="lab">${d.perfect ? '完全正确' : giveUp ? '答案' : `对了 ${Math.round(d.score * 100)}% · 绿色=对 · 波浪线=重音 · 红色=漏写或写错`}</span>
        <div class="ans" lang="fr">${playBtn(s.fr)}<span>${giveUp ? esc(s.fr) : marked(s.fr, d.st)}</span></div>
        ${d.extra.length && !giveUp ? `<span class="lab">多写/拼错的词：<span class="w-extra" lang="fr">${esc(d.extra.join(' '))}</span></span>` : ''}
        ${dictee ? `<span class="lab" style="font-family:var(--zh);margin-top:6px">${G(s)}</span>` : ''}</div>`;
      if (!dictee) TTS.say(s.fr);
    };
    const done = () => {
      const got = scores.map(x => x || 0);
      const avg = got.reduce((a, b) => a + b, 0) / list.length;
      ctx.save('phrases', avg);
      body.innerHTML = `<div class="drill summary"><p class="kicker" lang="fr">Bilan</p>
        <div class="score">${Math.round(avg * 100)}%</div><p>${list.length} 句的平均正确率</p>
        <ul>${list.map((s, k) => got[k] < 0.999 ? `<li><span lang="fr">${esc(s.fr)}</span><span class="w-zh">${Math.round(got[k] * 100)}%</span></li>` : '').join('')}</ul>
        <div class="drill-actions" style="justify-content:center"><button class="btn" id="again">再来一遍</button></div></div>`;
      $('#again', body).onclick = () => sentenceDrill(ctx, body, mode);
    };
    draw();
  }

  /* ----- 3 · full-text dictation ----- */
  function paneFull(ctx) {
    const { book, lecon, pane } = ctx;
    const dkey = `draft:${book.id}:${lecon.n}`;
    const draft = store.get(dkey, {});
    let hideZh = store.get('fullhide', false);
    pane.innerHTML = `
      <p class="hint-text">对照中文，把整篇课文默写出来。写完点「检查全部」。草稿会自动保存。</p>
      <div class="toolbar">
        <button class="btn ghost small" id="fplay">${ICON.play} ${bi('播放全文', 'Play all')}</button>
        <label class="kbd" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="fhide" ${hideZh ? 'checked' : ''}> ${bi('隐藏中文（纯听写）', 'Hide translation (pure dictation)')}</label>
        <span class="spacer"></span><span class="scorebox" id="fscore"></span>
      </div>
      <div class="textblock" id="flines">${lecon.text.map((r, k) => r.h
        ? `<div class="tline h" lang="fr">${H(r)}</div>`
        : `<div class="tline" data-k="${k}"><div class="row">${playBtn(r.fr)}<div class="body">
            <div class="lzh" ${hideZh ? 'hidden' : ''}>${G(r)}</div>
            <textarea class="answer-in full-in" lang="fr" rows="1" data-k="${k}" autocapitalize="off" spellcheck="false" placeholder="…">${esc(draft[k] || '')}</textarea>
            <div class="full-res"></div></div></div></div>`).join('')}</div>
      <div class="toolbar" style="margin-top:16px">
        <button class="btn" id="fcheck">${bi('检查全部', 'Check all')}</button><button class="btn ghost" id="fshow">${bi('显示答案', 'Show answers')}</button><button class="btn ghost" id="fclear">${bi('清空', 'Clear')}</button>
      </div>`;
    const areas = $$('.full-in', pane);
    const grow = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };
    areas.forEach((t, n) => {
      grow(t);
      t.oninput = () => { grow(t); draft[t.dataset.k] = t.value; store.set(dkey, draft); };
      t.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); (areas[n + 1] || $('#fcheck', pane)).focus(); } };
    });
    $('#fhide', pane).onchange = e => { hideZh = e.target.checked; store.set('fullhide', hideZh); $$('.lzh', pane).forEach(z => z.hidden = hideZh); };
    $('#fcheck', pane).onclick = () => {
      let total = 0;
      areas.forEach(t => {
        const r = lecon.text[t.dataset.k], d = diff(r.fr, t.value);
        total += d.score;
        if (t.value.trim() && !d.perfect && t.dataset.logged !== t.value) { t.dataset.logged = t.value; ERRS.sentence(r.fr, t.value); }
        if (t.value.trim()) { const it = { book: book.id, n: lecon.n, kind: 'sentence', fr: r.fr.replace(/^–\s*/, ''), zh: r.zh.replace(/^–\s*/, ''), en: (r.en || '').replace(/^–\s*/, '') }; d.perfect ? SRS.hit(it) : SRS.miss(it, t.value); if (d.perfect) MASTER.line(book.id, lecon.n, +t.dataset.k); }
        t.nextElementSibling.innerHTML = d.perfect ? `<span class="w-ok">✓</span>`
          : `<div lang="fr">${marked(r.fr, d.st)}</div>${d.extra.length ? `<div class="yours">多写/拼错：<span class="w-extra">${esc(d.extra.join(' '))}</span></div>` : ''}`;
      });
      const s = total / areas.length;
      $('#fscore', pane).innerHTML = `正确率 <b>${Math.round(s * 100)}%</b>`;
      ctx.save('full', s);
    };
    $('#fshow', pane).onclick = () => areas.forEach(t => { t.nextElementSibling.innerHTML = `<div lang="fr" class="w-ok">${esc(lecon.text[t.dataset.k].fr)}</div>`; });
    $('#fclear', pane).onclick = () => {
      if (!confirm(tr('清空这一课的默写草稿？').replace(' · ', '\n'))) return;
      areas.forEach(t => { t.value = ''; grow(t); t.nextElementSibling.innerHTML = ''; });
      store.set(dkey, {}); for (const k in draft) delete draft[k];
      $('#fscore', pane).textContent = '';
    };
    let stopper = null;
    $('#fplay', pane).onclick = e => {
      const btn = e.currentTarget;
      if (stopper) { stopper(); stopper = null; btn.innerHTML = ICON.play + ' 播放全文'; return; }
      const lines = $$('.tline[data-k]', pane);
      btn.innerHTML = ICON.stop + ' 停止';
      stopper = speakSeq(lines.map(l => lecon.text[l.dataset.k].fr), i => {
        lines.forEach((l, k) => l.classList.toggle('playing', k === i));
        if (i >= 0) lines[i].scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, () => { stopper = null; btn.innerHTML = ICON.play + ' 播放全文'; });
      cleanup = () => stopper && stopper();
    };
  }

  /* ----- 4 · recitation (speech recognition) ----- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function paneRecite(ctx, mode = store.get('rmode', 'zh')) {
    const { lecon, pane } = ctx;
    store.set('rmode', mode);
    const rows = lecon.text.map((r, k) => ({ ...r, k }));
    // global token list across all lines
    const toks = [];
    rows.forEach(r => { if (!r.h) tokens(r.fr).forEach((t, j) => toks.push({ t, line: r.k, j, st: 'todo' })); });
    let p = 0;           // next expected token
    let finished = false;
    let base = 0;        // p at start of the current recognition chunk
    const veil = mode !== 'read';
    pane.innerHTML = modeBar([['read', bi('看着原文读', 'Read along')], ['zh', bi('看中文背', 'From the translation')], ['blind', bi('盲背', 'By heart')]], mode) + `
      ${SR ? '' : '<div class="notice">这个浏览器不支持语音识别。请用 Chrome 或 Safari（macOS）打开；也可以在页面底部打字背诵。</div>'}
      <div class="recite-ctrl">
        <button class="mic" id="mic" aria-label="开始背诵" title="开始 / 停止" ${SR ? '' : 'disabled'}>${ICON.mic}</button>
        <div class="heard" id="heard">${SR ? '点麦克风开始说法语。说对的词会逐个显现；卡住了可以点灰色的词看提示。' : ''}</div>
        <span class="scorebox" id="rscore"></span>
        <button class="btn ghost small" id="rreset">${bi('重来', 'Restart')}</button>
      </div>
      <div class="textblock ${veil ? 'veil' : ''}" id="rlines">${rows.map(r => r.h
        ? `<div class="tline h" lang="fr">${H(r)}</div>`
        : `<div class="tline" data-line="${r.k}"><div class="row">${playBtn(r.fr)}<div class="body">
            ${mode === 'blind' ? '' : mode === 'zh' ? `<div class="lzh">${G(r)}</div>` : ''}
            <div class="lfr" lang="fr">${markup(r.fr, () => 'rw todo')}</div>
            ${mode === 'read' ? `<div class="lzh">${G(r)}</div>` : ''}</div></div></div>`).join('')}</div>
      <input class="typed-recite" id="typed" lang="fr" placeholder="没有麦克风？在这里打字背，空格分词，效果相同" autocapitalize="off" spellcheck="false">
      <p class="kbd">点击某一行左侧的空白处，可以从那一行开始背。</p>`;
    bindModes(pane, m => { stopRec(); paneRecite(ctx, m); });

    // map token -> span
    $$('.tline[data-line]', pane).forEach(l => {
      const line = +l.dataset.line;
      $$('.rw', l).forEach((sp, j) => { const t = toks.find(x => x.line === line && x.j === j); if (t) t.el = sp; });
    });
    const paint = () => {
      toks.forEach((t, i) => {
        if (!t.el) return;
        t.el.className = 'rw ' + t.st + (i === p && t.st === 'todo' ? ' next' : '');
      });
      const curLine = toks[p] ? toks[p].line : -1;
      $$('.tline[data-line]', pane).forEach(l => {
        const n = +l.dataset.line;
        l.classList.toggle('cur', n === curLine);
      });
      const said = toks.filter(t => t.st !== 'todo').length;
      const ok = toks.filter(t => t.st === 'ok').length;
      $('#rscore', pane).innerHTML = said ? `<b>${Math.round(ok / Math.max(1, said) * 100)}%</b> · ${said}/${toks.length} 词` : '';
      if (p >= toks.length && toks.length && !finished) {
        finished = true;
        ctx.save('recite', ok / toks.length);
        rows.forEach(r => { if (r.h) return; const lt = toks.filter(t => t.line === r.k);
          if (lt.every(t => t.st === 'ok')) MASTER.line(ctx.book.id, ctx.lecon.n, r.k);
          else SRS.miss({ book: ctx.book.id, n: ctx.lecon.n, kind: 'sentence', fr: r.fr.replace(/^–\s*/, ''), zh: r.zh.replace(/^–\s*/, ''), en: (r.en || '').replace(/^–\s*/, '') }); });
        $('#heard', pane).innerHTML = `背完了！正确率 ${Math.round(ok / toks.length * 100)}%。红色的词是漏掉或没念清楚的。`;
        stopRec();
      }
    };
    // align a list of spoken words starting at `base`; returns new p and statuses (applied in place)
    const snapshot = () => toks.map(t => t.st);
    let snap = snapshot();
    const align = (words, commit) => {
      toks.forEach((t, i) => t.st = snap[i]);
      let q = base;
      for (let wi = 0; wi < words.length; wi++) {
        const w = words[wi], w2 = words[wi + 1] ? w + words[wi + 1] : null;
        for (let k = q; k < Math.min(toks.length, q + 6); k++) {
          const both = w2 && !close(w, toks[k].t) && close(w2, toks[k].t);
          if (both || close(w, toks[k].t)) {
            if (both) wi++;
            for (let m = q; m < k; m++) if (toks[m].st === 'todo') toks[m].st = 'miss';
            if (toks[k].st === 'todo') toks[k].st = 'ok';
            q = k + 1; break;
          }
        }
      }
      p = q;
      if (commit) { base = p; snap = snapshot(); }
      paint();
      const cur = toks[p] && toks[p].el;
      if (cur) cur.closest('.tline').scrollIntoView({ block: 'center', behavior: 'smooth' });
    };

    // hint: click a hidden word to reveal it
    $('#rlines', pane).addEventListener('click', e => {
      const sp = e.target.closest('.rw');
      if (sp) {
        const t = toks.find(x => x.el === sp);
        if (t && t.st === 'todo') { t.st = 'hinted'; snap = snapshot(); paint(); TTS.say(t.t); }
        return;
      }
      const line = e.target.closest('.tline[data-line]');
      if (line && !e.target.closest('.play')) {
        const first = toks.findIndex(t => t.line === +line.dataset.line);
        if (first >= 0) { p = base = first; snap = snapshot(); paint(); }
      }
    });
    $('#rreset', pane).onclick = () => { stopRec(); paneRecite(ctx, mode); };
    const typed = $('#typed', pane);
    typed.oninput = () => {
      const v = typed.value;
      const words = tokens(v);
      const endsWithSpace = /\s$/.test(v);
      align(endsWithSpace ? words : words.slice(0, -1), false);
      if (endsWithSpace && words.length > 8) { align(words, true); typed.value = ''; }
    };
    typed.onkeydown = e => { if (e.key === 'Enter') { align(tokens(typed.value), true); typed.value = ''; } };

    // speech recognition
    let rec = null, listening = false;
    const mic = $('#mic', pane), heard = $('#heard', pane);
    function stopRec() {
      listening = false;
      if (rec) { try { rec.stop(); } catch { } }
      mic && mic.classList.remove('on');
    }
    function startRec() {
      TTS.stop();
      rec = new SR();
      rec.lang = 'fr-FR'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
      let finals = [];
      rec.onresult = e => {
        let interim = '';
        for (let r = e.resultIndex; r < e.results.length; r++) {
          const txt = e.results[r][0].transcript;
          if (e.results[r].isFinal) finals.push(txt); else interim += txt;
        }
        heard.textContent = '« ' + (finals.slice(-2).join(' ') + ' ' + interim).trim().slice(-120) + ' »';
        align(tokens(finals.join(' ') + ' ' + interim), false);
      };
      rec.onerror = e => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          heard.textContent = '没有麦克风权限。请在浏览器地址栏允许使用麦克风后再试。'; listening = false;
        } else if (e.error === 'network') { heard.textContent = '语音识别需要联网（Chrome 使用在线识别）。'; listening = false; }
      };
      rec.onend = () => {
        // commit what was recognised, then keep listening (Chrome stops after silence)
        align(tokens(finals.join(' ')), true);
        finals = [];
        if (listening && p < toks.length) { try { rec.start(); } catch { stopRec(); } }
        else mic.classList.remove('on');
      };
      try { rec.start(); listening = true; mic.classList.add('on'); heard.textContent = '在听…请开始背诵'; }
      catch { heard.textContent = '无法启动语音识别。'; }
    }
    if (SR) mic.onclick = () => listening ? stopRec() : startRec();
    cleanup = stopRec;
    paint();
  }

  function renderLang() {
    const el = $('#langsw'); if (!el) return;
    el.innerHTML = [['zhen', '中英法', 'ZH · EN · FR'], ['zh', '中法', 'ZH · FR'], ['en', '英法', 'EN · FR']].map(([k, t, e]) => `<button data-lang="${k}" aria-pressed="${L() === k}">${L() === 'en' ? e : t}</button>`).join('');
    if (L() === 'en') {
      const set = (sel, a, v) => { const x = document.querySelector(sel); if (x) x.setAttribute(a, v); };
      set('#crumbs', 'aria-label', 'Location'); set('#langsw', 'aria-label', 'Language mode');
      set('#focus-btn', 'aria-label', 'Focus mode'); set('#focus-btn', 'title', 'Focus mode');
      const bz = document.querySelector('.brand-zh'); if (bz) bz.textContent = 'Hello French';
    }
    document.documentElement.dataset.lang = L();
    $$('button', el).forEach(b => b.onclick = () => { settings.lang = b.dataset.lang; saveSettings(); location.reload(); });
  }
  renderLang();
  const qsb = $('#qs-btn'); if (qsb) qsb.onclick = () => openLookup();
  CLOUD.init();
  ACCENTS.init();
  if (window.DUST) DUST.set(settings.dust !== false && settings.look !== 'mono');
  renderStatus();
  translateTree(document.body);
  idbGet('handle').then(h => { if (h && h.queryPermission) h.queryPermission({ mode: 'readwrite' }).then(p => { if (p === 'granted') { BACKUP.handle = h; BACKUP.write(); } }); });
  // the study centre (study.js) borrows what it needs from here
  if (window.STUDY) STUDY.init({
    store, bi, L, esc, $, $$, main, BOOKS, settings, TTS, XP, MASTER, dayStr, addDays, shuffle, norm, strip, forms, gender, gx,
    findBook, findLecon, playBtn, slowBtn, toast, celebrate, renderStatus, loadDeep, hasDeep, MEAN, Gt, CL, tr, frHTML, artHint, wordTip, tipBox, REG, regTag,
    onLeave: fn => { cleanup = fn; },
  });
  route();
})();
