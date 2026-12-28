/* Turns ordinary typing ("int_0^1 x^2 dx = 1/3") into LaTeX.
   MathText.parse(text) -> lines, each a list of {t:'text'|'math', v, display?}
   MathText.rich(el, text) draws one of Claude's replies: light Markdown with LaTeX inside dollar signs.
   MathText.render(el, text) draws them with KaTeX. Card text is always stored as typed. */
(function (root) {
  const set = s => new Set(s.split(' '));
  const FN = set('sin cos tan sec csc cot sinh cosh tanh coth arcsin arccos arctan ln log exp det dim ker gcd');
  const OPNAME = set('cosec cosech sech arsinh arcosh artanh arcsinh arccosh arctanh lcm tr Var Cov erf sgn');
  const GREEK = set('alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi rho sigma tau upsilon phi chi psi omega pi Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega varphi varepsilon');
  const ALWAYS = { inf: '\\infty', infty: '\\infty', infinity: '\\infty', oo: '\\infty', nabla: '\\nabla', hbar: '\\hbar', forall: '\\forall' };
  const BIG = { int: '\\int', iint: '\\iint', iiint: '\\iiint', oint: '\\oint', sum: '\\sum', prod: '\\prod', lim: '\\lim' };
  const ACCENT = { vec: '\\vec', hat: '\\hat', bar: '\\bar', ddot: '\\ddot' };
  const JOIN = { dot: '\\cdot', cross: '\\times', times: '\\times', mod: '\\bmod' };
  const UNITS = set('kg mg cm mm km ms Hz kHz kN kJ MJ kW Pa kPa rad mol nm');
  const ENGLISH = set('a an am and any all are as at be big but by can cm did do due dr each eg end etc few for get go got had has he her him his how i if ie in is it its key kg km let low me mm mr my new no nor not now odd of off old on one or our out own per put rd say see set she so st sum th the to too top try two up us use via vs was way we who why yes yet you add ten six law');
  const OPS = {
    '<=>': '\\iff', '<->': '\\leftrightarrow', '+/-': '\\pm', '...': '\\dots', '<=': '\\le', '>=': '\\ge', '!=': '\\ne',
    '->': '\\to', '=>': '\\Rightarrow', '+-': '\\pm', '-+': '\\mp', '~=': '\\approx', '~~': '\\approx', '==': '\\equiv',
    '||': '\\|', '**': '^', '+': '+', '-': '-', '*': '\\cdot', '/': '/', '^': '^', '_': '_', '=': '=', '<': '<', '>': '>',
    '(': '(', ')': ')', '[': '[', ']': ']', '{': '\\{', '}': '\\}', '|': '\\mid', '!': '!', "'": "'", ',': ',', '%': '\\%', '~': '\\sim'
  };
  const OPLIST = Object.keys(OPS).sort((a, b) => b.length - a.length);
  const OPEN = set('( [ {'), CLOSE = set(') ] }');
  const JOINERS = set('= + * / ^ _ < > <= >= != -> => +- == ~= ~~ <=> ** +/- |');
  const ARROWS = set('-> => <=> <-> <= >= !=');
  const isD = w => /^d[a-zA-Z]$/.test(w) && !ENGLISH.has(w) || (w[0] === 'd' && GREEK.has(w.slice(1)));
  const known = w => FN.has(w) || OPNAME.has(w) || GREEK.has(w) || w in ALWAYS || w in BIG || w === 'sqrt' || w === 'cbrt';

  function texEnd(s, i) {               // end of \cmd{..}{..}
    const lr = /^\\(?:left|right|big|Big|bigg|Bigg)[lr]?\s*(?:\\[{}|]|\\[a-z]+|[()[\]|.])/.exec(s.slice(i));
    if (lr) return i + lr[0].length;
    const m = /^\\([a-zA-Z]+\*?|.)/.exec(s.slice(i));
    if (!m) return i + 1;
    let j = i + m[0].length;
    if (!/[a-zA-Z]/.test(m[1])) return j;
    if (m[1] === 'sqrt' && s[j] === '[') { const k = s.indexOf(']', j); if (k > 0) j = k + 1; }
    while (s[j] === '{') {
      let d = 0, k = j;
      for (; k < s.length; k++) { if (s[k] === '{') d++; else if (s[k] === '}' && !--d) break; }
      if (k >= s.length) return s.length;
      j = k + 1;
    }
    return j;
  }

  function tokens(s) {
    const out = [];
    let i = 0, sp = false;
    const add = (k, v, e) => { out.push({ k, v, s: i, e, sp }); i = e; sp = false; };
    while (i < s.length) {
      const c = s[i], rest = s.slice(i);
      let m;
      if (/\s/.test(c)) { i++; sp = true; continue; }
      if (c === '\\') { const e = texEnd(s, i); add('tex', s.slice(i, e), e); continue; }
      if ((m = /^(?:e\.g\.?|i\.e\.?|etc\.|vs\.|[A-Za-z]{2,}'[a-z]+(?![a-z(])|I'(?:m|ll|ve|d)(?![a-z])|\d+(?:st|nd|rd|th)(?![a-z])|[23]D(?![a-zA-Z])|\d{1,2}\/\d{1,2}\/\d{4}(?!\d))/.exec(rest))) { add('prose', m[0], i + m[0].length); continue; }
      if ((m = /^[A-Za-z]+(?:-[A-Za-z]+)+/.exec(rest)) && m[0].split('-').some(p => p.length > 1 && !known(p) && !isD(p) && (p.length > 2 || ENGLISH.has(p)))) { add('prose', m[0], i + m[0].length); continue; }
      if ((m = /^(\d+)x(\d+)(?![\w^.])/.exec(rest))) { add('num', m[1], i + m[1].length); add('w', 'times', i + 1); add('num', m[2], i + m[2].length); continue; }
      if ((m = /^(?:\d{1,3}(?:,\d{3})+(?![\d.])|\d+(?:\.\d+)?|\.\d+)/.exec(rest))) { add('num', m[0], i + m[0].length); continue; }
      if ((m = /^[A-Za-z]+/.exec(rest))) {
        const w = m[0], f = /^(arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|sec|cot|ln|log|sqrt)(x|y|z|theta)$/.exec(w);
        if (/^(?:(?:sin|cos|tan)[A-Zxyz]){2,}$/.test(w)) for (const q of w.match(/sin|cos|tan|[A-Zxyz]/g)) add('w', q, i + q.length);
        else if (f) { add('w', f[1], i + f[1].length); add('w', f[2], i + f[2].length); }
        else add('w', w, i + w.length);
        continue;
      }
      const op = OPLIST.find(o => rest.startsWith(o));
      if (op) { add('op', op, i + op.length); continue; }
      if (/[\u0370-\u03ff\u2070-\u209f\u2100-\u22ff\u00b0-\u00b3\u00b7\u00b9\u00d7\u00f7]/.test(c)) { add('sym', c, i + 1); continue; }
      add('brk', c, i + 1);
    }
    return out;
  }

  function isMath(ts, i) {              // is this word maths, or just a word?
    const t = ts[i], w = t.v, p = ts[i - 1], n = ts[i + 1];
    const op = (x, v) => x && x.k === 'op' && (v ? v.includes(x.v) : JOINERS.has(x.v));
    const tight = n && !n.sp;
    const one = x => x && (x.k === 'w' && (x.v.length === 1 || GREEK.has(x.v)) || x.k === 'sym' || x.k === 'num');
    if (op(p, '_') && !t.sp) return true;
    if (w === 'sum' || w === 'max' || w === 'min') return op(n, w === 'sum' ? '_^' : '_^(') && tight;
    if (known(w)) return true;
    if (w in ACCENT) return op(n, '(') && tight || !!(n && n.k === 'w' && n.v.length === 1);
    if (w === 'abs') return op(n, '(') && tight;
    if (w === 'partial') return !!(n && (n.k === 'w' && n.v.length === 1 || op(n, '/^')));
    if (w in JOIN || w === 'choose') return (one(p) || op(p, ')')) && (one(n) || op(n, '(') || !!n && n.v in ACCENT);
    if (w === 'and' || w === 'or') return one(p) && one(n) && op(ts[i - 2], '(') && op(ts[i + 2], ')');
    if (w === 'in') return !!(p && (one(p) && p.v !== 'a' || op(p, ')')) && n && (/^[A-Z]$/.test(n.v) && n.v !== 'I' && n.v !== 'A' || op(n, '[({')) && p.k !== 'num');
    if (w.length === 1) {
      if (!/[aAI]/.test(w)) return true;
      if (op(n) || op(n, "'!") && tight || op(n, '-') && (tight || p && op(p)) || op(n, '(') && tight || op(n, ')') && ts[i - 2] && op(p)) return true;
      if (op(n, ',') && ts[i + 2] && (ts[i + 2].v.length === 1)) return true;
      if (p && !t.sp && (p.k === 'num' || op(p, '()|,'))) return true;
      if (op(n, '-') && ts[i + 2] && ts[i + 2].v.length === 1) return true;
      if (w === 'a' && n && n.k === 'w' && n.v.length === 1 && op(ts[i + 2]) && ts[i + 2].v !== '=') return true;
      return !!(p && (op(p) || op(p, ',-(') || p.k === 'w' && (FN.has(p.v) || p.v in ACCENT || p.v in JOIN)) && !(n && n.k === 'w' && n.v.length > 1 && !known(n.v)) && !(n && n.k === 'prose'));
    }
    if (w.length < 4 && op(p, '(') && !p.sp && ts[i - 2] && (one(ts[i - 2]) || isD(ts[i - 2].v)) && op(n, ')')) return true;
    if (UNITS.has(w) && p && p.k === 'num') return true;
    if (isD(w)) return true;
    if (ENGLISH.has(w) || w.length > 3) return false;
    if (/^[b-df-hj-np-tv-z]{2}$/.test(w)) return true;
    if (op(p) || op(n) || op(n, '(!') && tight) return true;
    if (p && !t.sp && (p.k === 'num' || op(p, ')'))) return true;
    if (op(p, '-') && one(ts[i - 2]) || op(n, '-') && one(ts[i + 2])) return true;
    return false;
  }

  function convert(ts) {                // tokens of one maths run -> LaTeX
    let i = 0;
    const hasInt = ts.some(t => t.k === 'w' && /^(i+nt|oint)$/.test(t.v)) || ts.some(t => t.v === '∫');
    const at = (v, o = 0) => ts[i + o] && ts[i + o].k === 'op' && ts[i + o].v === v;
    const glued = () => ts[i] && !ts[i].sp;
    const letters = w => w.length > 2 && !/^[a-z]{3}$|^[A-Z]+$/.test(w) ? `\\text{${w}}` : w.split('').join(' ');

    const L = { '(': '(', '[': '[', '{': '\\{' }, R = { ')': ')', ']': ']', '}': '\\}' };
    function group() {
      const o = ts[i++].v, inner = seq();
      if (ts[i] && ts[i].k === 'op' && CLOSE.has(ts[i].v)) return { l: `\\mathopen{}\\left${L[o]}${inner}\\right${R[ts[i++].v]}\\mathclose{}`, inner: inner || '\\square' };
      return { l: L[o] + inner, inner: inner || '\\square' };
    }
    function matrix() {                 // [[1,2],[3,4]]
      const save = i, rows = [];
      i++;
      while (at('[')) {
        i++; const cells = [seq(true)];
        while (at(',')) { i++; cells.push(seq(true)); }
        if (!at(']')) { i = save; return null; }
        i++; rows.push(cells.join(' & '));
        if (at(',')) i++;
      }
      if (!at(']')) { i = save; return null; }
      i++;
      return { l: `\\begin{bmatrix}${rows.join(' \\\\ ')}\\end{bmatrix}` };
    }
    function bars(v) {                  // |x| or ||x||
      let d = 0;
      for (let j = i + 1; j < ts.length; j++) {
        if (ts[j].k !== 'op') continue;
        if (OPEN.has(ts[j].v)) d++;
        else if (CLOSE.has(ts[j].v)) { if (--d < 0) return null; }
        else if (v === '|' && ts[j].v === '||' && !d && j > i + 1) { ts.splice(j, 1, { ...ts[j], v: '|' }, { ...ts[j], v: '|', sp: false }); j--; }
        else if (ts[j].v === v && !d && j > i + 1) {
          const sub = ts.slice(i + 1, j); i = j + 1;
          const b = v === '|' ? '|' : '\\|';
          return { l: `\\left${b}${convert(sub)}\\right${b}` };
        }
      }
      return null;
    }
    const arg = () => {                 // argument of sqrt, vec, ...
      if (!ts[i]) return '\\square';
      if (at('(') || at('{')) return group().inner;
      const f = factor(); return f.l;
    };
    function script(isE, sup) {
      if (!ts[i]) return '\\square';
      let s = '';
      while (at('-') || at('+') || at('+-')) s += OPS[ts[i++].v] + ' ';
      if (!ts[i]) return s + '\\square';
      if (at('(') || at('{')) s += group().inner;
      else if (at('*')) { i++; s += '*'; }
      else {
        const was = ts[i].k, w = ts[i].v;
        if (!sup && was === 'w' && !known(w) && w.length > 2) { i++; s += `\\text{${w}}`; }
        else s += primary().l;
        if (isE && was === 'num') while (glued() && (ts[i].k === 'w' || ts[i].k === 'sym')) s += ' ' + primary().l;
      }
      if (sup && (at('^') || at('**'))) { i++; s += `^{${script(false, true)}}`; }
      return s;
    }
    function scripts(l, isE) {
      let up = '', down = '', pr = '', tail = '';
      for (;;) {
        if (at('^') || at('**')) { i++; const s = script(isE, true); up += (up ? ' ' : '') + s; }
        else if (at('_')) { i++; down += script(false, false); }
        else if (at("'") && glued()) { i++; pr += '\\prime '; }
        else if (at('!') && glued()) { i++; tail += '!'; }
        else break;
      }
      const sup = pr + up;
      return l + (down ? `_{${down}}` : '') + (sup ? `^{${sup}}` : '') + tail;
    }
    function primary() {
      const t = ts[i];
      if (t.k === 'num') { i++; return { l: t.v.replace(/,/g, '{,}') }; }
      if (t.k === 'tex') { i++; return { l: t.v + ' ' }; }
      if (t.k === 'sym') {
        i++;
        if (t.v === '√') return { l: `\\sqrt{${arg()}}` };
        if (t.v === '∞') return { l: '\\infty ' };
        if ('⁰¹²³⁴⁵⁶⁷⁸⁹'.includes(t.v)) return { l: `^{${'⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(t.v)}}` };
        if (t.v === '°') return { l: '{}^{\\circ}' };
        if (/[∫∑∏]/.test(t.v)) return { l: { '∫': '\\int ', '∑': '\\sum ', '∏': '\\prod ' }[t.v], big: true };
        return { l: t.v, op: /[\u00b1\u00b7\u00d7\u00f7\u2190-\u21ff\u2208-\u220b\u2227-\u222a\u223c-\u22a5]/.test(t.v) };
      }
      if (t.k === 'op') {
        if (at('[') && at('[', 1)) { const m = matrix(); if (m) return m; }
        if (OPEN.has(t.v)) return group();
        if (t.v === '|' || t.v === '||') { const b = bars(t.v); if (b) return b; }
        i++; return { l: OPS[t.v], op: true };
      }
      const w = t.v; i++;
      if (w === 'sqrt') return { l: `\\sqrt{${arg()}}` };
      if (w === 'cbrt') return { l: `\\sqrt[3]{${arg()}}` };
      if (w === 'abs') return { l: `\\left|${arg()}\\right|` };
      if (w in ACCENT) return { l: `${ACCENT[w]}{${arg()}}` };
      if (w === 'partial') {
        if (ts[i] && ts[i].k === 'w' && ts[i].v.length === 1) return { l: '\\partial ' + ts[i++].v };
        let l = '\\partial ';
        if (at('^')) { l = scripts('\\partial'); if (ts[i] && ts[i].k === 'w' && ts[i].v.length === 1) l += ' ' + ts[i++].v; }
        return { l };
      }
      if (w === 'lim') {
        if (ts[i] && ts[i].k === 'w' && at('->', 1)) {
          const v = primary().l; i++;
          let to = ''; while (at('-') || at('+')) to += ts[i++].v;
          to += ts[i] ? primary().l : '\\square';
          if (glued() && (at('+') || at('-')) && (!ts[i + 1] || ts[i + 1].sp)) to += `^{${ts[i++].v}}`;
          return { l: `\\lim_{${v} \\to ${to}} `, big: true };
        }
        return { l: scripts('\\lim') + ' ', big: true };
      }
      if (w in BIG) return { l: scripts(BIG[w] + (w === 'sum' || w === 'prod' ? '' : '')) + ' ', big: true };
      if (FN.has(w) || OPNAME.has(w) || w === 'max' || w === 'min') {
        let l = FN.has(w) || w === 'max' || w === 'min' ? '\\' + w : `\\operatorname{${w}}`;
        if (w === 'log' && ts[i] && ts[i].k === 'num' && glued() && ts[i + 1] && (at('(', 1) || ts[i + 1].sp && ts[i + 1].k !== 'op')) l += `_{${ts[i++].v}}`;
        l = scripts(l);
        if (at('(') && glued()) return { l: l + group().l, fn: true };
        l += ' ';                       // "sin 2x", "ln |x|": take what follows as its argument
        const plainArg = () => ts[i] && (ts[i].k === 'num' || ts[i].k === 'sym' && !/[=<>±·×÷≤≥≠≈→∈]/.test(ts[i].v) || ts[i].k === 'w' && !FN.has(ts[i].v) && !OPNAME.has(ts[i].v) && !(ts[i].v in BIG) && !(ts[i].v in JOIN) && !isD(ts[i].v) && !/^(in|and|or|choose)$/.test(ts[i].v));
        if (plainArg() || at('|')) { l += factor().l; while (glued() && plainArg()) l += ' ' + factor().l; }
        return { l, fn: true };
      }
      if (GREEK.has(w)) return { l: '\\' + w + ' ' };
      if (w in ALWAYS) return { l: ALWAYS[w] + ' ' };
      if (w === 'and' || w === 'or') return { l: `\\text{ ${w} }`, op: true };
      if (w in JOIN) return { l: JOIN[w] + ' ', op: true };
      if (w === 'in') {
        if (ts[i] && /^[RNZQC]$/.test(ts[i].v)) { const l = `\\in ${scripts(`\\mathbb{${ts[i++].v}}`)}`; return { l, op: true }; }
        return { l: '\\in ', op: true };
      }
      if (UNITS.has(w) && ts[i - 2] && ts[i - 2].k === 'num') return { l: `\\,\\mathrm{${w}}` };
      if (isD(w)) return { l: (hasInt && !(ts[i - 2] && ts[i - 2].v === '/') && !at('/') ? '\\,' : '') + 'd' + (w.length > 2 ? '\\' : '') + w.slice(1) + ' ' };
      if (w.length === 1 && ts[i] && ts[i].k === 'num' && glued()) return { l: `${w}_{${ts[i++].v}}` };
      return { l: letters(w), e: w === 'e' };
    }
    function factor() {
      const start = ts[i], f = primary();
      if (f.op || f.big) return { ...f, sp: start.sp };
      const l = scripts(f.l, f.e);
      return { l, sp: start.sp, inner: l === f.l ? f.inner : undefined, w: start.k === 'w' && !f.fn, paren: f.inner !== undefined };
    }
    function denominator() {
      if (!ts[i]) return '\\square';
      let s = '';
      while (at('-') || at('+')) s += ts[i++].v;
      if (!ts[i] || ts[i].k === 'op' && CLOSE.has(ts[i].v)) return s + '\\square';
      const isNum = ts[i].k === 'num', f = factor(), all = [f];
      if (!isNum) while (glued() && (f.paren ? at('(') : ts[i].k === 'w' || ts[i].k === 'sym' && !/[°×÷±·]/.test(ts[i].v))) all.push(factor());
      return s + (all.length === 1 && f.inner !== undefined ? f.inner : all.map(x => x.l).join(' '));
    }
    function seq(cell) {
      const items = [];
      const take = () => {              // everything typed without a space before "/"
        const got = [];
        while (items.length && !items.at(-1).op && !items.at(-1).big) { const x = items.pop(); got.unshift(x); if (x.sp) break; }
        return got;
      };
      const join = a => a.length === 1 && a[0].inner !== undefined ? a[0].inner : a.map(x => x.l).join(' ');
      while (ts[i]) {
        const t = ts[i];
        if (t.k === 'op') {
          if (CLOSE.has(t.v)) break;
          if (cell && t.v === ',') break;
          if (t.v === '/') {
            i++; const n = take();
            items.push(n.length ? { l: `\\frac{${join(n)}}{${denominator()}}`, sp: n[0].sp } : { l: '/', op: true });
            continue;
          }
          if (t.v === '^' || t.v === '_' || t.v === '**') { items.push({ l: scripts('{}'), sp: t.sp }); continue; }
          if (t.v === "'") { i++; items.push({ l: '{}^{\\prime}', sp: false }); continue; }
        }
        if (t.k === 'w' && t.v === 'choose') { i++; const n = take(); items.push({ l: `\\binom{${join(n)}}{${denominator()}}`, sp: true }); continue; }
        items.push(factor());
      }
      return items.map(x => x.l).join(' ');
    }
    let out = seq();
    while (ts[i]) { out += ' ' + OPS[ts[i++].v]; out += ' ' + seq(); }
    return out.replace(/ +/g, ' ').trim();
  }

  function trim(run, afterText) {
    const match = () => {
      const st = [], bad = new Set();
      run.forEach((t, j) => { if (t.k !== 'op') return; if (OPEN.has(t.v)) st.push(j); else if (CLOSE.has(t.v)) { if (st.length) st.pop(); else bad.add(j); } });
      st.forEach(j => bad.add(j)); return bad;
    };
    for (;;) {
      if (!run.length) return run;
      const a = run[0], z = run.at(-1), bad = match();
      if (a.k === 'op' && (a.v === ',' || a.v === "'" || a.v === '!' || a.v === '/' || a.v === '-' && (run[1] && run[1].sp || !run[1]) || bad.has(0))) { run = run.slice(1); continue; }
      if (z.k === 'op' && (z.v === ',' || z.v === '-' && afterText || z.v === '%' && run.length < 3 || bad.has(run.length - 1) && (CLOSE.has(z.v) || afterText))) { run = run.slice(0, -1); continue; }
      return run;
    }
  }
  const worth = run => run.some(t => t.k === 'w' || t.k === 'sym' || t.k === 'tex') ||
    run.some(t => t.k === 'num') && run.some(t => t.k === 'op' && (JOINERS.has(t.v) || t.v === '-' || t.v === '!')) ||
    run.length > 4 && OPEN.has(run[0].v) && CLOSE.has(run.at(-1).v) && run.some(t => t.v === ',') ||
    run.length === 1 && run[0].k === 'op' && ARROWS.has(run[0].v);

  function auto(s) {
    const ts = tokens(s);
    const flags = ts.map((t, i) => t.k === 'w' ? isMath(ts, i) : t.k !== 'prose' && t.k !== 'brk');
    const out = []; let last = 0, i = 0;
    while (i < ts.length) {
      if (!flags[i]) { i++; continue; }
      let j = i; while (j < ts.length && flags[j]) j++;
      const run = trim(ts.slice(i, j), j < ts.length);
      if (run.length && worth(run)) {
        const a = run[0].s, b = run.at(-1).e;
        if (a > last) out.push({ t: 'text', v: s.slice(last, a) });
        out.push({ t: 'math', v: convert(run), src: s.slice(a, b) }); last = b;
      }
      i = j;
    }
    if (last < s.length) out.push({ t: 'text', v: s.slice(last) });
    return out;
  }
  const inside = s => {
    if (s.includes('\\')) return s;
    const ts = tokens(s).map(t => t.k === 'prose' ? { ...t, k: 'tex', v: `\\text{${t.v}}` } : t.k === 'brk' ? { ...t, k: 'tex', v: /[#$&%]/.test(t.v) ? '\\' + t.v : t.v } : t);
    return ts.length ? convert(ts) : '';
  };

  function parse(text) {
    const s = String(text || '').replace(/[\u2018\u2019]/g, "'").replace(/[\u2013\u2212]/g, '-').replace(/\u2026/g, '...');
    const lines = [[]];
    const put = seg => lines.at(-1).push(seg);
    const plain = str => str.split('\n').forEach((l, k) => { if (k) lines.push([]); auto(l).forEach(put); });
    const re = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|(\\begin\{(\w+\*?)\}[\s\S]+?\\end\{\5\})|\$(?!\s)([^$\n]+?)\$(?!\d)/g;
    let last = 0, m;
    while ((m = re.exec(s))) {
      if (m.index > last) plain(s.slice(last, m.index));
      const src = m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[6];
      put({ t: 'math', v: m[4] ? src : inside(src), src: m[0], display: !!(m[1] || m[2] || m[4]) });
      last = re.lastIndex;
    }
    if (last < s.length) plain(s.slice(last));
    for (const l of lines) {
      const real = l.filter(x => x.t === 'math' || x.v.trim());
      if (real.length === 1 && real[0].t === 'math') real[0].display = true;
    }
    return lines;
  }

  function render(el, text) {
    el.textContent = '';
    for (const line of parse(text)) {
      const d = document.createElement('div'); d.className = 'ln';
      for (const x of line) {
        const n = document.createElement('span');
        if (x.t === 'math' && root.katex) {
          try { root.katex.render(x.v, n, { displayMode: !!x.display, throwOnError: true, strict: 'ignore', trust: false, maxExpand: 200, maxSize: 20 }); }
          catch { n.textContent = x.src; }
        } else n.textContent = x.t === 'math' ? x.src : x.v;
        d.append(n);
      }
      el.append(d);
    }
  }
  /* Everything becomes text nodes or KaTeX output, never HTML from the reply. */
  function rich(el, text) {
    el.textContent = '';
    const tex = [], H = '\uE000', E = '\uE001';
    const s = String(text).replace(/[\uE000\uE001]/g, '').replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?!\s)((?:\\.|[^$\\\n])+?)(?<!\s)\$(?!\d)/g, (raw, a, b, c, d) => {
      tex.push({ raw, v: a ?? b ?? c ?? d, display: a != null || b != null });
      const mark = H + (tex.length - 1) + E;
      return a != null || b != null ? `\n${mark}\n` : mark;
    });
    const drawTex = i => {
      const n = document.createElement('span'), t = tex[i];
      try { root.katex.render(t.v.trim(), n, { displayMode: t.display, throwOnError: true, strict: 'ignore', trust: false, maxExpand: 200, maxSize: 20 }); }
      catch { n.textContent = t.raw; }
      return n;
    };
    const inline = (to, str) => {
      const re = /\uE000(\d+)\uE001|\*\*(.+?)\*\*|`([^`]+)`|\*(?!\s)([^*\n]+?)(?<!\s)\*/g; let last = 0, m;
      while ((m = re.exec(str))) {
        if (m.index > last) to.append(str.slice(last, m.index));
        if (m[1] != null) to.append(drawTex(+m[1]));
        else {
          const n = document.createElement(m[2] != null ? 'strong' : m[3] != null ? 'code' : 'em');
          if (m[3] != null) n.textContent = m[3]; else inline(n, m[2] ?? m[4]);
          to.append(n);
        }
        last = re.lastIndex;
      }
      if (last < str.length) to.append(str.slice(last));
    };
    let list = null, item = null;
    for (const line of s.split('\n')) {
      if (!line.trim()) continue;
      const li = /^\s*(?:([-*\u2022])|(\d+)[.)])\s+(.*)$/.exec(line), only = /^\uE000(\d+)\uE001$/.exec(line.trim());
      if (li) {
        const tag = li[1] ? 'ul' : 'ol';
        if (!list || list.localName !== tag) { list = document.createElement(tag); if (li[2]) list.start = +li[2]; el.append(list); }
        item = document.createElement('li'); inline(item, li[3]); list.append(item); continue;
      }
      const p = document.createElement('p');
      if (only && tex[only[1]].display) { p.className = 'eq'; (item && list ? item : el).append(p); inline(p, line.trim()); continue; }
      const h = /^#{1,6}\s+(.*)$/.exec(line);
      if (h) { const b = document.createElement('strong'); inline(b, h[1]); p.append(b); } else inline(p, line.trim());
      if (item && /^\s{2,}/.test(line)) item.append(p); else { list = item = null; el.append(p); }
    }
  }
  root.MathText = { parse, render, rich };
})(typeof window === 'undefined' ? globalThis : window);
