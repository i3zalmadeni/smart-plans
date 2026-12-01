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
    /* منع التكرار: البرنامج المتطابق (الاسم والخطة والمنفذ) يظهر مرة واحدة بأوسع فترة له */
    var seen = {}, merged = 0, uniq = [];
    scheduled.forEach(function (r) {
      var k = [String(r.p.name || '').trim(), r.p.plan_id, ownerName(r.p)].join('|');
      var o = seen[k];
      if (!o) { seen[k] = r; uniq.push(r); return; }
      merged++;
      if (r.s < o.s) o.s = r.s;
      if (r.e > o.e) o.e = r.e;
      o.active = o.active.map(function (v, i) { return v || r.active[i]; });
    });
    scheduled = uniq;
    var seenL = {};
    yearLong = yearLong.filter(function (p) {
      var k = [String(p.name || '').trim(), p.plan_id, ownerName(p)].join('|');
      if (seenL[k]) { merged++; return false; }
      seenL[k] = 1; return true;
    });
    scheduled.sort(function (a, b) { return a.s.localeCompare(b.s) || b.e.localeCompare(a.e) || String(a.p.code).localeCompare(String(b.p.code)); });
    yearLong.sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
    return { term: term, weeks: weeks, scheduled: scheduled, yearLong: yearLong, merged: merged };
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


  /* ---------- النموذج الثاني: بطاقات الأسابيع بالهوية الخضراء ---------- */
  function hijriRange(a, b) {
    var f = function (d, o) {
      try { return new Date(d + 'T12:00:00').toLocaleDateString('ar-SA-u-ca-islamic-umalqura-nu-latn', o); } catch (e) { return ''; }
    };
    var da = f(a, { day: 'numeric' }), db = f(b, { day: 'numeric' });
    var ma = f(a, { month: 'long' }), mb = f(b, { month: 'long' });
    var ya = f(a, { year: 'numeric' }).replace(/\D/g, ''), yb = f(b, { year: 'numeric' }).replace(/\D/g, '');
    return da + (ma !== mb ? ' ' + ma : '') + (ya !== yb ? ' ' + ya : '') + ' – ' + db + ' ' + mb + ' ' + yb + 'هـ';
  }
  function gregRange(a, b) {
    var f = function (d) { return (+d.slice(8, 10)) + ' ' + MONTHS[monthOf(d)]; };
    return f(a) + ' – ' + f(b) + ' ' + b.slice(0, 4);
  }

  function reportHTML2(term) {
    var data = build(term);
    if (!data) return '<div class="sr-empty">لا توجد أسابيع مسجلة لهذا الفصل.</div>';
    var weeks = data.weeks;
    if (!data.scheduled.length && !data.yearLong.length) return '<div class="sr-empty">لا توجد برامج في هذا الفصل.</div>';
    var byWeek = weeks.map(function () { return []; });
    data.scheduled.forEach(function (r) {
      var i = -1;
      for (var k = 0; k < weeks.length; k++) { if (weeks[k].end_date >= r.s) { i = k; break; } }
      if (i < 0) i = weeks.length - 1;
      byWeek[i].push(r);
    });
    var chunks = [], sizes = [7, 6], at = 0, c = 0;
    while (at < weeks.length) { var n = sizes[Math.min(c, sizes.length - 1)]; chunks.push([at, Math.min(at + n, weeks.length)]); at += n; c++; }
    var cols = chunks[0][1] - chunks[0][0];

    var bands = chunks.map(function (ch) {
      var idx = []; for (var i = ch[0]; i < ch[1]; i++) idx.push(i);
      var padTd = '', padTh = '';
      for (var z = idx.length; z < cols; z++) { padTd += '<td class="g2-empty"></td>'; padTh += '<th class="g2-empty"></th>'; }
      var th = idx.map(function (i) { return '<th>الأسبوع ' + weeks[i].number + '</th>'; }).join('') + padTh;
      var dt = idx.map(function (i) {
        var w = weeks[i];
        return '<td class="g2-dt"><span>' + gregRange(w.start_date, w.end_date) + '</span><span>' + hijriRange(w.start_date, w.end_date) + '</span></td>';
      }).join('') + padTd;
      var ev = idx.map(function (i) {
        var w = weeks[i], items = byWeek[i];
        if (!items.length) return '<td class="g2-ev g2-none">—</td>';
        return '<td class="g2-ev"><ul>' + items.map(function (r) {
          var p = r.p, later = r.e > w.end_date ? '<em> (حتى ' + (+r.e.slice(8, 10)) + '/' + (+r.e.slice(5, 7)) + ')</em>' : '';
          return '<li><i style="background:' + planColor(p.plan_id) + '"></i><b>' + esc(p.name) + '</b>' + later +
            '<span class="ow">' + esc(ownerName(p)) + '</span></li>';
        }).join('') + '</ul></td>';
      }).join('') + padTd;
      var hasAny = idx.some(function (i) { return byWeek[i].length; });
      return '<table class="g2-t' + (hasAny ? '' : ' g2-slim') + '"><tbody>' +
        '<tr class="g2-h"><th class="g2-lb">الأسابيع</th>' + th + '</tr>' +
        '<tr><th class="g2-lb">التاريخ</th>' + dt + '</tr>' +
        '<tr><th class="g2-lb">الفعاليات</th>' + ev + '</tr></tbody></table>';
    }).join('');

    var allItems = data.scheduled.concat(data.yearLong.map(function (p) { return { p: p }; }));
    var notes = '';
    if (data.yearLong.length) {
      notes = '<p class="g2-note"><b>برامج تمتد على العام الدراسي:</b> ' + data.yearLong.map(function (p) {
        return '<span><i style="background:' + planColor(p.plan_id) + '"></i>' + esc(p.name) + ' <small>(' + esc(ownerName(p)) + ')</small></span>';
      }).join('') + '</p>';
    }
    return '<section class="sr-pg g2"><div class="g2-in">' +
      '<div class="g2-title"><h1>الخطة الفصلية للبرامج والفعاليات — الخطط الذكية</h1><span class="g2-tab"></span></div>' +
      '<div class="g2-sub">توزيع البرامج والفعاليات حسب أسابيع ' + TERM_NAMES[term] + ' (' + allItems.length + ' برنامجًا):</div>' +
      bands + notes +
      '<div class="g2-ft"><div class="sr-lgs">' + legend(allItems) + '</div><span>المنفذ تحت اسم كل برنامج، والبرنامج مسجل في أسبوع بدايته مع تاريخ نهايته · متوسطة لبيد بن ربيعة · الخطط الذكية' + (data.merged ? ' · دُمج ' + data.merged + ' برنامج متكرر' : '') + '</span></div>' +
      '</div></section>';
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
    '.g2{padding:5mm 7mm 4mm}' +
    '.g2-in{display:flex;flex-direction:column;height:100%;transform-origin:top right}.g2-in>*{flex-shrink:0}' +
    '.g2-ev li{overflow-wrap:anywhere}.g2-ev,.g2-dt{overflow:hidden}' +
    '.g2-title{display:flex;align-items:center;justify-content:space-between;background:#eeeeee;border-radius:3mm;height:9mm;margin-bottom:1.8mm;overflow:hidden}' +
    '.g2-title h1{margin:0;font-size:13pt;color:#1f6f63;padding-inline-start:5mm}.g2-tab{width:8mm;height:100%;background:#a69a7c;order:-1;border-radius:0 3mm 3mm 0}' +
    '.g2-sub{background:#5a5f63;color:#fff;font-weight:700;font-size:9pt;padding:1.8mm 3mm;border:.2mm solid #5a5f63}' +
    '.g2-t{width:100%;border-collapse:collapse;table-layout:fixed;font-size:6.5pt;direction:rtl}' +
    '.g2-t+.g2-t{margin-top:1.2mm}' +
    '.g2-t th,.g2-t td{border:.2mm solid #cdd9d6;padding:.8mm 1.4mm;vertical-align:top}' +
    '.g2-t .g2-lb{width:15mm;background:#1f7a6c;color:#fff;font-size:7pt;text-align:center;vertical-align:middle}' +
    '.g2-t tr.g2-h th:not(.g2-lb){background:#1f7a6c;color:#fff;font-size:7.2pt;text-align:center;padding:1mm}' +
    '.g2-t tr.g2-h th.g2-empty{background:#fff;border-color:#fff}' +
    '.g2-dt{text-align:center;color:#3a4a52;font-size:6pt;line-height:1.5}.g2-dt span{display:block}.g2-dt span+span{color:#6b7f90;font-size:5.6pt}' +
    '.g2-ev ul{margin:0;padding:0;list-style:none}.g2-ev li{margin:0 0 .7mm;line-height:1.28;position:relative;padding-inline-start:2.6mm}' +
    '.g2-ev li i{position:absolute;inset-inline-start:0;top:1mm;width:1.5mm;height:1.5mm;border-radius:50%}' +
    '.g2-ev li b{color:#17323b;font-size:6.5pt}.g2-ev li em{font-style:normal;color:#6b7f90;font-size:5.6pt}' +
    '.g2-ev li .ow{display:block;color:#4b6073;font-size:5.8pt}' +
    '.g2-none{text-align:center;color:#9bb0ad;vertical-align:middle!important}' +
    '.g2-slim .g2-ev{height:4.5mm}.g2-slim .g2-dt{padding:.4mm}' +
    '.g2-note{margin:2mm 0 0;font-size:6.6pt;color:#24425a;line-height:1.7}.g2-note b{color:#1f6f63}.g2-note span{display:inline-block;margin-inline-start:3mm;font-weight:700}' +
    '.g2-note i{display:inline-block;width:1.6mm;height:1.6mm;border-radius:50%;margin-inline-end:1mm}.g2-note small{font-weight:400;color:#4b6073}' +
    '.g2-ft{margin-top:auto;padding-top:1mm;font-size:5.8pt;color:#6b7f90;border-top:.2mm solid #cdd9d6}.g2-ft .sr-lgs{margin-bottom:.6mm}' +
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

  function open(term, model) {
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
      '<select id="sr-model" aria-label="النموذج"><option value="1">النموذج الأول: جدول الأسابيع</option><option value="2">النموذج الثاني: بطاقات الأسابيع</option></select>' +
      '<button type="button" class="p" id="sr-print">طباعة / حفظ PDF</button>' +
      '<button type="button" class="x" id="sr-close" aria-label="إغلاق">إغلاق ✕</button></div>' +
      '<div class="sr-body" id="sr-body"></div>';
    document.body.appendChild(ov);
    document.body.classList.add('sr-open');
    var sel = ov.querySelector('#sr-term');
    sel.value = String(t);
    var mdl = ov.querySelector('#sr-model');
    mdl.value = String(model || 1);
    var draw = function () { ov.querySelector('#sr-body').innerHTML = (+mdl.value === 2 ? reportHTML2 : reportHTML)(+sel.value); };
    sel.onchange = draw; mdl.onchange = draw;
    var draw0 = draw;
    draw = function () { draw0(); fit(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit); };
    sel.onchange = draw; mdl.onchange = draw;
    ov.querySelector('#sr-print').onclick = function () { window.print(); };
    var close = function () { ov.remove(); document.body.classList.remove('sr-open'); document.removeEventListener('keydown', onKey); };
    var onKey = function (e) { if (e.key === 'Escape') close(); };
    ov.querySelector('#sr-close').onclick = close;
    document.addEventListener('keydown', onKey);
    draw();
  }

  /* يضغط محتوى النموذج الثاني تدريجيًا حتى يتسع في الصفحة فلا يتداخل مع التذييل أو يُقص */
  function fit() {
    document.querySelectorAll('#' + ID + ' .g2').forEach(function (pg) {
      var inn = pg.querySelector('.g2-in');
      if (!inn) return;
      inn.style.zoom = '';
      inn.style.height = 'auto';
      var cs = getComputedStyle(pg), avail = pg.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom), z = 1, n = 0;
      while (inn.scrollHeight > avail && z > .5 && n++ < 40) { z -= .02; inn.style.zoom = z; }
      inn.style.height = '';
    });
  }
  window.addEventListener('beforeprint', fit);
  window.SP_semesterReportFit = fit;
  window.SP_semesterReport = open;
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-semrep]');
    if (b) { e.preventDefault(); open(b.getAttribute('data-semrep') || 1, b.getAttribute('data-model') || 1); }
  });
})();
