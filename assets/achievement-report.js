/* ===== تقارير الإنجاز: «تقرير إنجاز الخطة» و«تقرير إنجاز الخطة الشاملة» =====
 * - تُعرض داخل نافذة التقارير نفسها (النموذجان السابع والثامن في semester-report.js).
 * - صفحة A4 طولية مستقلة لكل برنامج: اسمه ومنفذه وصور تنفيذه وتفاصيله، وفي أسفلها باركود (QR)
 *   يفتح صفحة البرنامج في الموقع (#p-<رقم>).
 * - تقرأ البيانات حيّة من الموقع (P وPL وEX)، ولا تعتمد إلا التقارير المعتمدة (approved_at).
 * - تظهر حسب الصلاحيات: صاحب صلاحية الإضافة/التعديل أو مدير النواة ومنسق الخطط يرى كل الخطط،
 *   ومنسق الخطة يرى خططه، والمنفذ يرى برامجه فقط (ومن جمع بينهما يرى الاثنين)، وغيرهم لا يرون شيئًا.
 */
(function () {
  'use strict';
  var MODELS = { 7: 'plan', 8: 'all', 11: 'domain' };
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

  /* ---------- التواقيع الإلكترونية من النواة الرقمية (core_signatures) ---------- */
  var SIG = {}, NEED = {};
  function load() {
    var sb = window.SP && window.SP.sb, miss = Object.keys(NEED).filter(function (k) { return !(k in SIG); });
    if (!sb || !miss.length) return Promise.resolve(false);
    var ids = miss.filter(function (k) { return NEED[k].staff_id; }), roles = miss.filter(function (k) { return NEED[k].role; });
    return Promise.resolve(sb.rpc('core_signatures', { p_staff: ids, p_roles: roles })).then(function (r) {
      (r && r.data || []).forEach(function (x) { SIG[x.key] = x; });
      miss.forEach(function (k) { if (!(k in SIG)) SIG[k] = false; });
      return true;
    }).catch(function () { miss.forEach(function (k) { SIG[k] = false; }); return false; });
  }

  /* ---------- الصلاحيات (مشتركة مع «ملف الخطة») ---------- */
  var nn = function (v) { return String(v || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim(); };
  function scope() {
    var sp = window.SP || {}, a = sp.access || {}, can = function (k) { try { return !!(sp.can && sp.can(k)); } catch (e) { return false; } };
    var sid = a.staff_id || null;
    if (a.admin || a.coordinator || can('add') || can('edit')) return { kind: 'full', label: 'كل الخطط' };
    if (!sid) return { kind: 'none', label: '' };
    var plans = (typeof PL !== 'undefined' ? PL : []).filter(function (x) { return x.owner_staff_id === sid || x.assistant_staff_id === sid; }).map(function (x) { return String(x.id); });
    var name = nn(((sp.dir || {})[sid] || {}).name || a.name);
    var sc = { kind: 'own', sid: sid, name: name, plans: plans };
    var mine = (typeof P !== 'undefined' ? P : []).some(function (p) { return isOwner(sc, p); });
    if (!plans.length && !mine) return { kind: 'none', label: '' };
    sc.label = plans.length ? (mine ? 'خططك وبرامجك' : 'خططك') : 'برامجك';
    return sc;
  }
  /* المنفذ: بمعرّفه، أو باسمه إن لم يُربط البرنامج بمعرّف بعد (كما في «مكتبي») */
  function isOwner(sc, p) { return p.owner_staff_id ? p.owner_staff_id === sc.sid : (!!sc.name && nn(p.owner_name) === sc.name); }
  function allowed(sc, p) {
    if (sc.kind === 'full') return true;
    if (sc.kind === 'own') return sc.plans.indexOf(String(p.plan_id)) >= 0 || isOwner(sc, p);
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
    return '<header class="ac-top"><div class="ac-moe"><b>وزارة التعليم</b><small>Ministry of Education</small></div>' +
      '<div class="ac-sub">' + (sub ? esc(sub) : '') + '</div>' +
      '<div class="ac-sch"><b>متوسطة لبيد بن ربيعة</b><small>العام الدراسي 1448هـ</small></div></header>';
  }
  function tile(n, l, c) { return '<div class="ac-tl' + (c ? ' ' + c : '') + '"><b>' + n + '</b><span>' + l + '</span></div>'; }
  function ring(pct) {
    return '<svg class="ac-ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.9" fill="none" stroke="#dfe9e7" stroke-width="3.4"/>' +
      '<circle cx="18" cy="18" r="15.9" fill="none" stroke="#1f7a6c" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="' + pct + ' 100" transform="rotate(-90 18 18)" pathLength="100"/>' +
      '<text x="18" y="21" text-anchor="middle" font-size="8" font-weight="800" fill="#14263a">' + pct + '%</text></svg>';
  }
  function tag(it) {
    var s = it.done ? 'منفذ' : progState(it.p);
    var cls = it.done ? 'ok' : s === 'قيد التنفيذ' ? 'now' : s === 'متعثر' ? 'late' : 'new';
    return '<em class="ac-tg ' + cls + '">' + esc(s === 'مكتمل' && !it.done ? 'بانتظار الاعتماد' : s) + '</em>';
  }

  /* ---------- الغلاف (صفحة كاملة بخلفية داكنة) ---------- */
  function coverPage(o) {
    return '<div class="ac-cover" style="--pc:' + o.col + '"><div class="ac-cv-bg" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' +
      '<div class="ac-cv-in"><div class="ac-cv-top"><div><b>وزارة التعليم</b><small>Ministry of Education</small></div><div class="ac-cv-sch"><b>متوسطة لبيد بن ربيعة</b><small>إدارة التعليم · الخطط الذكية</small></div></div>' +
      '<div class="ac-cv-mid"><span class="ac-cv-chip">' + esc(o.kicker) + '</span><h1>' + esc(o.title) + '</h1><p>' + esc(o.sub) + '</p>' + (o.who ? '<div class="ac-who">' + o.who + '</div>' : '') + '</div>' +
      '<div class="ac-cv-bt"><div><small>إجمالي البرامج</small><b>' + o.total + '</b></div><div><small>البرامج المنفذة</small><b>' + o.doneN + '</b></div><div><small>نسبة الإنجاز</small><b>' + o.pct + '%</b></div><div><small>تاريخ الإصدار</small><b>' + longDate(today()) + '</b></div></div></div></div>';
  }

  /* ---------- فهرس برامج الخطة (جدول) ---------- */
  var ROWS = 11;
  function indexPages(o) {
    var out = [], n = Math.max(1, Math.ceil(o.list.length / ROWS));
    for (var k = 0; k < n; k++) {
      var rows = o.list.slice(k * ROWS, (k + 1) * ROWS);
      var body = rows.map(function (it, i) {
        var last = it.ex[it.ex.length - 1];
        return '<tr><td class="ac-n">' + (k * ROWS + i + 1) + '</td><td class="ac-pn">' + esc(it.p.name) + '</td><td>' +
          '<span class="ac-av sm">' + avatar(it.owner, 36) + '</span>' + esc(it.owner) + '</td><td class="ac-dm">' + esc(o.dom ? it.plan : it.p.domain || '—') + '</td><td class="ac-dt">' + (last && last.date ? dmyFull(last.date) : esc(it.p.planned_range || '—')) + '</td><td>' + tag(it) + '</td></tr>';
      }).join('');
      out.push({
        kind: 'index', plan: o.pl.name,
        html: head(o.dom ? 'فهرس برامج المجال' : 'فهرس برامج الخطة') + '<div class="ac-body" style="--pc:' + o.col + '"><div class="ac-ph"><div><small>' + (o.dom ? 'المجال' : 'الخطة') + '</small><h2>' + esc(o.pl.name) + '</h2></div>' +
          '<div class="ac-ps">' + ring(o.pct) + '<div class="ac-pt">' + tile(o.total, 'برنامجًا') + tile(o.doneN, 'منفذة', 'ok') + tile(o.total - o.doneN, 'غير منفذة', 'wr') + '</div></div></div>' +
          '<table class="ac-t"><colgroup><col class="a"><col><col class="c"><col class="c"><col class="d"><col class="d"></colgroup><thead><tr><th>#</th><th>البرنامج</th><th>المنفذ</th><th>' + (o.dom ? 'الخطة' : 'المجال') + '</th><th>التاريخ</th><th>الحالة</th></tr></thead><tbody>' +
          (body || '<tr><td colspan="6" class="ac-em">لا توجد برامج منفذة بعد. ألغِ خيار «المنفذة فقط» لعرض كل البرامج.</td></tr>') + '</tbody></table>' +
          (n > 1 ? '<p class="ac-note">الفهرس ' + (k + 1) + ' من ' + n + '</p>' : '') + '</div>'
      });
    }
    return out;
  }

  /* ---------- صفحة البرنامج (A4 بالعرض) ---------- */
  function programPage(it, o) {
    var p = it.p, ex = it.ex, last = ex[ex.length - 1] || {}, imgs = [];
    ex.slice().reverse().forEach(function (e) { (e.images || []).forEach(function (a) { imgs.push(a); }); });
    var hero = imgs[0], rest = imgs.slice(1, 4), more = imgs.length - 1 - rest.length;
    var dates = ex.map(function (e) { return dmyFull(e.date); }).filter(Boolean);
    var role = window.CD_role ? window.CD_role(it.owner) : '';
    var exName = (last.executor && String(last.executor).trim()) || it.owner;
    var goal = p.goal || p.standard_goal, ch = [last.challenges, last.corrective].filter(has).join('\n— ');
    var q = qrFor(p), coord = String(o.pl.owner || '').trim();
    var mgrs = window.CD_byRole ? window.CD_byRole(/مدير\s*(ال)?مدرسة/) : [], mgr = mgrs[0] || '';
    var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    var sig = function (x) {
      var key = x.staff_id && UUID.test(x.staff_id) ? x.staff_id : x.role;
      if (key) NEED[key] = x.staff_id && UUID.test(x.staff_id) ? { staff_id: x.staff_id } : { role: x.role };
      var r = key ? SIG[key] : null, nm = (r && r.name) || x.name || '';
      return '<div class="ac-sg"><div class="ac-sgh"><span class="ac-av sg">' + avatar(nm || 'غير محدد', 44) + '</span><div><small>' + x.label + '</small><b>' + esc(nm || ' ') + '</b>' + (r && r.job ? '<em>' + esc(r.job) + '</em>' : '') + '</div></div><span class="im">' + (r && r.image ? '<img src="' + esc(r.image) + '" alt="توقيع ' + esc(nm) + '">' : '<i>التوقيع</i>') + '</span></div>';
    };
    var ben = has(last.beneficiaries) ? (isNaN(Number(last.beneficiaries)) ? String(last.beneficiaries) : Number(last.beneficiaries).toLocaleString('ar-SA-u-nu-latn')) : '';
    var IC = {
      cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
      pin: '<path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
      clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17.5" cy="9" r="2.5"/><path d="M16.5 14.2c2.6.3 4.5 2.5 4.5 5.3"/>',
      doc: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>',
      target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
      chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
      award: '<circle cx="12" cy="9" r="6"/><path d="M8.5 14l-1.5 7 5-3 5 3-1.5-7"/>',
      warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>'
    };
    var ico = function (n) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[n] + '</svg>'; };
    var kv = function (k, v, cls, ic) { return has(v) ? '<div class="ac-kv ' + (cls || '') + '"><span class="ac-ki">' + ico(ic) + '</span><div class="ac-kt"><small>' + k + '</small><b>' + esc(clip(v, 60)) + '</b></div></div>' : ''; };
    var box = function (t, v, cls, n, ic) { return has(v) ? '<div class="ac-bx ' + (cls || '') + '"><h4' + (ic ? ' class="ic"' : '') + '>' + (ic ? '<span class="ac-hi">' + ico(ic) + '</span>' : '') + t + '</h4><p>' + esc(clip(v, n)) + '</p></div>' : ''; };
    var html = head('تقرير إنجاز برنامج') +
      '<div class="ac-body ac-prog" style="--pc:' + o.col + '">' +
      '<div class="ac-vis"><div class="ac-ph1">' + (hero ? '<img src="' + esc(imgSrc(hero)) + '" alt="" loading="eager">' : '<div class="ac-noimg">' + (it.done ? 'لم تُرفق صور للتنفيذ' : 'لم يُنفَّذ البرنامج بعد') + '</div>') + '</div><div class="ac-vgr"></div>' +
      (hero ? '<span class="ac-cvb">صورة الغلاف</span>' : '') +
      '<div class="ac-vt"><span class="ac-chip">' + esc(o.pl.name) + '</span><h1>' + esc(p.name) + '</h1>' +
      '<div class="ac-meta">' + (p.code ? '<span>الرمز <b dir="ltr">' + esc(p.code) + '</b></span>' : '') + (p.domain ? '<span>المجال <b>' + esc(p.domain) + '</b></span>' : '') + (p.subdomain ? '<span>المجال الفرعي <b>' + esc(p.subdomain) + '</b></span>' : '') + (p.beneficiary ? '<span>الفئة <b>' + esc(p.beneficiary) + '</b></span>' : '') + tag(it) + '</div>' +
      (rest.length ? '<div class="ac-th n' + rest.length + '">' + rest.map(function (a, i) { return '<figure><img src="' + esc(imgSrc(a)) + '" alt="" loading="eager">' + (i === rest.length - 1 && more > 0 ? '<span class="ac-more" dir="ltr">+' + more + '</span>' : '') + '</figure>'; }).join('') + '</div>' : '') + '</div></div>' +
      '<div class="ac-info">' +
      '<div class="ac-ptl"><small>البرنامج</small><b>' + esc(p.name) + '</b></div>' +
      (has(last.description) ? box('ما تم تنفيذه', last.description, 'wide', 560, 'doc') : '') +
      (has(goal) || has(p.indicator) ? '<div class="ac-two">' + box('الهدف', goal, '', 230, 'target') + box('مؤشر التنفيذ', p.indicator, '', 160, 'chart') + '</div>' : '') +
      '<div class="ac-who2"><span class="ac-av">' + avatar(it.owner, 60) + '</span><div><small>منفذ البرنامج</small><b>' + esc(exName) + '</b>' + (role ? '<em>' + esc(role) + '</em>' : '') + '</div></div>' +
      '<div class="ac-two ac-dr"><div class="ac-kvs2">' + kv(dates.length > 1 ? 'تواريخ التنفيذ' : (it.done ? 'تاريخ التنفيذ' : 'الموعد المخطط'), it.done ? dates.join(' • ') : (p.planned_range || p.planned_text), 'd', 'cal') + kv('مكان التنفيذ', last.location || p.location, 'pl', 'pin') + kv('الوقت / المدة', last.time, 'tm', 'clock') + (has(ben) ? '<div class="ac-kv big be"><span class="ac-ki">' + ico('users') + '</span><div class="ac-kt"><small>المستفيدون</small><b>' + esc(ben) + '</b></div></div>' : '') + '</div>' +
      box('النتائج والمخرجات', last.outputs, 'ok', 300, 'award') + '</div>' +
      (has(ch) ? box('التحديات والإجراءات التصحيحية', ch, 'wa', 260, 'warn') : '') +
      '<div class="ac-aprv"><div class="ac-qrs"><div class="ac-qr">' + (q.svg ? q.svg : '') + '</div><div class="ac-qt"><b>صفحة البرنامج</b><span>امسح الباركود لفتحها في الموقع</span></div></div>' +
      '<div class="ac-sgs">' + sig({ label: 'منفذ البرنامج', staff_id: last.executor_staff_id || p.owner_staff_id, name: exName }) + sig({ label: 'منسق الخطة', staff_id: o.pl.owner_staff_id, role: 'coordinator:smart_plans', name: coord }) + sig({ label: 'مدير المدرسة', role: 'principal', name: mgr }) + '</div></div>' +
      '<div class="ac-mft"><span>' + esc(o.pl.name) + ' · الخطط الذكية · ' + longDate(today()) + '</span><span>@@PG@@</span></div>' +
      '</div></div>';
    return { kind: 'prog', plan: o.pl.name, html: html };
  }

  /* ---------- ملخص الخطة الشاملة ---------- */
  function summaryPages(d, termName, byDom) {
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
        '<div class="ac-sumtop"><div class="ac-ps big">' + ring(pct) + '<div class="ac-pt">' + tile(d.plans.length, byDom ? 'مجالات' : 'خطط') + tile(tot, 'برنامجًا') + tile(dn, 'منفذة', 'ok') + tile(tot - dn, 'غير منفذة', 'wr') + '</div></div></div>' +
        '<table class="ac-t"><colgroup><col class="a"><col><col class="d"><col class="d"><col class="f"></colgroup><thead><tr><th>#</th><th>' + (byDom ? 'المجال' : 'الخطة') + '</th><th>البرامج</th><th>المنفذة</th><th>نسبة الإنجاز</th></tr></thead><tbody>' + plRows + '</tbody></table>' +
        '<p class="ac-note">تُحتسب البرامج المنفذة من التقارير المعتمدة فقط؛ ولا تدخل التقارير المرسلة التي لم تعتمد بعد.</p></div>'
    }];
    var ER = 16, tb = function (arr, base) {
      return '<table class="ac-t ac-t2"><colgroup><col class="a"><col><col class="g"><col class="g"><col class="h"></colgroup><thead><tr><th>#</th><th>المنفذ</th><th>البرامج</th><th>المنفذة</th><th>الإنجاز</th></tr></thead><tbody>' +
        arr.map(function (e, i) { var pc = e.t ? Math.round(e.d / e.t * 100) : 0; return '<tr><td class="ac-n">' + (base + i + 1) + '</td><td><span class="ac-av sm">' + avatar(e.n, 36) + '</span>' + esc(e.n) + '</td><td class="ac-c">' + e.t + '</td><td class="ac-c">' + e.d + '</td><td><span class="ac-pb s"><i style="width:' + pc + '%"></i></span><small>' + pc + '%</small></td></tr>'; }).join('') + '</tbody></table>';
    };
    for (var k = 0; k < list.length || k === 0; k += ER * 2) {
      var a = list.slice(k, k + ER), b = list.slice(k + ER, k + ER * 2);
      out.push({
        kind: 'sum', plan: '',
        html: head('إحصائيات المنفذين') + '<div class="ac-body"><div class="ac-sect"><h2>إحصائيات المنفذين (' + list.length + ')</h2></div>' +
          (list.length ? '<div class="ac-cols">' + tb(a, k) + (b.length ? tb(b, k + ER) : '') + '</div>' : '<p class="ac-em">لا يوجد منفذون.</p>') + '</div>'
      });
      if (!list.length) break;
    }
    return { pages: out, tot: tot, dn: dn, pct: pct };
  }

  /* ---------- تجميع برامج الخطط المختارة حسب المجال ---------- */
  var DOM_COLS = ['#1f7a6c', '#2b6fa8', '#8a5a9e', '#b36b05', '#a8434f', '#4d7c2f', '#0f7c8c', '#5b6b9a'];
  function byDomain(d, onlyDone, only) {
    var map = {};
    d.plans.forEach(function (o) {
      o.all.forEach(function (it) {
        var k = String(it.p.domain || '').trim() || 'بلا مجال';
        it.plan = o.pl.name; it.po = o;
        (map[k] = map[k] || []).push(it);
      });
    });
    var keys = Object.keys(map).sort(function (a, b) { return map[b].length - map[a].length || a.localeCompare(b); });
    if (only) keys = keys.filter(function (k) { return k === only; });
    return keys.map(function (k, i) {
      var all = map[k], doneN = all.filter(function (x) { return x.done; }).length;
      var list = onlyDone ? all.filter(function (x) { return x.done; }) : all.slice();
      list.sort(function (a, b) { return String(a.p.planned_date || '9999').localeCompare(String(b.p.planned_date || '9999')) || String(a.p.code || '').localeCompare(String(b.p.code || '')); });
      return { dom: true, pl: { name: k }, all: all, list: list, total: all.length, doneN: doneN, pct: Math.round(doneN / all.length * 100), col: DOM_COLS[i % DOM_COLS.length] };
    });
  }

  /* ---------- نقطة الدخول: يبني صفحات النموذج 7 (خطة/خطط مختارة) أو 8 (الشاملة) ---------- */
  function html(model, term, planIds, onlyDone, domain) {
    var mode = MODELS[model];
    if (!mode) return '';
    var d = collect(term, mode === 'all' ? null : planIds, onlyDone);
    var termName = TERM_NAMES[term] || '';
    if (d.sc.kind === 'none') return '<div class="sr-empty">هذا التقرير متاح بعد تسجيل الدخول لمن لديه صلاحية على الخطط أو برامج مسندة إليه.</div>';
    if (!d.plans.length) return '<div class="sr-empty">لا توجد خطط أو برامج مطابقة لصلاحياتك واختيارك في ' + esc(termName) + '.</div>';
    var pages = [], cover;
    if (mode === 'domain') {
      var groups = byDomain(d, onlyDone, domain);
      if (!groups.length) return '<div class="sr-empty">لا توجد برامج مطابقة لاختيارك في ' + esc(termName) + '.</div>';
      var dt = 0, dd = 0;
      groups.forEach(function (o) { dt += o.total; dd += o.doneN; });
      pages.push({ kind: 'cover', html: coverPage({ kicker: 'تقرير إنجاز الخطة حسب المجال', title: domain || 'الإنجاز حسب المجال', sub: termName + ' · العام الدراسي 1448هـ', col: domain ? groups[0].col : '#1f7a6c', total: dt, doneN: dd, pct: dt ? Math.round(dd / dt * 100) : 0, who: d.sc.kind === 'full' ? '' : '<span>نطاق التقرير: ' + esc(d.sc.label) + '</span>' }) });
      if (!domain) summaryPages({ plans: groups }, termName, true).pages.forEach(function (x) { pages.push(x); });
      groups.forEach(function (o) {
        /* في «كل المجالات» يكفي الملخص للمجال الذي لا برامج منفذة فيه */
        if (!o.list.length && !domain) return;
        indexPages(o).forEach(function (x) { pages.push(x); });
        /* صفحة البرنامج تحمل خطته ومنسقها لا اسم المجال */
        o.list.forEach(function (it) { pages.push(programPage(it, it.po)); });
      });
    } else if (mode === 'all') {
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
      return '<section class="sr-pg ac-pg' + (cv ? ' ac-cv-pg' : '') + '"' + (pg.kind === 'prog' ? ' data-prog="1"' : '') + '>' + pg.html.replace('@@PG@@', 'صفحة ' + (k + 1) + ' من ' + N) +
        (cv || pg.kind === 'prog' ? '' : '<footer class="ac-ft"><span>' + esc(pg.plan ? pg.plan + ' · ' : '') + 'الخطط الذكية · ' + t + '</span><span>صفحة ' + (k + 1) + ' من ' + N + '</span></footer>') + '</section>';
    }).join('');
  }

  /* ---------- التنسيق: صفحة A4 طولية ---------- */
  var CSS = '' +
    '@page ach{size:A4 landscape;margin:0}' +
    '.sr-pg.ac-pg{width:297mm;height:210mm;padding:0;page:ach;font-size:10pt;position:relative;overflow:hidden;display:flex;flex-direction:column;color:#14263a;background:radial-gradient(circle at 100% 0,#e6f4f5 0,transparent 55mm),radial-gradient(circle at 0 100%,#fdf3dd 0,transparent 50mm),#fff}' +
    '.ac-top{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:4mm;height:16mm;flex:none;padding:0 10mm;background:linear-gradient(100deg,#0d2b45,#0f5f6b 70%,#0f8a94);color:#fff;border-bottom:1.2mm solid #f0b34a}' +
    '.ac-moe,.ac-sch{display:flex;flex-direction:column;line-height:1.3}.ac-moe b,.ac-sch b{font-size:10.5pt}.ac-moe small,.ac-sch small{font-size:7pt;opacity:.75}.ac-sch{align-items:flex-end;text-align:left}' +
    '.ac-sub{font-weight:800;font-size:12.5pt;text-align:center;letter-spacing:.2mm}' +
    '.ac-body{flex:1;min-height:0;display:flex;flex-direction:column;gap:3.5mm;padding:5mm 10mm 3mm}.ac-body>*{flex-shrink:0}' +
    '.ac-body.ac-prog{display:grid;grid-template-columns:96mm 1fr;grid-template-rows:minmax(0,1fr);gap:6mm;align-items:stretch}' +
    '.ac-vis{display:flex;flex-direction:column;gap:2.4mm;min-height:0}.ac-info{display:flex;flex-direction:column;gap:2.6mm;min-width:0;min-height:0}' +
    '.ac-ph1{position:relative;flex:1 1 auto;min-height:60mm;border-radius:3mm;overflow:hidden;background:linear-gradient(135deg,#0f8a94,#0d2b45);box-shadow:0 1mm 3mm #0d2b4533;border:.8mm solid #fff;outline:.3mm solid #cdd9d6}.ac-ph1 img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}' +
    '.ac-cap{position:absolute;bottom:2.4mm;right:2.4mm;background:rgba(13,43,69,.85);color:#fff;font-size:7.8pt;font-weight:700;padding:.7mm 3.2mm;border-radius:4mm}' +
    '.ac-noimg{position:absolute;inset:0;display:grid;place-items:center;color:#fff;font-weight:800;font-size:11pt;opacity:.9}' +
    '.ac-th{display:grid;grid-template-columns:repeat(3,1fr);gap:2.4mm;height:27mm;flex:none}.ac-th.n1{grid-template-columns:1fr}.ac-th.n2{grid-template-columns:1fr 1fr}' +
    '.ac-th figure{margin:0;position:relative;border-radius:2mm;overflow:hidden;background:#e8eef1;border:.5mm solid #fff;outline:.25mm solid #cdd9d6}.ac-th img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.ac-more{position:absolute;inset:0;display:grid;place-items:center;background:rgba(13,43,69,.62);color:#fff;font-weight:800;font-size:15pt}' +
    '.ac-chip{display:inline-block;background:var(--pc,#1f7a6c);color:#fff;font-weight:800;font-size:9pt;padding:.9mm 4mm;border-radius:5mm}' +
    '.ac-ttl h1{margin:1.6mm 0 1.4mm;font-size:19pt;line-height:1.3;color:#0d2b45}' +
    '.ac-meta{display:flex;flex-wrap:wrap;gap:1mm 4mm;font-size:8.6pt;color:#4b6073;align-items:center}.ac-meta b{color:#14263a}' +
    '.ac-row{display:grid;grid-template-columns:70mm 1fr;gap:3mm;align-items:stretch}' +
    '.ac-who2{display:flex;align-items:center;gap:3mm;border:.3mm solid #cdd9d6;border-inline-start:1.2mm solid var(--pc,#1f7a6c);border-radius:2.5mm;padding:2mm 3mm;background:#fff}' +
    '.ac-who2 small,.ac-who small{display:block;font-size:7.6pt;color:#6b7f90;font-weight:700}.ac-who2 b{display:block;font-size:11pt;color:#14263a;line-height:1.3}.ac-who2 em{font-style:normal;font-size:7.8pt;color:#4b6073}' +
    '.ac-av{width:14mm;height:14mm;border-radius:50%;overflow:hidden;flex:none;background:#e3f1ef;border:.5mm solid var(--pc,#1f7a6c);display:flex;align-items:center;justify-content:center}.ac-av.sm{width:6.5mm;height:6.5mm;border-width:.3mm;display:inline-flex;vertical-align:middle;margin-inline-end:1.6mm}' +
    '.ac-av img{width:100%!important;height:100%!important;object-fit:cover;border-radius:0!important;display:block}.ac-ini,.ac-av>span{font-size:13pt;font-weight:800;color:#1f6f63;display:flex;align-items:center;justify-content:center;width:100%;height:100%}' +
    '.ac-kvs{display:grid;grid-template-columns:repeat(4,auto);grid-auto-flow:dense;gap:2mm}.ac-kvs .ac-kv:first-child{grid-column:span 1}' +
    '.ac-kv{border:.25mm solid #d6e6ea;border-radius:2mm;padding:1.4mm 2.4mm;background:#fff;line-height:1.4;min-width:0}.ac-kv small{display:block;font-size:7.2pt;color:#71859a;font-weight:700}.ac-kv b{display:block;font-size:8.6pt;color:#0d2b45;overflow-wrap:anywhere}.ac-kv.big b{font-size:15pt;color:#8f1d1d;line-height:1.1}' +
    '.ac-two{display:grid;grid-template-columns:1fr 1fr;gap:3mm}' +
    '.ac-bx{border:.3mm solid #d6e6ea;border-radius:2.5mm;padding:2.2mm 3.2mm;background:#fff;box-shadow:0 .4mm 1.2mm #0d2b4514}.ac-bx h4{margin:0 0 .8mm;font-size:9.4pt;color:#0f5f6b}.ac-bx p{margin:0;white-space:pre-wrap;font-size:8.6pt;line-height:1.65;color:#24425a;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}' +
    '.ac-bx.ok{border-top:1mm solid #1f7a50}.ac-bx.wa{border-top:1mm solid #c88a12}.ac-bx.wide p{-webkit-line-clamp:5}' +
    '.ac-qrb{flex:none;height:26mm;display:grid;grid-template-columns:auto 1fr auto;gap:5mm;align-items:center;padding:0 10mm;background:linear-gradient(100deg,#f4fafb,#fff);border-top:.4mm solid #cdd9d6}' +
    '.ac-qr{width:21mm;height:21mm;border:.3mm solid #cdd9d6;border-radius:2mm;padding:.8mm;background:#fff}.ac-qr svg{width:100%;height:100%;display:block}' +
    '.ac-qt{display:flex;flex-direction:column;gap:.7mm;min-width:0}.ac-qt b{font-size:10pt;color:#0d2b45}.ac-qt span{font-size:8pt;color:#4b6073}.ac-qt code{font-size:6.8pt;color:#6b7f90;overflow-wrap:anywhere;text-align:left}' +
    '.ac-sg{width:52mm;text-align:center}.ac-sg small{display:block;font-size:7.6pt;color:#6b7f90;font-weight:700}.ac-sg b{display:block;font-size:9.4pt;color:#0d2b45;margin-top:.6mm}.ac-sg i{display:block;margin:7mm 4mm 1mm;border-top:.4mm dotted #9fb4bf}.ac-sg span{font-size:7.4pt;color:#4b6073}' +
    '.ac-ft{flex:none;display:flex;justify-content:space-between;padding:1.6mm 10mm 2.4mm;font-size:7.5pt;color:#6b7f90;border-top:.25mm solid #d4dde4;background:#fff}' +
    '.ac-note{margin:0;font-size:8pt;color:#6b7f90;text-align:center}' +
    '.ac-tg{font-style:normal;font-size:7.4pt;border-radius:1.2mm;padding:.3mm 2mm;color:#fff;white-space:nowrap;display:inline-block;background:#8aa3a0}.ac-tg.ok{background:#1f7a6c}.ac-tg.now{background:#2b6fa8}.ac-tg.late{background:#b8434f}.ac-tg.new{background:#8aa3a0}' +
    '.ac-sect h2{margin:0;font-size:17pt;color:#0d2b45;border-inline-start:2mm solid #f0b34a;padding-inline-start:3mm}' +
    '.ac-ph{display:flex;justify-content:space-between;align-items:center;gap:4mm;background:linear-gradient(100deg,#eef6f7,#fff);border:.3mm solid #d6e6ea;border-radius:3mm;border-inline-start:6mm solid var(--pc,#1f7a6c);padding:3mm 5mm}.ac-ph small{font-size:8pt;color:#6b7f90;font-weight:700}.ac-ph h2{margin:0;font-size:16pt;color:#0d2b45;line-height:1.3}' +
    '.ac-ps{display:flex;align-items:center;gap:4mm}.ac-ps.big{justify-content:center;padding:1mm 0}.ac-ring{width:25mm;height:25mm;flex:none}.ac-ps.big .ac-ring{width:38mm;height:38mm}.ac-pt{display:flex;gap:2.4mm}' +
    '.ac-tl{min-width:19mm;background:#fff;border:.25mm solid #cdd9d6;border-top:1mm solid #8aa3a0;border-radius:2mm;text-align:center;padding:1.4mm 2.4mm;box-shadow:0 .4mm 1.2mm #0d2b4514}.ac-tl b{display:block;font-size:15pt;line-height:1.1}.ac-tl span{font-size:7.4pt;color:#4b6073}.ac-tl.ok{border-top-color:#1f7a6c}.ac-tl.ok b{color:#1f7a6c}.ac-tl.wr{border-top-color:#c27a10}.ac-tl.wr b{color:#b36b05}' +
    '.ac-t{width:100%;border-collapse:separate;border-spacing:0;table-layout:fixed;font-size:9pt;border:.25mm solid #d4dfdd;border-radius:2.5mm;overflow:hidden;background:#fff}.ac-t col.a{width:10mm}.ac-t col.c{width:50mm}.ac-t col.d{width:32mm}.ac-t col.f{width:60mm}.ac-t col.g{width:16mm}.ac-t col.h{width:34mm}' +
    '.ac-t th{background:linear-gradient(100deg,#0f5f6b,#1f7a6c);color:#fff;padding:1.8mm 2mm;font-size:8.6pt;text-align:right}.ac-t td{border-top:.2mm solid #e1ebe9;padding:1.4mm 2mm;vertical-align:middle;line-height:1.35;overflow-wrap:anywhere}.ac-t tbody tr:nth-child(even) td{background:#f6fafa}' +
    '.ac-n{text-align:center;color:#6b7f90;padding-inline:0!important}.ac-pn{font-weight:700;color:#14263a}.ac-dm{color:#4b6073;font-size:8.4pt}.ac-dt{direction:ltr;text-align:right;font-size:8pt;color:#4b6073}.ac-c{text-align:center;font-weight:700}.ac-em{text-align:center;color:#8aa3a0;padding:6mm!important}' +
    '.ac-dot{display:inline-block;width:2.4mm;height:2.4mm;border-radius:50%;margin-inline-end:1.6mm;vertical-align:middle}.ac-cols{display:grid;grid-template-columns:1fr 1fr;gap:5mm;align-items:start}.ac-t2{font-size:8.4pt}.ac-t2 td{padding:1mm 2mm}' +
    '.ac-pb{display:inline-block;width:30mm;height:2.4mm;background:#dfe9e7;border-radius:2mm;vertical-align:middle;overflow:hidden;margin-inline-end:2mm}.ac-pb.s{width:18mm}.ac-pb i{display:block;height:100%;background:linear-gradient(90deg,#1f7a6c,#2fb09a)}.ac-t small{font-size:7.6pt;color:#4b6073}' +
    '.sr-pg.ac-cv-pg{background:#0d2b45}.ac-cover{position:relative;display:flex;height:100%;background:linear-gradient(120deg,#0d2b45 0%,#0f5f6b 60%,var(--pc,#1f7a6c) 130%);overflow:hidden;color:#fff}' +
    '.ac-cv-bg i{position:absolute;border-radius:50%;background:#fff;opacity:.07}.ac-cv-bg i:nth-child(1){width:190mm;height:190mm;inset-block-start:-70mm;inset-inline-end:-60mm}.ac-cv-bg i:nth-child(2){width:110mm;height:110mm;inset-block-end:-40mm;inset-inline-start:-20mm}.ac-cv-bg i:nth-child(3){width:60mm;height:60mm;inset-block-start:30mm;inset-inline-start:60mm;background:#f0b34a;opacity:.12}.ac-cv-bg i:nth-child(4){width:28mm;height:28mm;inset-block-end:50mm;inset-inline-end:40mm;background:#f0b34a;opacity:.18}' +
    '.ac-cv-in{position:relative;flex:1;display:flex;flex-direction:column;justify-content:space-between;padding:14mm 18mm 12mm}' +
    '.ac-cv-top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:.4mm solid #ffffff40;padding-bottom:5mm}.ac-cv-top b{display:block;font-size:13pt}.ac-cv-top small{font-size:8.6pt;opacity:.75}.ac-cv-sch{text-align:left}' +
    '.ac-cv-chip{display:inline-block;background:#f0b34a;color:#2b2000;font-weight:800;font-size:12pt;padding:1.6mm 7mm;border-radius:6mm}' +
    '.ac-cv-mid h1{margin:7mm 0 4mm;font-size:38pt;line-height:1.3;max-width:230mm}.ac-cv-mid p{margin:0 0 7mm;font-size:14pt;opacity:.85}.ac-who{display:flex;align-items:center;gap:3mm}.ac-who .ac-av{width:17mm;height:17mm;border-color:#f0b34a;background:#fff}.ac-who small{color:#ffffffb0}.ac-who b{display:block;font-size:12pt}.ac-who span{font-size:10pt}' +
    '.ac-cv-bt{display:grid;grid-template-columns:repeat(4,1fr);gap:5mm}.ac-cv-bt>div{background:#ffffff1a;border:.3mm solid #ffffff40;border-radius:3mm;padding:3mm 5mm}.ac-cv-bt small{display:block;font-size:8.6pt;opacity:.8}.ac-cv-bt b{display:block;font-size:17pt;margin-top:1mm}' +
    '.ac-pg.t1 .ac-th{height:21mm}.ac-pg.t1 .ac-bx.wide p{-webkit-line-clamp:4}.ac-pg.t1 .ac-bx p{-webkit-line-clamp:3}.ac-pg.t1 .ac-ttl h1{font-size:16.5pt}' +
    '.ac-pg.t2 .ac-th{height:16mm}.ac-pg.t2 .ac-bx.wide p{-webkit-line-clamp:3}.ac-pg.t2 .ac-bx p{-webkit-line-clamp:2;font-size:8.2pt;line-height:1.5}.ac-pg.t2 .ac-ttl h1{font-size:15pt}.ac-pg.t2 .ac-ph1{min-height:48mm}' +
    '.ac-pg.t3 .ac-th{display:none}.ac-pg.t3 .ac-bx p{-webkit-line-clamp:2}.ac-pg.t3 .ac-ph1{min-height:40mm}.ac-pg.t3 .ac-ttl h1{font-size:14pt}' +
    '.ac-body.ac-prog{padding:0;gap:0;grid-template-columns:126mm 1fr}' +
    '.ac-vis{position:relative;overflow:hidden;background:linear-gradient(135deg,#0f8a94,#0d2b45);border-inline-end:1.4mm solid #f0b34a;display:block}' +
    '.ac-vis .ac-ph1{position:absolute;inset:0;min-height:0;border:0;outline:0;box-shadow:none;border-radius:0;flex:none}' +
    '.ac-vgr{position:absolute;inset:0;background:linear-gradient(180deg,rgba(13,43,69,.35) 0,rgba(13,43,69,0) 22%,rgba(13,43,69,0) 42%,rgba(13,43,69,.93) 100%)}' +
    '.ac-cvb{position:absolute;top:4mm;right:4mm;background:#f0b34a;color:#2b2000;font-weight:800;font-size:8pt;padding:.8mm 3.4mm;border-radius:4mm;box-shadow:0 .6mm 2mm #0006}' +
    '.ac-vt{position:absolute;left:0;right:0;bottom:0;padding:0 8mm 6mm;color:#fff}.ac-vt .ac-chip{background:#f0b34a;color:#2b2000}' +
    '.ac-vt h1{margin:2mm 0 1.6mm;font-size:23pt;line-height:1.3;color:#fff;text-shadow:0 .4mm 2mm #0008}.ac-vt .ac-meta{color:#ffffffd0}.ac-vt .ac-meta b{color:#fff}.ac-vt .ac-th{margin-top:3.4mm}' +
    '.ac-vt .ac-th{height:21mm}.ac-vt .ac-th figure{border:.6mm solid #fff;outline:0;box-shadow:0 .5mm 2mm #0006}' +
    '.ac-info{padding:5mm 10mm 3mm 8mm}.ac-info .ac-row{grid-template-columns:1fr;gap:2.4mm}.ac-info .ac-kvs{grid-template-columns:repeat(4,1fr)}' +
    '.ac-pg.t1 .ac-vt h1{font-size:19pt}.ac-pg.t1 .ac-vt .ac-th{height:17mm}.ac-pg.t2 .ac-vt h1{font-size:17pt}.ac-pg.t2 .ac-vt .ac-th{height:14mm}.ac-pg.t3 .ac-vt h1{font-size:15pt}' +
    '.ac-bx{padding:0;overflow:hidden;border-top:0!important;--rc:#0f5f6b}.ac-bx h4{margin:0;padding:1.5mm 3.2mm;background:linear-gradient(100deg,var(--rc),color-mix(in srgb,var(--rc) 70%,#fff));color:#fff;font-size:9.4pt;display:flex;align-items:center;gap:2mm}.ac-bx h4::before{content:"";width:2mm;height:2mm;background:#f0b34a;border-radius:.5mm;transform:rotate(45deg);flex:none}' +
    '.ac-bx p{margin:2.2mm 3.4mm 2.6mm;font-size:8.8pt;line-height:1.7}.ac-bx.ok{--rc:#1f7a50}.ac-bx.wa{--rc:#b8780b}.ac-bx.wide{--rc:#0d2b45}.ac-bx.wide p{font-size:9.2pt}' +
    '.ac-aprv{margin-top:auto;flex:none;display:grid;grid-template-columns:1fr 50mm;gap:3mm;align-items:stretch;border-top:.4mm solid #cdd9d6;padding-top:2.6mm}' +
    '.ac-qrs{display:flex;align-items:center;gap:3mm;order:2}.ac-qrs .ac-qr{width:23mm;height:23mm}.ac-qrs .ac-qt b{font-size:9.4pt}.ac-qrs .ac-qt span{font-size:7.4pt}' +
    '.ac-sgs{display:grid;grid-template-columns:repeat(3,1fr);gap:3mm;order:1}.ac-sgs .ac-sg{width:auto;border:.3mm solid #d6e6ea;border-radius:2.5mm;background:#fff;padding:1.6mm 2mm;text-align:center}.ac-sgs .ac-sg small{font-size:8pt;color:#0f5f6b}.ac-sgs .ac-sg b{font-size:9pt;min-height:4.4mm}.ac-sgs .ac-sg i{margin:5mm 3mm 1mm}' +
    '.ac-mft{flex:none;display:flex;justify-content:space-between;font-size:7.2pt;color:#6b7f90;padding-top:1.6mm}' +
    '.ac-info{padding-bottom:2mm}.ac-info>*{flex-shrink:0}' +
    '.ac-ptl{background:#fff;border:.3mm solid #cdd9d6;border-inline-start:2mm solid var(--pc,#1f7a6c);border-radius:2.5mm;padding:1.8mm 4mm;box-shadow:0 .4mm 1.2mm #0d2b4514}.ac-ptl small{display:block;font-size:7.6pt;color:#6b7f90;font-weight:700}.ac-ptl b{display:block;font-size:15pt;color:#0d2b45;line-height:1.3}' +
    '.ac-kv{display:flex;align-items:center;gap:2.4mm;padding:1.6mm 2.6mm;border:.3mm solid #d6e6ea;border-inline-start:1.2mm solid var(--kc,#0f5f6b);border-radius:2.5mm;background:linear-gradient(100deg,color-mix(in srgb,var(--kc,#0f5f6b) 9%,#fff),#fff);box-shadow:0 .4mm 1.2mm #0d2b4512}.ac-kv.d{--kc:#0f5f6b}.ac-kv.pl{--kc:#2f6fb0}.ac-kv.tm{--kc:#b8780b}.ac-kv.be{--kc:#8f1d1d;grid-column:1/-1}' +
    '.ac-ki{flex:none;width:8.4mm;height:8.4mm;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--kc,#0f5f6b);color:#fff}.ac-ki svg{width:4.6mm;height:4.6mm}.ac-kt{min-width:0}.ac-kv small{font-size:7.4pt;color:#5d7387}.ac-kv b{font-size:9.6pt;color:#0d2b45;line-height:1.35}.ac-kv.big b{font-size:15pt;color:var(--kc);line-height:1.15}' +
    '.ac-bx h4.ic::before{display:none}.ac-hi{display:inline-flex;width:5mm;height:5mm;border-radius:50%;background:#ffffff2e;align-items:center;justify-content:center;flex:none}.ac-hi svg{width:3.4mm;height:3.4mm}' +
    '.ac-pg.t2 .ac-ki,.ac-pg.t3 .ac-ki{width:6.6mm;height:6.6mm}.ac-pg.t2 .ac-ki svg,.ac-pg.t3 .ac-ki svg{width:3.6mm;height:3.6mm}.ac-pg.t2 .ac-kv,.ac-pg.t3 .ac-kv{padding:1mm 2mm}' +
    '.ac-kvs2{display:grid;grid-template-columns:1fr 1fr;gap:2mm;align-content:start}.ac-dr{align-items:start}.ac-info .ac-who2{margin:0}' +
    '.ac-pg.t1 .ac-ptl b{font-size:13pt}.ac-pg.t2 .ac-ptl b{font-size:12pt}.ac-pg.t3 .ac-ptl{padding:1mm 3mm}.ac-pg.t3 .ac-ptl b{font-size:11pt}' +
    '.ac-sgs .ac-sg .im{display:flex;align-items:center;justify-content:center;height:11mm;margin:.6mm 0 .8mm;border-bottom:.3mm dashed #9fb4bf}.ac-sgs .ac-sg .im img{max-height:10.5mm;max-width:100%;object-fit:contain}.ac-sgs .ac-sg .im i{font-style:normal;font-size:7.6pt;color:#9fb4bf}.ac-sgs .ac-sg em{display:block;font-style:normal;font-size:7pt;color:#71859a}' +
    '.ac-sgs .ac-sg .ac-sgh{display:flex;align-items:center;gap:2mm;text-align:right}.ac-sgs .ac-sg .ac-sgh>div{min-width:0;flex:1}.ac-av.sg{width:10.5mm;height:10.5mm;border-width:.35mm}.ac-sgs .ac-sg .im{height:8.5mm;margin-top:1mm}.ac-sgs .ac-sg .im img{max-height:8mm}.ac-sgs .ac-sg b{font-size:8.4pt;min-height:0;line-height:1.25}.ac-sgs .ac-sg small{font-size:7.4pt}' +
    '.ac-sgs .ac-sg .ac-sgh{flex-direction:column;gap:.6mm;text-align:center}.ac-sgs .ac-sg .ac-sgh>div{flex:none}.ac-av.sg{width:9mm;height:9mm}.ac-sgs .ac-sg .im{height:8mm;margin-top:.8mm}.ac-sgs .ac-sg em{font-size:6.6pt}' +
    '@media print{.sr-pg.ac-pg{width:297mm;height:209.5mm;margin:0;break-after:page;page-break-after:always}}';
  function ensureStyle() {
    if (document.getElementById('ac-style')) return;
    var s = document.createElement('style'); s.id = 'ac-style'; s.textContent = CSS; document.head.appendChild(s);
  }

  /* يضبط كثافة صفحة البرنامج تدريجيًا حتى يتسع محتواها فوق التذييل دون قص أو تداخل */
  function fit() {
    /* صفحات الفهرس والملخص: أسماء المنفذين الطويلة تطيل الصفوف فيُصغَّر المتن حتى يتسع */
    document.querySelectorAll('.ac-pg:not([data-prog]):not(.ac-cv-pg) .ac-body').forEach(function (b) {
      if (!window.SP_squeeze) return;
      window.SP_unsqueeze(b);
      var W = b.offsetWidth, H = b.offsetHeight;
      for (var z = .98; b.scrollHeight > b.clientHeight + 1 && z >= .55; z -= .02) window.SP_squeeze(b, W, H, z);
    });
    document.querySelectorAll('.ac-pg[data-prog]').forEach(function (pg) {
      var b = pg.querySelector('.ac-info') || pg.querySelector('.ac-body');
      if (!b) return;
      pg.classList.remove('t1', 't2', 't3');
      if (window.SP_unsqueeze) window.SP_unsqueeze(b);
      for (var k = 0; k <= 3; k++) {
        if (k) pg.classList.add('t' + k);
        if (b.scrollHeight <= b.clientHeight + 1) break;
        if (k) pg.classList.remove('t' + k);
        if (k === 3) pg.classList.add('t3');
      }
      /* إن لم تكفِ درجات الكثافة (توثيق طويل) صُغّر عمود المعلومات كله حتى تبقى التوقيعات والتذييل داخل الورقة */
      var W = b.offsetWidth, H = b.offsetHeight;
      for (var z = .98; window.SP_squeeze && b.scrollHeight > b.clientHeight + 1 && z >= .55; z -= .02) window.SP_squeeze(b, W, H, z);
    });
  }
  window.addEventListener('beforeprint', fit);
  window.SP_achievement = { scope: scope, allowed: allowed, html: html, models: MODELS, ensureStyle: ensureStyle, fit: fit, load: load };
})();
