/* ===== التقرير الفصلي: صفحة A4 بالعرض تجمع برامج الخطط كلها على أسابيع الفصل =====
 * - يقرأ البرامج والخطط الحالية من الموقع نفسه (P وPL وDATA)، فيعكس ما في لوحة التحكم لحظة الفتح.
 * - لا يعرض حالة التنفيذ: اسم البرنامج والمنفذ والخطة وأسابيع تنفيذه فقط.
 * - الطباعة أو الحفظ PDF من نافذة الطباعة في المتصفح (حجم الصفحة A4 بالعرض مضبوط في الأنماط).
 */
(function () {
  'use strict';
  var ID = 'sr-overlay';
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  var ROWS_PER_PAGE = 40;

  var esc = function (v) { return v == null ? '' : String(v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var dmy = function (d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) : ''; };
  var dmyFull = function (d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : ''; };
  var monthOf = function (iso) { return +iso.slice(5, 7) - 1; };
  var TERM_NAMES = { 1: 'الفصل الدراسي الأول', 2: 'الفصل الدراسي الثاني', 3: 'الفصل الدراسي الثالث' };

  function ownerName(p) {
    var n = String(p.owner_name || '').trim();
    return !n || /^[—\-–]+$/.test(n) ? 'غير محدد' : n;
  }
  function planColor(id) {
    var i = typeof PC === 'function' ? PC(id) : 0;
    return 'var(--c' + i + 'f)';
  }
  function planName(p) {
    var x = (typeof PL !== 'undefined' ? PL : []).find(function (y) { return String(y.id) === String(p.plan_id); });
    return (x && x.name) || p.plan_name || '—';
  }
  function startOf(p) {
    if (p.planned_date) return p.planned_date;
    var w = (p.weeks || []).map(function (n) { return wkInfo(n); }).filter(Boolean)[0];
    return w ? w.start_date : '';
  }
  function endOf(p) {
    if (p.planned_end) return p.planned_end;
    var ws = (p.weeks || []).map(function (n) { return wkInfo(n); }).filter(Boolean);
    return ws.length ? ws[ws.length - 1].end_date : (p.planned_date || '');
  }

  /* يبني بيانات الفصل: أسابيعه والبرامج الداخلة فيه */
  function build(term) {
    var weeks = (DATA.weeks || []).filter(function (w) { return +w.term === +term; });
    if (!weeks.length) return null;
    var first = weeks[0].start_date, last = weeks[weeks.length - 1].end_date;
    var scheduled = [], yearLong = [];
    (typeof P !== 'undefined' ? P : []).forEach(function (p) {
      if (p.status === 'ملغي') return;
      var s = startOf(p), e = endOf(p) || s;
      if (!s) { yearLong.push(p); return; }
      if (s > last || e < first) return;
      var active = weeks.map(function (w) { return s <= w.end_date && e >= w.start_date; });
      scheduled.push({ p: p, s: s, e: e, active: active });
    });
    scheduled.sort(function (a, b) { return a.s.localeCompare(b.s) || b.e.localeCompare(a.e) || String(a.p.code).localeCompare(String(b.p.code)); });
    yearLong.sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
    return { term: term, weeks: weeks, scheduled: scheduled, yearLong: yearLong };
  }

  function weekHeader(weeks) {
    var groups = [];
    weeks.forEach(function (w) {
      var m = monthOf(w.start_date), y = w.start_date.slice(0, 4), k = y + '-' + m;
      var g = groups[groups.length - 1];
      if (g && g.k === k) g.n++; else groups.push({ k: k, m: m, y: y, n: 1 });
    });
    var months = groups.map(function (g, i) {
      return '<th colspan="' + g.n + '" class="sr-mh sr-m' + (i % 2) + '">' + MONTHS[g.m] + (g.n >= 3 ? ' ' + g.y : '') + '</th>';
    }).join('');
    var nums = weeks.map(function (w) { return '<th class="sr-wn">' + w.number + '</th>'; }).join('');
    var dates = weeks.map(function (w) { return '<th class="sr-wd">' + (+w.start_date.slice(8, 10)) + '/' + (+w.start_date.slice(5, 7)) + '</th>'; }).join('');
    return { months: months, nums: nums, dates: dates };
  }

  function legend(items) {
    var plans = [];
    items.forEach(function (r) {
      var id = r.p.plan_id;
      if (!plans.some(function (x) { return String(x.id) === String(id); })) plans.push({ id: id, name: planName(r.p) });
    });
    return plans.map(function (x) {
      return '<span class="sr-lg"><i style="background:' + planColor(x.id) + '"></i>' + esc(x.name) + '</span>';
    }).join('');
  }

  function rowHTML(r, no, weeks, long) {
    var p = r.p, col = planColor(p.plan_id);
    var cells = weeks.map(function (w, i) {
      var on = long || r.active[i];
      return '<td class="sr-c' + (on ? ' on' + (long ? ' lng' : '') : '') + '"' + (on ? ' style="--pc:' + col + '"' : '') + '></td>';
    }).join('');
    var when = long ? 'طوال العام' : (r.s === r.e ? dmy(r.s) : dmy(r.s) + ' – ' + dmy(r.e));
    return '<tr><td class="sr-no">' + no + '</td>' +
      '<td class="sr-nm"><span class="sr-dot" style="background:' + col + '"></span>' + esc(p.name) + '</td>' +
      '<td class="sr-ow">' + esc(ownerName(p)) + '</td>' +
      '<td class="sr-pl">' + esc(planName(p)) + '</td>' +
      '<td class="sr-wh">' + when + '</td>' + cells + '</tr>';
  }

  function pageHTML(data, rows, pageNo, pages, startNo) {
    var h = weekHeader(data.weeks);
    var body = '', n = startNo;
    rows.forEach(function (r) {
      var long = r.long;
      body += rowHTML(r, ++n, data.weeks, long);
    });
    var allItems = data.scheduled.concat(data.yearLong.map(function (p) { return { p: p }; }));
    var fy = data.weeks[0].start_date.slice(0, 4), ly = data.weeks[data.weeks.length - 1].end_date.slice(0, 4);
    var span = fy === ly ? fy : fy + ' – ' + ly;
    return '<section class="sr-pg">' +
      '<header class="sr-hd">' +
      '<div class="sr-moe"><b>وزارة التعليم</b><small>Ministry of Education</small></div>' +
      '<div class="sr-ttl"><h1>الخطة الفصلية لبرامج الخطط الذكية</h1>' +
      '<p>' + TERM_NAMES[data.term] + ' · العام الدراسي 1448هـ (' + span + 'م) · ' + allItems.length + ' برنامجًا</p></div>' +
      '<div class="sr-sch"><b>متوسطة لبيد بن ربيعة</b><small>الخطط الذكية</small></div>' +
      '</header>' +
      '<table class="sr-t"><colgroup><col class="c-no"><col class="c-nm"><col class="c-ow"><col class="c-pl"><col class="c-wh">' +
      data.weeks.map(function () { return '<col class="c-w">'; }).join('') + '</colgroup>' +
      '<thead>' +
      '<tr><th rowspan="3" class="sr-hn">#</th><th rowspan="3" class="sr-hl">اسم الفعالية</th><th rowspan="3" class="sr-hl">المنفذ</th><th rowspan="3" class="sr-hl">الخطة المرتبطة</th><th rowspan="3" class="sr-hn">الفترة</th>' + h.months + '</tr>' +
      '<tr>' + h.nums + '</tr><tr>' + h.dates + '</tr></thead>' +
      '<tbody>' + body + '</tbody></table>' +
      '<footer class="sr-ft"><div class="sr-lgs">' + legend(allItems) + '</div>' +
      '<div class="sr-fm"><span>الأرقام العلوية: الأسبوع الدراسي، والسطر تحتها: تاريخ بدايته (يوم/شهر)</span><span>صفحة ' + (pageNo + 1) + ' من ' + pages + '</span></div></footer>' +
      '</section>';
  }

  function reportHTML(term) {
    var data = build(term);
    if (!data) return '<div class="sr-empty">لا توجد أسابيع مسجلة لهذا الفصل.</div>';
    var all = data.scheduled.map(function (r) { return r; }).concat(data.yearLong.map(function (p) { return { p: p, long: true, active: [] }; }));
    if (!all.length) return '<div class="sr-empty">لا توجد برامج في هذا الفصل.</div>';
    var pages = [];
    for (var i = 0; i < all.length; i += ROWS_PER_PAGE) pages.push(all.slice(i, i + ROWS_PER_PAGE));
    return pages.map(function (rows, k) { return pageHTML(data, rows, k, pages.length, k * ROWS_PER_PAGE); }).join('');
  }

  var CSS = '' +
    '#' + ID + '{position:fixed;inset:0;z-index:9999;background:#e9eef2;overflow:auto;font-family:"Tajawal","Segoe UI",Tahoma,sans-serif;direction:rtl}' +
    '.sr-bar{position:sticky;top:0;z-index:2;display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 16px;background:#0f3d44;color:#fff}' +
    '.sr-bar b{font-size:1rem;margin-inline-end:auto}' +
    '.sr-bar button,.sr-bar select{font:inherit;font-size:.85rem;border:0;border-radius:8px;padding:7px 14px;cursor:pointer}' +
    '.sr-bar button.p{background:#f0b429;color:#2b2000;font-weight:700}.sr-bar button.x{background:#ffffff22;color:#fff}' +
    '.sr-bar select{background:#fff;color:#14263a}' +
    '.sr-body{padding:16px;display:flex;flex-direction:column;align-items:center;gap:16px}' +
    '.sr-pg{width:297mm;height:209mm;box-sizing:border-box;padding:4.5mm 7mm 3.5mm;background:#fff;color:#14263a;display:flex;flex-direction:column;box-shadow:0 2px 14px #0002;page-break-after:always;overflow:hidden}' +
    '.sr-hd{display:grid;grid-template-columns:48mm 1fr 48mm;align-items:center;gap:4mm;padding-bottom:1.2mm;border-bottom:.6mm solid #0f8a94;margin-bottom:1.5mm}' +
    '.sr-moe,.sr-sch{display:flex;flex-direction:column;line-height:1.25}.sr-moe b,.sr-sch b{font-size:10pt}.sr-moe small,.sr-sch small{font-size:6.5pt;color:#6b7f90}' +
    '.sr-moe{padding-inline-start:3mm;border-inline-start:.7mm solid #0f8a94}.sr-sch{align-items:flex-end;text-align:left}' +
    '.sr-ttl{text-align:center}.sr-ttl h1{margin:0;font-size:13pt;color:#0f3d44}.sr-ttl p{margin:.6mm 0 0;font-size:8pt;color:#4b6073}' +
    '.sr-t{width:100%;border-collapse:collapse;table-layout:fixed;font-size:6.6pt;flex:0 0 auto}' +
    '.sr-t col.c-no{width:6.5mm}.sr-t col.c-nm{width:68mm}.sr-t col.c-ow{width:32mm}.sr-t col.c-pl{width:50mm}.sr-t col.c-wh{width:19mm}' +
    '.sr-t th,.sr-t td{border:.2mm solid #b9c7d1;padding:0 1mm;height:4.1mm;line-height:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}' +
    '.sr-t thead th{background:#0f8a94;color:#fff;font-weight:700;text-align:center;height:auto;padding:.6mm 0}' +
    '.sr-t thead th.sr-hl{text-align:right;padding:0 1.5mm}.sr-t thead th.sr-hn{font-size:6.2pt}' +
    '.sr-t thead th.sr-mh{font-size:6.4pt;padding:.7mm 0}.sr-t thead th.sr-m1{background:#0b6e77}' +
    '.sr-t thead th.sr-wn{background:#e3f6f7;color:#0f3d44;font-size:6.5pt}.sr-t thead th.sr-wd{background:#f3fafa;color:#4b6073;font-size:5.4pt;font-weight:500}' +
    '.sr-t tbody tr:nth-child(even) td:not(.on){background:#f7fafb}' +
    '.sr-no{text-align:center;color:#6b7f90}.sr-nm{font-weight:700;color:#14263a}.sr-ow{color:#24425a}.sr-pl{color:#4b6073}.sr-wh{text-align:center;color:#24425a;direction:ltr;font-size:5.8pt}' +
    '.sr-dot{display:inline-block;width:1.6mm;height:1.6mm;border-radius:50%;margin-inline-end:1.2mm;vertical-align:middle}' +
    '.sr-c{padding:0!important}.sr-c.on{background:var(--pc)}' +
    '.sr-c.lng{background:repeating-linear-gradient(135deg,var(--pc) 0 .5mm,#fff 0 1.1mm)!important;opacity:.55}' +
    '.sr-ft{margin-top:auto;padding-top:1mm;font-size:6.4pt;color:#4b6073}' +
    '.sr-lgs{display:flex;flex-wrap:wrap;gap:1mm 5mm;margin-bottom:1mm}.sr-lg{display:inline-flex;align-items:center;gap:1.2mm;font-weight:700;color:#24425a}' +
    '.sr-lg i{width:3mm;height:2mm;border-radius:.6mm;display:inline-block}' +
    '.sr-fm{display:flex;justify-content:space-between;color:#6b7f90;font-size:5.8pt;border-top:.2mm solid #d4dde4;padding-top:1mm}' +
    '.sr-empty{background:#fff;padding:30px;border-radius:12px}' +
    '@media print{@page{size:A4 landscape;margin:0}' +
    'body.sr-open>*:not(#' + ID + '){display:none!important}' +
    '#' + ID + '{position:static;background:#fff;overflow:visible}.sr-bar{display:none}' +
    '.sr-body{padding:0;gap:0;display:block}.sr-pg{box-shadow:none;margin:0;width:297mm;height:209.5mm}' +
    '*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}';

  function ensureStyle() {
    if (document.getElementById('sr-style')) return;
    var s = document.createElement('style');
    s.id = 'sr-style';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function open(term) {
    ensureStyle();
    var old = document.getElementById(ID);
    if (old) old.remove();
    var t = +term || 1;
    var ov = document.createElement('div');
    ov.id = ID;
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-label', 'التقرير الفصلي');
    ov.innerHTML = '<div class="sr-bar"><b>التقرير الفصلي للبرامج</b>' +
      '<select id="sr-term" aria-label="الفصل الدراسي"><option value="1">الفصل الدراسي الأول</option><option value="2">الفصل الدراسي الثاني</option></select>' +
      '<button type="button" class="p" id="sr-print">طباعة / حفظ PDF</button>' +
      '<button type="button" class="x" id="sr-close" aria-label="إغلاق">إغلاق ✕</button></div>' +
      '<div class="sr-body" id="sr-body"></div>';
    document.body.appendChild(ov);
    document.body.classList.add('sr-open');
    var sel = ov.querySelector('#sr-term');
    sel.value = String(t);
    var draw = function () { ov.querySelector('#sr-body').innerHTML = reportHTML(+sel.value); };
    sel.onchange = draw;
    ov.querySelector('#sr-print').onclick = function () { window.print(); };
    var close = function () { ov.remove(); document.body.classList.remove('sr-open'); document.removeEventListener('keydown', onKey); };
    var onKey = function (e) { if (e.key === 'Escape') close(); };
    ov.querySelector('#sr-close').onclick = close;
    document.addEventListener('keydown', onKey);
    draw();
  }

  window.SP_semesterReport = open;
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-semrep]');
    if (b) { e.preventDefault(); open(b.getAttribute('data-semrep') || 1); }
  });
})();
