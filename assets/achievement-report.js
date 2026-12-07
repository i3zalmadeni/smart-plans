/* ===== تقارير الإنجاز: «تقرير إنجاز الخطة» و«تقرير إنجاز الخطة الشاملة» =====
 * - تُعرض داخل نافذة التقارير نفسها (النموذجان السابع والثامن في semester-report.js).
 * - صفحة A4 طولية مستقلة لكل برنامج: اسمه ومنفذه وصور تنفيذه وتفاصيله، وفي أسفلها باركود (QR)
 *   يفتح صفحة البرنامج في الموقع (#p-<رقم>).
 * - تقرأ البيانات حيّة من الموقع (P وPL وEX)، ولا تعتمد إلا التقارير المعتمدة (approved_at).
 * - تظهر حسب الصلاحيات: صاحب صلاحية الإضافة/التعديل أو مدير النواة ومنسق الخطط يرى كل الخطط،
 *   ومنسق الخطة يرى خططه، والمنفذ يرى برامجه فقط، وغيرهم لا يرون شيئًا.
 */
(function () {
  'use strict';
  var MODELS = { 7: 'plan', 8: 'all' };
  var esc = function (v) { return v == null ? '' : String(v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var has = function (v) { return v != null && String(v).trim() !== ''; };
  var clip = function (s, n) { s = String(s == null ? '' : s).trim().replace(/[ \t]+/g, ' '); return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s; };
  var dmyFull = function (d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : ''; };
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  var longDate = function (d) { return d ? (+d.slice(8, 10)) + ' ' + MONTHS[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4) : ''; };
  var today = function () { var n = new Date(); return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0'); };
  var TERM_NAMES = { 1: 'الفصل الدراسي الأول', 2: 'الفصل الدراسي الثاني', 3: 'الفصل الدراسي الثالث' };
  var imgSrc = function (a) { try { return typeof imgUrl === 'function' ? imgUrl(a) : (a.url || ''); } catch (e) { return a.url || ''; } };
  var planCol = function (id) { var i = typeof PC === 'function' ? PC(id) : 0; return 'var(--c' + i + 'f,#1f7a6c)'; };
  var ownerName = function (p) { var n = String(p.owner_name || '').trim(); return !n || /^[—\-–]+$/.test(n) ? 'غير محدد' : n; };
  var avatar = function (n, px) { return n === 'غير محدد' ? '<span class="ac-ini">—</span>' : (window.CD_avatar ? window.CD_avatar(n, px) : '<span class="ac-ini">' + esc(String(n).charAt(0)) + '</span>'); };

  /* ---------- الصلاحيات ---------- */
  function scope() {
    var sp = window.SP || {}, a = sp.access || {}, can = function (k) { try { return !!(sp.can && sp.can(k)); } catch (e) { return false; } };
    var sid = a.staff_id || null;
    if (a.admin || a.coordinator || can('add') || can('edit')) return { kind: 'full', label: 'كل الخطط' };
    if (sid) {
      var mine = PL.filter(function (x) { return x.owner_staff_id === sid; }).map(function (x) { return String(x.id); });
      if (mine.length) return { kind: 'coord', plans: mine, label: 'خطط المنسق' };
      return { kind: 'exec', sid: sid, label: 'برامجك' };
    }
    return { kind: 'none', label: '' };
  }
  function allowed(sc, p) {
    if (sc.kind === 'full') return true;
    if (sc.kind === 'coord') return sc.plans.indexOf(String(p.plan_id)) >= 0;
    if (sc.kind === 'exec') return p.owner_staff_id === sc.sid;
    return false;
  }

  /* ---------- البيانات ---------- */
  function approvedExecs(p) {
    return (typeof EX !== 'undefined' ? EX : []).filter(function (e) { return e.programId === p.id && e.approved_at; })
      .sort(function (a, b) { return (a.date || '').localeCompare(b.date || ''); });
  }
  function collect(term, planIds, onlyDone) {
    var sc = scope();
    var plans = PL.filter(function (x) { return x && x.id != null && (!planIds || planIds.indexOf(String(x.id)) >= 0); });
    var out = [];
    plans.forEach(function (pl) {
      var progs = P.filter(function (p) {
        return String(p.plan_id) === String(pl.id) && p.status !== 'ملغي' && allowed(sc, p) && (!p.term || +p.term === +term);
      }).map(function (p) {
        var ex = approvedExecs(p);
        return { p: p, ex: ex, done: ex.length > 0, owner: ownerName(p) };
      });
      var total = progs.length, doneN = progs.filter(function (x) { return x.done; }).length;
      var list = onlyDone ? progs.filter(function (x) { return x.done; }) : progs;
      list.sort(function (a, b) { return String(a.p.planned_date || '9999').localeCompare(String(b.p.planned_date || '9999')) || String(a.p.code || '').localeCompare(String(b.p.code || '')); });
      if (total) out.push({ pl: pl, all: progs, list: list, total: total, doneN: doneN, pct: total ? Math.round(doneN / total * 100) : 0, col: planCol(pl.id) });
    });
    return { sc: sc, plans: out };
  }
  function qrFor(p) {
    var url = location.href.split('#')[0] + '#p-' + p.id;
    try { return { url: url, svg: window.SPQR ? window.SPQR.svg(url, { ecl: 'M', border: 1 }) : '' }; } catch (e) { return { url: url, svg: '' }; }
  }
  function progState(p) {
    try { if (typeof stat === 'function') return stat(p); } catch (e) { /* ignore */ }
    return window.CD_DS ? window.CD_DS(p) : p.status;
  }

  /* ---------- اللبنات المشتركة ---------- */
  function head(sub) {
    return '<header class="ac-hd"><div class="ac-moe"><b>وزارة التعليم</b><small>Ministry of Education</small></div>' +
      '<div class="ac-sub">' + (sub ? esc(sub) : '') + '</div>' +
      '<div class="ac-sch"><b>متوسطة لبيد بن ربيعة</b><small>العام الدراسي 1448هـ</small></div></header>';
  }
  function tile(n, l, c) { return '<div class="ac-tl' + (c ? ' ' + c : '') + '"><b>' + n + '</b><span>' + l + '</span></div>'; }
  function ring(pct) {
    return '<svg class="ac-ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.9" fill="none" stroke="#dfe9e7" stroke-width="3.6"/>' +
      '<circle cx="18" cy="18" r="15.9" fill="none" stroke="#1f7a6c" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="' + pct + ' 100" transform="rotate(-90 18 18)" pathLength="100"/>' +
      '<text x="18" y="21" text-anchor="middle" font-size="8" font-weight="800" fill="#14263a">' + pct + '%</text></svg>';
  }
  function tag(it) {
    var s = it.done ? 'منفذ' : progState(it.p);
    var cls = it.done ? 'ok' : s === 'قيد التنفيذ' ? 'now' : s === 'متعثر' ? 'late' : 'new';
    return '<em class="ac-tg ' + cls + '">' + esc(s === 'مكتمل' && !it.done ? 'بانتظار الاعتماد' : s) + '</em>';
  }

  /* ---------- غلاف الخطة / الغلاف الشامل ---------- */
  function coverPage(o) {
    return '<div class="ac-cover" style="--pc:' + o.col + '"><div class="ac-cv-art" aria-hidden="true"><i></i><i></i><i></i></div>' +
      '<div class="ac-cv-tx"><div class="ac-cv-top"><b>وزارة التعليم</b><span>متوسطة لبيد بن ربيعة</span><small>إدارة التعليم · الخطط الذكية</small></div>' +
      '<div class="ac-cv-mid"><span class="ac-chip">' + esc(o.kicker) + '</span><h1>' + esc(o.title) + '</h1><p>' + esc(o.sub) + '</p>' + (o.who ? '<div class="ac-who">' + o.who + '</div>' : '') + '</div>' +
      '<div class="ac-cv-bt"><div><small>إجمالي البرامج</small><b>' + o.total + '</b></div><div><small>المنفذة</small><b>' + o.doneN + '</b></div><div><small>نسبة الإنجاز</small><b>' + o.pct + '%</b></div><div><small>تاريخ الإصدار</small><b>' + longDate(today()) + '</b></div></div></div></div>';
  }

  /* ---------- فهرس برامج الخطة (جدول) ---------- */
  var ROWS = 17;
  function indexPages(o) {
    var out = [], n = Math.max(1, Math.ceil(o.list.length / ROWS));
    for (var k = 0; k < n; k++) {
      var rows = o.list.slice(k * ROWS, (k + 1) * ROWS);
      var body = rows.map(function (it, i) {
        var last = it.ex[it.ex.length - 1];
        return '<tr><td class="ac-n">' + (k * ROWS + i + 1) + '</td><td class="ac-pn">' + esc(it.p.name) + '</td><td>' +
          '<span class="ac-av sm">' + avatar(it.owner, 36) + '</span>' + esc(it.owner) + '</td><td class="ac-dt">' + (last && last.date ? dmyFull(last.date) : esc(it.p.planned_range || '—')) + '</td><td>' + tag(it) + '</td></tr>';
      }).join('');
      out.push({
        kind: 'index', plan: o.pl.name,
        html: head('فهرس برامج الخطة') + '<div class="ac-body"><div class="ac-ph" style="--pc:' + o.col + '"><div><small>الخطة</small><h2>' + esc(o.pl.name) + '</h2></div>' +
          '<div class="ac-ps">' + ring(o.pct) + '<div class="ac-pt">' + tile(o.total, 'برنامجًا') + tile(o.doneN, 'منفذة', 'ok') + tile(o.total - o.doneN, 'غير منفذة', 'wr') + '</div></div></div>' +
          '<table class="ac-t"><colgroup><col class="a"><col><col class="c"><col class="d"><col class="e"></colgroup><thead><tr><th>#</th><th>البرنامج</th><th>المنفذ</th><th>التاريخ</th><th>الحالة</th></tr></thead><tbody>' +
          (body || '<tr><td colspan="5" class="ac-em">لا توجد برامج مطابقة.</td></tr>') + '</tbody></table>' +
          (n > 1 ? '<p class="ac-note">الفهرس ' + (k + 1) + ' من ' + n + '</p>' : '') + '</div>'
      });
    }
    return out;
  }

  /* ---------- صفحة البرنامج (A4 مستقلة) ---------- */
  function programPage(it, o) {
    var p = it.p, ex = it.ex, last = ex[ex.length - 1] || {}, imgs = [];
    ex.slice().reverse().forEach(function (e) { (e.images || []).forEach(function (a) { imgs.push(a); }); });
    var hero = imgs[0], rest = imgs.slice(1, 7), more = imgs.length - 1 - rest.length;
    var dates = ex.map(function (e) { return dmyFull(e.date); }).filter(Boolean);
    var role = window.CD_role ? window.CD_role(it.owner) : '';
    var exName = (last.executor && String(last.executor).trim()) || it.owner;
    var goal = p.goal || p.standard_goal, ch = [last.challenges, last.corrective].filter(has).join('\n— ');
    var q = qrFor(p);
    var cell = function (k, v) { return has(v) ? '<div class="ac-kv"><small>' + k + '</small><b>' + esc(clip(v, 70)) + '</b></div>' : ''; };
    var box = function (t, v, cls, n) { return has(v) ? '<div class="ac-bx ' + (cls || '') + '"><h4>' + t + '</h4><p>' + esc(clip(v, n)) + '</p></div>' : ''; };
    var ben = has(last.beneficiaries) ? (isNaN(Number(last.beneficiaries)) ? String(last.beneficiaries) : Number(last.beneficiaries).toLocaleString('ar-SA-u-nu-latn')) : '';
    var html = head('تقرير إنجاز برنامج') +
      '<div class="ac-body" style="--pc:' + o.col + '">' +
      '<div class="ac-ttl"><span class="ac-chip">' + esc(o.pl.name) + '</span><h1>' + esc(p.name) + '</h1>' +
      '<div class="ac-meta">' + (p.code ? '<span>الرمز <b dir="ltr">' + esc(p.code) + '</b></span>' : '') + (p.domain ? '<span>المجال <b>' + esc(p.domain) + '</b></span>' : '') +
      (p.beneficiary ? '<span>الفئة المستفيدة <b>' + esc(p.beneficiary) + '</b></span>' : '') + (it.done ? tag(it) : tag(it)) + '</div></div>' +
      '<div class="ac-hero"><div class="ac-ph1">' + (hero ? '<img src="' + esc(imgSrc(hero)) + '" alt="" loading="eager">' + (has(hero.caption) ? '<span class="ac-cap">' + esc(clip(hero.caption, 50)) + '</span>' : '') : '<div class="ac-noimg">' + (it.done ? 'لم تُرفق صور للتنفيذ' : 'لم يُنفَّذ البرنامج بعد') + '</div>') + '</div>' +
      '<div class="ac-side"><div class="ac-who2"><span class="ac-av">' + avatar(it.owner, 60) + '</span><div><small>منفذ البرنامج</small><b>' + esc(exName) + '</b>' + (role ? '<em>' + esc(role) + '</em>' : '') + '</div></div>' +
      '<div class="ac-kvs">' + (it.done ? cell(dates.length > 1 ? 'تواريخ التنفيذ' : 'تاريخ التنفيذ', dates.join(' • ')) : cell('الموعد المخطط', p.planned_range || p.planned_text)) +
      cell('المكان', last.location || p.location) + cell('الوقت / المدة', last.time) + (has(ben) ? '<div class="ac-kv big"><small>المستفيدون</small><b>' + esc(ben) + '</b></div>' : '') + cell('المشاركون والمساندون', last.participants) + '</div></div></div>' +
      (has(goal) || has(p.indicator) ? '<div class="ac-two">' + box('الهدف', goal, '', 230) + box('مؤشر التنفيذ', p.indicator, '', 160) + '</div>' : '') +
      (has(last.description) ? box('ما تم تنفيذه', last.description, 'wide', 620) : '') +
      (has(last.outputs) || has(ch) ? '<div class="ac-two">' + box('النتائج والمخرجات', last.outputs, 'ok', 330) + box('التحديات والإجراءات التصحيحية', ch, 'wa', 300) + '</div>' : '') +
      (rest.length ? '<div class="ac-gal n' + rest.length + '">' + rest.map(function (a) { return '<figure><img src="' + esc(imgSrc(a)) + '" alt="" loading="eager"></figure>'; }).join('') + '</div>' + (more > 0 ? '<p class="ac-note">و' + more + ' صور أخرى محفوظة في صفحة البرنامج.</p>' : '') : '') +
      '<div class="ac-fin"><div class="ac-qr">' + (q.svg ? q.svg : '') + '</div><div class="ac-qt"><b>صفحة البرنامج في الموقع</b><span>امسح الباركود للانتقال إلى صفحة البرنامج وتقرير تنفيذه كاملًا.</span><code dir="ltr">' + esc(q.url.replace(/^https?:\/\//, '')) + '</code></div>' +
      '<div class="ac-sg"><small>اعتماد التقرير</small><i></i><span>' + (ex.length && last.approved_at ? 'معتمد بتاريخ ' + dmyFull(String(last.approved_at).slice(0, 10)) : 'غير معتمد') + '</span></div></div></div>';
    return { kind: 'prog', plan: o.pl.name, html: html };
  }

  /* ---------- ملخص الخطة الشاملة ---------- */
  function summaryPages(d, termName) {
    var tot = 0, dn = 0, ex = {};
    d.plans.forEach(function (o) { tot += o.total; dn += o.doneN; o.all.forEach(function (it) { var k = it.owner; ex[k] = ex[k] || { n: k, t: 0, d: 0 }; ex[k].t++; if (it.done) ex[k].d++; }); });
    var pct = tot ? Math.round(dn / tot * 100) : 0;
    var plRows = d.plans.map(function (o, i) {
      return '<tr><td class="ac-n">' + (i + 1) + '</td><td class="ac-pn"><i class="ac-dot" style="background:' + o.col + '"></i>' + esc(o.pl.name) + '</td><td class="ac-c">' + o.total + '</td><td class="ac-c">' + o.doneN + '</td>' +
        '<td><span class="ac-pb"><i style="width:' + o.pct + '%"></i></span><small>' + o.pct + '%</small></td></tr>';
    }).join('');
    var list = Object.keys(ex).map(function (k) { return ex[k]; }).sort(function (a, b) { return b.d - a.d || b.t - a.t || a.n.localeCompare(b.n); });
    var out = [{
      kind: 'sum', plan: '',
      html: head('الملخص التنفيذي') + '<div class="ac-body"><div class="ac-sect"><h2>ملخص الإنجاز — ' + esc(termName) + '</h2></div>' +
        '<div class="ac-ps big">' + ring(pct) + '<div class="ac-pt">' + tile(d.plans.length, 'خطط') + tile(tot, 'برنامجًا') + tile(dn, 'منفذة', 'ok') + tile(tot - dn, 'غير منفذة', 'wr') + '</div></div>' +
        '<h3 class="ac-h3">الإنجاز حسب الخطة</h3><table class="ac-t"><colgroup><col class="a"><col><col class="e"><col class="e"><col class="f"></colgroup><thead><tr><th>#</th><th>الخطة</th><th>البرامج</th><th>المنفذة</th><th>نسبة الإنجاز</th></tr></thead><tbody>' + plRows + '</tbody></table>' +
        '<p class="ac-note">تُحتسب البرامج المنفذة من التقارير المعتمدة فقط؛ ولا تدخل التقارير المرسلة التي لم تعتمد بعد.</p></div>'
    }];
    var ER = 22;
    for (var k = 0; k < list.length || k === 0; k += ER) {
      var part = list.slice(k, k + ER);
      out.push({
        kind: 'sum', plan: '',
        html: head('إحصائيات المنفذين') + '<div class="ac-body"><div class="ac-sect"><h2>إحصائيات المنفذين (' + list.length + ')</h2></div><table class="ac-t"><colgroup><col class="a"><col><col class="e"><col class="e"><col class="f"></colgroup><thead><tr><th>#</th><th>المنفذ</th><th>البرامج</th><th>المنفذة</th><th>الإنجاز</th></tr></thead><tbody>' +
          (part.map(function (e, i) { var pc = e.t ? Math.round(e.d / e.t * 100) : 0; return '<tr><td class="ac-n">' + (k + i + 1) + '</td><td><span class="ac-av sm">' + avatar(e.n, 36) + '</span>' + esc(e.n) + '</td><td class="ac-c">' + e.t + '</td><td class="ac-c">' + e.d + '</td><td><span class="ac-pb"><i style="width:' + pc + '%"></i></span><small>' + pc + '%</small></td></tr>'; }).join('') || '<tr><td colspan="5" class="ac-em">لا يوجد منفذون.</td></tr>') + '</tbody></table></div>'
      });
      if (!list.length) break;
    }
    return { pages: out, tot: tot, dn: dn, pct: pct };
  }

  /* ---------- نقطة الدخول: يبني صفحات النموذج 7 (خطة/خطط مختارة) أو 8 (الشاملة) ---------- */
  function html(model, term, planIds, onlyDone) {
    var mode = MODELS[model];
    if (!mode) return '';
    var d = collect(term, mode === 'plan' ? planIds : null, onlyDone);
    var termName = TERM_NAMES[term] || '';
    if (d.sc.kind === 'none') return '<div class="sr-empty">هذا التقرير متاح بعد تسجيل الدخول لمن لديه صلاحية على الخطط أو برامج مسندة إليه.</div>';
    if (!d.plans.length) return '<div class="sr-empty">لا توجد خطط أو برامج مطابقة لصلاحياتك واختيارك في ' + esc(termName) + '.</div>';
    var pages = [], cover;
    if (mode === 'all') {
      var sm = summaryPages(d, termName), who = d.sc.kind === 'full' ? '' : '<span>نطاق التقرير: ' + esc(d.sc.label) + '</span>';
      pages.push({ kind: 'cover', html: coverPage({ kicker: 'تقرير إنجاز الخطة الشاملة', title: 'تقرير إنجاز الخطة الشاملة', sub: termName + ' · العام الدراسي 1448هـ', col: '#1f7a6c', total: sm.tot, doneN: sm.dn, pct: sm.pct, who: who }) });
      sm.pages.forEach(function (x) { pages.push(x); });
      d.plans.forEach(function (o) { if (!o.list.length) return; indexPages(o).forEach(function (x) { pages.push(x); }); o.list.forEach(function (it) { pages.push(programPage(it, o)); }); });
    } else {
      d.plans.forEach(function (o) {
        var coord = String(o.pl.owner || '').trim();
        var who = coord ? '<span class="ac-av">' + avatar(coord, 60) + '</span><div><small>منسق الخطة</small><b>' + esc(coord) + '</b></div>' : '';
        pages.push({ kind: 'cover', html: coverPage({ kicker: 'تقرير إنجاز الخطة', title: o.pl.name, sub: termName + ' · العام الدراسي 1448هـ', col: o.col, total: o.total, doneN: o.doneN, pct: o.pct, who: who }) });
        indexPages(o).forEach(function (x) { pages.push(x); });
        o.list.forEach(function (it) { pages.push(programPage(it, o)); });
      });
    }
    var N = pages.length, t = longDate(today());
    return pages.map(function (pg, k) {
      var cv = pg.kind === 'cover';
      return '<section class="sr-pg ac-pg' + (cv ? ' ac-cv-pg' : '') + '"' + (pg.kind === 'prog' ? ' data-prog="1"' : '') + '>' + pg.html +
        (cv ? '' : '<footer class="ac-ft"><span>' + esc(pg.plan ? pg.plan + ' · ' : '') + 'الخطط الذكية · ' + t + '</span><span>صفحة ' + (k + 1) + ' من ' + N + '</span></footer>') + '</section>';
    }).join('');
  }

  /* ---------- التنسيق: صفحة A4 طولية ---------- */
  var CSS = '' +
    '@page ach{size:A4 portrait;margin:0}' +
    '.sr-pg.ac-pg{width:210mm;height:297mm;padding:0;page:ach;font-size:10pt;position:relative;overflow:hidden;display:flex;flex-direction:column;color:#14263a}' +
    '.ac-hd{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:4mm;padding:6mm 10mm 3mm;border-bottom:.7mm solid #0f8a94;margin:0 0 3mm}' +
    '.ac-moe,.ac-sch{display:flex;flex-direction:column;line-height:1.3}.ac-moe b,.ac-sch b{font-size:10.5pt}.ac-moe small,.ac-sch small{font-size:7pt;color:#6b7f90}.ac-sch{align-items:flex-end;text-align:left}' +
    '.ac-sub{font-weight:800;color:#0f3d44;font-size:11pt;text-align:center}' +
    '.ac-body{flex:1;min-height:0;display:flex;flex-direction:column;gap:3mm;padding:0 10mm}.ac-body>*{flex-shrink:0}' +
    '.ac-ft{margin-top:auto;display:flex;justify-content:space-between;padding:2mm 10mm 4mm;font-size:7.5pt;color:#6b7f90;border-top:.25mm solid #d4dde4}' +
    '.ac-chip{display:inline-block;background:var(--pc,#1f7a6c);color:#fff;font-weight:800;font-size:9.5pt;padding:1mm 4mm;border-radius:5mm}' +
    '.ac-ttl{text-align:center}.ac-ttl h1{margin:2mm 0 1.6mm;font-size:19pt;line-height:1.3;color:#14263a}' +
    '.ac-meta{display:flex;flex-wrap:wrap;gap:1.2mm 4mm;justify-content:center;font-size:8.6pt;color:#4b6073;align-items:center}.ac-meta b{color:#14263a}' +
    '.ac-hero{display:grid;grid-template-columns:1.25fr 1fr;gap:4mm;flex:1 1 auto!important;max-height:128mm}' +
    '.ac-ph1{position:relative;border-radius:3mm;overflow:hidden;min-height:62mm;background:linear-gradient(135deg,#0f8a94,#0d2b45)}.ac-ph1 img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}' +
    '.ac-cap{position:absolute;bottom:2mm;right:2mm;background:rgba(13,43,69,.82);color:#fff;font-size:7.6pt;font-weight:700;padding:.6mm 3mm;border-radius:4mm}' +
    '.ac-noimg{position:absolute;inset:0;display:grid;place-items:center;color:#fff;font-weight:800;font-size:11pt;opacity:.9}' +
    '.ac-side{display:flex;flex-direction:column;gap:2.4mm}.ac-who2{display:flex;align-items:center;gap:3mm;border:.3mm solid #cdd9d6;border-top:1mm solid var(--pc,#1f7a6c);border-radius:2.5mm;padding:2.2mm 3mm;background:#fbfdfd}' +
    '.ac-who2 small,.ac-who small{display:block;font-size:7.6pt;color:#6b7f90;font-weight:700}.ac-who2 b,.ac-who b{display:block;font-size:11pt;color:#14263a;line-height:1.3}.ac-who2 em{font-style:normal;font-size:7.8pt;color:#4b6073}' +
    '.ac-av{width:15mm;height:15mm;border-radius:50%;overflow:hidden;flex:none;background:#e3f1ef;border:.5mm solid var(--pc,#1f7a6c);display:flex;align-items:center;justify-content:center}.ac-av.sm{width:6.5mm;height:6.5mm;border-width:.3mm;display:inline-flex;vertical-align:middle;margin-inline-end:1.6mm}' +
    '.ac-av img{width:100%!important;height:100%!important;object-fit:cover;border-radius:0!important;display:block}.ac-ini,.ac-av>span{font-size:13pt;font-weight:800;color:#1f6f63;display:flex;align-items:center;justify-content:center;width:100%;height:100%}' +
    '.ac-kvs{display:grid;grid-template-columns:1fr 1fr;gap:2mm}.ac-kv{border:.25mm solid #d6e6ea;border-radius:2mm;padding:1.4mm 2.4mm;background:#fff;line-height:1.4}.ac-kv small{display:block;font-size:7.2pt;color:#71859a;font-weight:700}.ac-kv b{display:block;font-size:8.8pt;color:#0d2b45}' +
    '.ac-kv:first-child{grid-column:1/-1}.ac-kv.big b{font-size:15pt;color:#8f1d1d;line-height:1.1}' +
    '.ac-two{display:grid;grid-template-columns:1fr 1fr;gap:3mm}' +
    '.ac-bx{border:.3mm solid #d6e6ea;border-radius:2.5mm;padding:2.4mm 3.2mm;background:#fff;break-inside:avoid}.ac-bx h4{margin:0 0 1mm;font-size:9.6pt;color:#0d2b45}.ac-bx p{margin:0;white-space:pre-wrap;font-size:8.8pt;line-height:1.7;color:#24425a}' +
    '.ac-bx.ok{border-top:1mm solid #1f7a50}.ac-bx.wa{border-top:1mm solid #c88a12}.ac-bx.wide p{display:-webkit-box;-webkit-line-clamp:7;-webkit-box-orient:vertical;overflow:hidden}' +
    '.ac-two .ac-bx p{display:-webkit-box;-webkit-line-clamp:6;-webkit-box-orient:vertical;overflow:hidden}' +
    '.ac-gal{display:grid;grid-template-columns:repeat(3,1fr);gap:2.4mm;grid-auto-rows:34mm}.ac-gal.n1,.ac-gal.n2,.ac-gal.n3{grid-auto-rows:42mm}' +
    '.ac-gal figure{margin:0;border-radius:2mm;overflow:hidden;background:#e8eef1;position:relative;min-height:0}.ac-gal img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}' +
    '.ac-fin{display:grid;grid-template-columns:auto 1fr auto;gap:4mm;align-items:center;border-top:.3mm dashed #b9c7d1;padding-top:3mm;margin-top:auto}' +
    '.ac-qr{width:26mm;height:26mm;border:.3mm solid #cdd9d6;border-radius:2mm;padding:1mm;background:#fff}.ac-qr svg{width:100%;height:100%;display:block}' +
    '.ac-qt{display:flex;flex-direction:column;gap:.8mm;min-width:0}.ac-qt b{font-size:10pt;color:#0d2b45}.ac-qt span{font-size:8pt;color:#4b6073}.ac-qt code{font-size:6.8pt;color:#6b7f90;overflow-wrap:anywhere;text-align:left}' +
    '.ac-sg{width:48mm;text-align:center}.ac-sg small{display:block;font-size:7.6pt;color:#6b7f90;font-weight:700}.ac-sg i{display:block;margin:6mm 4mm 1mm;border-top:.4mm dotted #9fb4bf}.ac-sg span{font-size:7.4pt;color:#4b6073}' +
    '.ac-note{margin:0;font-size:8pt;color:#6b7f90;text-align:center}' +
    '.ac-tg{font-style:normal;font-size:7.4pt;border-radius:1.2mm;padding:.3mm 2mm;color:#fff;white-space:nowrap;display:inline-block;background:#8aa3a0}.ac-tg.ok{background:#1f7a6c}.ac-tg.now{background:#2b6fa8}.ac-tg.late{background:#b8434f}.ac-tg.new{background:#8aa3a0}' +
    '.ac-sect h2{margin:0;font-size:16pt;color:#0f3d44;border-inline-start:2mm solid #0f8a94;padding-inline-start:3mm}.ac-h3{margin:2mm 0 0;font-size:11.5pt;color:#1f6f63}' +
    '.ac-ph{display:flex;justify-content:space-between;align-items:center;gap:4mm;background:#eeeeee;border-radius:3mm;border-inline-start:6mm solid var(--pc,#1f7a6c);padding:3mm 5mm}.ac-ph small{font-size:8pt;color:#6b7f90;font-weight:700}.ac-ph h2{margin:0;font-size:15pt;color:#14263a;line-height:1.3}' +
    '.ac-ps{display:flex;align-items:center;gap:4mm}.ac-ps.big{justify-content:center;padding:2mm 0}.ac-ring{width:26mm;height:26mm;flex:none}.ac-ps.big .ac-ring{width:40mm;height:40mm}.ac-pt{display:flex;gap:2.4mm}' +
    '.ac-tl{min-width:17mm;background:#fff;border:.25mm solid #cdd9d6;border-top:1mm solid #8aa3a0;border-radius:2mm;text-align:center;padding:1.4mm 2mm}.ac-tl b{display:block;font-size:15pt;line-height:1.1}.ac-tl span{font-size:7.4pt;color:#4b6073}.ac-tl.ok{border-top-color:#1f7a6c}.ac-tl.ok b{color:#1f7a6c}.ac-tl.wr{border-top-color:#c27a10}.ac-tl.wr b{color:#b36b05}' +
    '.ac-t{width:100%;border-collapse:collapse;table-layout:fixed;font-size:9pt}.ac-t col.a{width:9mm}.ac-t col.c{width:52mm}.ac-t col.d{width:26mm}.ac-t col.e{width:24mm}.ac-t col.f{width:46mm}' +
    '.ac-t th{background:#1f7a6c;color:#fff;padding:1.6mm 2mm;font-size:8.6pt;text-align:right}.ac-t td{border:.2mm solid #d4dfdd;padding:1.5mm 2mm;vertical-align:middle;line-height:1.35;overflow-wrap:anywhere}.ac-t tr:nth-child(even) td{background:#f7faf9}' +
    '.ac-n{text-align:center;color:#6b7f90;padding-inline:0!important}.ac-pn{font-weight:700;color:#14263a}.ac-dt{direction:ltr;text-align:right;font-size:8pt;color:#4b6073}.ac-c{text-align:center;font-weight:700}.ac-em{text-align:center;color:#8aa3a0;padding:5mm!important}' +
    '.ac-dot{display:inline-block;width:2.4mm;height:2.4mm;border-radius:50%;margin-inline-end:1.6mm;vertical-align:middle}' +
    '.ac-pb{display:inline-block;width:26mm;height:2.4mm;background:#dfe9e7;border-radius:2mm;vertical-align:middle;overflow:hidden;margin-inline-end:2mm}.ac-pb i{display:block;height:100%;background:#1f7a6c}.ac-t small{font-size:7.6pt;color:#4b6073}' +
    '.sr-pg.ac-cv-pg{padding:0}.ac-cover{position:relative;display:flex;height:100%;background:#fff;overflow:hidden}' +
    '.ac-cv-art{position:absolute;inset-block:0;inset-inline-start:0;width:30%;background:linear-gradient(160deg,var(--pc) 0%,#0f3d44 120%);overflow:hidden}.ac-cv-art i{position:absolute;border-radius:50%;background:#fff;opacity:.1}' +
    '.ac-cv-art i:nth-child(1){width:130mm;height:130mm;inset-block-start:-30mm;inset-inline-start:-50mm}.ac-cv-art i:nth-child(2){width:90mm;height:90mm;inset-block-end:30mm;inset-inline-start:-30mm}.ac-cv-art i:nth-child(3){width:50mm;height:50mm;inset-block-end:-10mm;inset-inline-start:20mm}' +
    '.ac-cv-tx{position:relative;margin-inline-start:auto;width:70%;box-sizing:border-box;padding:18mm 14mm 14mm 12mm;display:flex;flex-direction:column;justify-content:space-between}' +
    '.ac-cv-top{display:flex;flex-direction:column;line-height:1.5}.ac-cv-top b{font-size:11pt;color:#4b6073}.ac-cv-top span{font-size:17pt;font-weight:800;color:#1f6f63}.ac-cv-top small{font-size:9pt;color:#6b7f90}' +
    '.ac-cv-mid h1{margin:8mm 0 5mm;font-size:30pt;line-height:1.35;color:#14263a}.ac-cv-mid p{margin:0 0 8mm;font-size:12pt;color:#4b6073}.ac-who{display:flex;align-items:center;gap:3mm}.ac-who .ac-av{width:17mm;height:17mm}.ac-who span{font-size:10pt;color:#4b6073}' +
    '.ac-cv-bt{display:grid;grid-template-columns:repeat(4,1fr);gap:3mm;border-top:.4mm solid #d4dfdd;padding-top:5mm}.ac-cv-bt small{display:block;font-size:8pt;color:#6b7f90}.ac-cv-bt b{display:block;font-size:13pt;color:#14263a;margin-top:1mm}' +
    '.ac-pg.t1 .ac-gal{grid-auto-rows:27mm}.ac-pg.t1 .ac-gal.n1,.ac-pg.t1 .ac-gal.n2,.ac-pg.t1 .ac-gal.n3{grid-auto-rows:32mm}.ac-pg.t1 .ac-ph1{min-height:52mm}.ac-pg.t1 .ac-bx.wide p{-webkit-line-clamp:5}.ac-pg.t1 .ac-two .ac-bx p{-webkit-line-clamp:4}.ac-pg.t1 .ac-qr{width:23mm;height:23mm}' +
    '.ac-pg.t2 .ac-gal{grid-auto-rows:20mm}.ac-pg.t2 .ac-gal.n1,.ac-pg.t2 .ac-gal.n2,.ac-pg.t2 .ac-gal.n3{grid-auto-rows:26mm}.ac-pg.t2 .ac-ph1{min-height:44mm}.ac-pg.t2 .ac-bx.wide p{-webkit-line-clamp:4}.ac-pg.t2 .ac-two .ac-bx p{-webkit-line-clamp:3}.ac-pg.t2 .ac-bx p{font-size:8.2pt;line-height:1.55}.ac-pg.t2 .ac-kvs{gap:1.4mm}.ac-pg.t2 .ac-ttl h1{font-size:16pt}' +
    '.ac-pg.t3 .ac-gal figure:nth-child(n+4){display:none}.ac-pg.t3 .ac-gal{grid-auto-rows:22mm}.ac-pg.t3 .ac-bx.wide p{-webkit-line-clamp:3}.ac-pg.t3 .ac-two .ac-bx p{-webkit-line-clamp:2}.ac-pg.t3 .ac-ph1{min-height:38mm}' +
    '@media print{.sr-pg.ac-pg{width:210mm;height:296.5mm;margin:0;break-after:page;page-break-after:always}}';
  function ensureStyle() {
    if (document.getElementById('ac-style')) return;
    var s = document.createElement('style'); s.id = 'ac-style'; s.textContent = CSS; document.head.appendChild(s);
  }

  /* يضبط كثافة صفحة البرنامج تدريجيًا حتى يتسع محتواها فوق التذييل دون قص أو تداخل */
  function fit() {
    document.querySelectorAll('.ac-pg[data-prog]').forEach(function (pg) {
      var b = pg.querySelector('.ac-body');
      if (!b) return;
      pg.classList.remove('t1', 't2', 't3');
      for (var k = 0; k <= 3; k++) {
        if (k) pg.classList.add('t' + k);
        if (b.scrollHeight <= b.clientHeight + 1) break;
        if (k) pg.classList.remove('t' + k);
        if (k === 3) pg.classList.add('t3');
      }
    });
  }
  window.addEventListener('beforeprint', fit);
  window.SP_achievement = { html: html, models: MODELS, ensureStyle: ensureStyle, fit: fit };
})();
