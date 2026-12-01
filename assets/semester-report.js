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
  var SELPLANS = null; // معرّفات الخطط المختارة للطباعة (null = كل الخطط)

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
      if (SELPLANS && SELPLANS.indexOf(String(p.plan_id)) < 0) return;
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
    if (!all.length) return '<div class="sr-empty">لا توجد برامج للخطط المختارة في هذا الفصل.</div>';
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
  function longDate(d) { return (+d.slice(8, 10)) + ' ' + MONTHS[monthOf(d)] + ' ' + d.slice(0, 4); }
  function todayISO() { var n = new Date(); return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0'); }

  function reportHTML2(term, pages) {
    pages = pages || 1;
    var data = build(term);
    if (!data) return '<div class="sr-empty">لا توجد أسابيع مسجلة لهذا الفصل.</div>';
    var weeks = data.weeks;
    if (!data.scheduled.length && !data.yearLong.length) return '<div class="sr-empty">لا توجد برامج للخطط المختارة في هذا الفصل.</div>';
    var byWeek = weeks.map(function () { return []; });
    data.scheduled.forEach(function (r) {
      var i = -1;
      for (var k = 0; k < weeks.length; k++) { if (weeks[k].end_date >= r.s) { i = k; break; } }
      if (i < 0) i = weeks.length - 1;
      byWeek[i].push(r);
    });
    /* الجدول الرئيسي: الأسابيع حتى آخر أسبوع فيه بداية برنامج، وعرض كل عمود بقدر برامجه؛ والباقي في شريط مختصر */
    var last = 0;
    byWeek.forEach(function (a, i) { if (a.length) last = i; });
    var mainN = Math.max(last + 1, Math.min(weeks.length, 6));
    var main = [], rest = [];
    weeks.forEach(function (w, i) { (i < mainN ? main : rest).push(i); });

    function cellDate(i) {
      var w = weeks[i];
      return '<span class="d1">' + gregRange(w.start_date, w.end_date) + '</span><span class="d2">' + hijriRange(w.start_date, w.end_date) + '</span>';
    }
    function mainTable(idxs) {
      var weights = idxs.map(function (i) { return 3.1 + Math.min(byWeek[i].length, 12) * .5; });
      var tw = weights.reduce(function (a, b) { return a + b; }, 0);
      var colgroup = '<colgroup><col class="g2-cl">' + weights.map(function (x) { return '<col style="width:' + (x / tw * 100).toFixed(2) + '%">'; }).join('') + '</colgroup>';
      return '<div class="g2-b1"><table class="g2-t g2-main">' + colgroup + '<tbody>' +
        '<tr class="g2-h"><th class="g2-lb">الأسبوع</th>' + idxs.map(function (i) { return '<th><b>' + weeks[i].number + '</b></th>'; }).join('') + '</tr>' +
        '<tr class="g2-dr"><th class="g2-lb">التاريخ</th>' + idxs.map(function (i) { return '<td class="g2-dt">' + cellDate(i) + '</td>'; }).join('') + '</tr>' +
        '<tr class="g2-er"><th class="g2-lb">البرامج والفعاليات</th>' + idxs.map(function (i) {
          var w = weeks[i], items = byWeek[i];
          if (!items.length) return '<td class="g2-ev g2-none">لا برامج تبدأ في هذا الأسبوع</td>';
          return '<td class="g2-ev"><ul>' + items.map(function (r) {
            var p = r.p, later = r.e > w.end_date ? '<em>حتى ' + (+r.e.slice(8, 10)) + '/' + (+r.e.slice(5, 7)) + '</em>' : '';
            return '<li><i style="background:' + planColor(p.plan_id) + '"></i><b>' + esc(p.name) + '</b>' + later +
              '<span class="ow">' + esc(ownerName(p)) + '</span></li>';
          }).join('') + '</ul></td>';
        }).join('') + '</tr></tbody></table></div>';
    }
    /* توزيع الأسابيع على صفحات متتابعة بحسب كثافة البرامج */
    var wt = main.map(function (i) { return 1.5 + byWeek[i].length; });
    var totalW = wt.reduce(function (a, b) { return a + b; }, 0), groups = [], cur = [], acc = 0;
    main.forEach(function (i, k) {
      cur.push(i); acc += wt[k];
      var target = totalW / pages * (groups.length + 1);
      if (groups.length < pages - 1 && acc >= target && k < main.length - 1) { groups.push(cur); cur = []; }
    });
    if (cur.length) groups.push(cur);

    var bandRest = '';
    if (rest.length) {
      bandRest = '<table class="g2-t g2-rest"><colgroup><col class="g2-cl">' + rest.map(function () { return '<col>'; }).join('') + '</colgroup><tbody>' +
        '<tr class="g2-h"><th class="g2-lb">الأسبوع</th>' + rest.map(function (i) { return '<th><b>' + weeks[i].number + '</b></th>'; }).join('') + '</tr>' +
        '<tr class="g2-dr"><th class="g2-lb">التاريخ</th>' + rest.map(function (i) { return '<td class="g2-dt">' + cellDate(i) + '</td>'; }).join('') + '</tr>' +
        '</tbody></table><p class="g2-restn">لا تبدأ برامج جديدة في الأسابيع ' + weeks[rest[0]].number + ' – ' + weeks[rest[rest.length - 1]].number + '.</p>';
    }

    var allItems = data.scheduled.concat(data.yearLong.map(function (p) { return { p: p }; }));
    var notes = '';
    if (data.yearLong.length) {
      notes = '<p class="g2-note"><b>برامج تمتد على العام الدراسي:</b> ' + data.yearLong.map(function (p) {
        return '<span><i style="background:' + planColor(p.plan_id) + '"></i>' + esc(p.name) + ' <small>(' + esc(ownerName(p)) + ')</small></span>';
      }).join('') + '</p>';
    }
    var f0 = weeks[0].start_date, l0 = weeks[weeks.length - 1].end_date;
    var fy = f0.slice(0, 4), ly = l0.slice(0, 4);
    var header = '<header class="g2-hd">' +
      '<div class="g2-sc"><b>وزارة التعليم</b><span>متوسطة لبيد بن ربيعة</span><small>الخطط الذكية</small></div>' +
      '<div class="g2-ti"><h1>الخطة الفصلية للبرامج والفعاليات</h1>' +
      '<div class="g2-chips"><span class="g2-chip">' + TERM_NAMES[term] + '</span><span class="g2-chip">العام الدراسي 1448هـ (' + (fy === ly ? fy : fy + ' – ' + ly) + 'م)</span></div>' +
      '<p>من ' + longDate(f0) + ' إلى ' + longDate(l0) + ' · ' + weeks.length + ' أسبوعًا دراسيًا</p></div>' +
      '<div class="g2-st"><div><b>' + allItems.length + '</b><span>برنامجًا</span></div><div><b>' + weeks.length + '</b><span>أسبوعًا</span></div><small>تاريخ الإصدار: ' + longDate(todayISO()) + '</small></div>' +
      '</header>';
    var header2 = '<header class="g2-hd2"><b>متوسطة لبيد بن ربيعة</b><span>الخطة الفصلية للبرامج والفعاليات · ' + TERM_NAMES[term] + ' · 1448هـ (تابع)</span></header>';
    return groups.map(function (g, pi) {
      var isLast = pi === groups.length - 1;
      return '<section class="sr-pg g2"><div class="g2-in">' + (pi === 0 ? header : header2) + mainTable(g) + (isLast ? bandRest + notes : '') +
        '<div class="g2-ft"><div class="sr-lgs">' + legend(allItems) + '</div><span>يظهر كل برنامج في أسبوع بدايته، وتحته اسم المنفذ، ولونه يدل على الخطة' + (data.merged ? ' · دُمج ' + data.merged + ' برنامج متكرر' : '') + (groups.length > 1 ? ' · صفحة ' + (pi + 1) + ' من ' + groups.length : '') + '</span></div>' +
        '</div></section>';
    }).join('');
  }

  var CSS = '' +
    '#' + ID + '{position:fixed;inset:0;z-index:9999;background:#e9eef2;overflow:auto;font-family:"Tajawal","Segoe UI",Tahoma,sans-serif;direction:rtl}' +
    '.sr-bar{position:sticky;top:0;z-index:2;display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 16px;background:#0f3d44;color:#fff}' +
    '.sr-bar b{font-size:1rem;margin-inline-end:auto}' +
    '.sr-bar button,.sr-bar select{font:inherit;font-size:.85rem;border:0;border-radius:8px;padding:7px 14px;cursor:pointer}' +
    '.sr-bar button.p{background:#f0b429;color:#2b2000;font-weight:700}.sr-bar button.x{background:#ffffff22;color:#fff}' +
    '.sr-bar select{background:#fff;color:#14263a}' +
    '.sr-pls{position:relative}.sr-pop{position:fixed;z-index:100000;-webkit-transform:translateZ(0);min-width:280px;max-width:86vw;background:#fff;color:#14263a;border-radius:10px;box-shadow:0 8px 28px #0004;padding:8px;font-size:.85rem}' +
    '.sr-pop[hidden]{display:none}.sr-pop label{display:flex;align-items:center;gap:8px;padding:7px 8px;border-radius:7px;cursor:pointer}.sr-pop label:hover{background:#eef6f6}' +
    '.sr-pop label i{width:10px;height:10px;border-radius:50%;flex:none}.sr-pop input{accent-color:#0f8a94;width:16px;height:16px}' +
    '.sr-pa{display:flex;gap:6px;padding:2px 2px 8px;border-bottom:1px solid #dbe5e8;margin-bottom:4px}.sr-pa button{background:#eef6f6;color:#0f3d44;padding:5px 10px;font-size:.78rem}' +
    '.sr-sc{position:relative;flex:none;overflow:hidden}.sr-sc>.sr-pg{position:absolute;top:0;right:0;transform-origin:top right;margin:0}' +
    '.sr-zm{display:none;gap:6px}.sr-body{overflow-x:auto}' +
    '.sr-bar{z-index:20}.sr-pop{max-height:62vh;overflow:auto}.sr-body{position:relative;z-index:0;isolation:isolate}' +
    '@media (max-width:640px){.sr-zm{display:inline-flex}.sr-body{align-items:flex-start!important}.sr-bar{padding:8px 10px;gap:8px}.sr-bar b{flex:1 0 100%;font-size:.95rem}.sr-bar button,.sr-bar select{font-size:.8rem;padding:7px 10px}.sr-bar select{max-width:48%}.sr-pop{position:fixed;top:auto;inset-inline:10px;max-width:none;min-width:0;bottom:10px;max-height:70vh}}' +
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
    '.g2{padding:5mm 6mm 4mm}' +
    '.g2-in{display:flex;flex-direction:column;height:100%;transform-origin:top right}.g2-in>*{flex-shrink:0}' +
    '.g2-hd{display:grid;grid-template-columns:62mm 1fr 52mm;gap:4mm;align-items:center;background:#eeeeee;border-radius:3mm;padding:2.5mm 3mm 2.5mm 0;margin-bottom:2mm;position:relative;border-inline-start:8mm solid #a69a7c}' +
    '.g2-sc{display:flex;flex-direction:column;line-height:1.35;padding-inline-start:3mm}.g2-sc b{font-size:9pt;color:#4b6073}.g2-sc span{font-size:14pt;font-weight:800;color:#1f6f63}.g2-sc small{font-size:7.5pt;color:#6b7f90}' +
    '.g2-ti{text-align:center}.g2-ti h1{margin:0;font-size:19pt;color:#1f6f63;line-height:1.2}' +
    '.g2-chips{display:flex;justify-content:center;gap:3mm;margin:1.4mm 0}.g2-chip{background:#1f7a6c;color:#fff;font-weight:700;font-size:10pt;padding:.8mm 4mm;border-radius:5mm}' +
    '.g2-ti p{margin:0;font-size:8.5pt;color:#4b6073}' +
    '.g2-st{display:flex;flex-wrap:wrap;gap:1.6mm;text-align:center;align-content:center}.g2-st div{flex:1;background:#fff;border:.25mm solid #cdd9d6;border-radius:2mm;padding:.8mm 2mm}' +
    '.g2-st b{display:block;font-size:15pt;color:#1f6f63;line-height:1.1}.g2-st div span{font-size:7.5pt;color:#4b6073}.g2-st small{width:100%;font-size:7pt;color:#6b7f90;text-align:center}' +
    '.g2-measure .g2-b1{flex:none!important}.g2-measure .g2-main{height:auto!important}' +
    '.g2-hd2{display:flex;align-items:center;gap:4mm;background:#eeeeee;border-radius:2.5mm;border-inline-start:6mm solid #a69a7c;padding:2.2mm 4mm;margin-bottom:2mm}.g2-hd2 b{font-size:11pt;color:#1f6f63}.g2-hd2 span{font-size:8.5pt;color:#4b6073}' +
    '.g2-b1{flex:1 1 auto!important;display:flex;min-height:0}' +
    '.g2-t{width:100%;border-collapse:collapse;table-layout:fixed;direction:rtl;font-size:8pt}' +
    '.g2-main{height:100%}.g2-t+.g2-restn,.g2-rest{margin-top:1.5mm}' +
    '.g2-t th,.g2-t td{border:.25mm solid #b9cdc9;padding:1.2mm 1.6mm;vertical-align:top}' +
    '.g2-t col.g2-cl{width:15mm}.g2-t .g2-lb{background:#1f7a6c;color:#fff;font-size:8.5pt;text-align:center;vertical-align:middle;line-height:1.3}' +
    '.g2-t tr.g2-h th:not(.g2-lb){background:#1f7a6c;color:#fff;text-align:center;padding:1mm}.g2-h th b{font-size:13pt}' +
    '.g2-h th:not(.g2-lb):before{content:"الأسبوع ";font-size:8pt;font-weight:500}' +
    '.g2-dr,.g2-h{height:1px}.g2-er{height:auto}' +
    '.g2-dt{text-align:center;vertical-align:middle!important;line-height:1.45}.g2-dt span{display:block}.g2-dt .d1{font-size:7.5pt;font-weight:700;color:#24425a}.g2-dt .d2{font-size:6.6pt;color:#6b7f90}' +
    '.g2-ev ul{margin:0;padding:0;list-style:none}.g2-ev li{margin:0 0 1.6mm;line-height:1.3;position:relative;padding-inline-start:3.4mm;overflow-wrap:anywhere}' +
    '.g2-ev li i{position:absolute;inset-inline-start:0;top:1.2mm;width:2mm;height:2mm;border-radius:50%}' +
    '.g2-ev li b{color:#14263a;font-size:8.6pt}.g2-ev li em{font-style:normal;color:#fff;background:#7f9a96;font-size:6.2pt;padding:.1mm 1.2mm;border-radius:1mm;margin-inline-start:1.2mm;white-space:nowrap}' +
    '.g2-ev li .ow{display:block;color:#4b6073;font-size:7.4pt}' +
    '.g2-none{text-align:center;color:#a0b3b0;font-size:7.4pt;vertical-align:middle!important}' +
    '.g2-rest .g2-h th:not(.g2-lb){padding:.5mm}.g2-rest .g2-h th b{font-size:9pt}.g2-rest .g2-dt .d1{font-size:6pt}.g2-rest .g2-dt .d2{font-size:5.4pt}.g2-rest td,.g2-rest th{padding:.6mm .8mm}' +
    '.g2-restn{margin:.8mm 0 0;font-size:7.4pt;color:#4b6073;text-align:center}' +
    '.g2-note{margin:1.6mm 0 0;font-size:8pt;color:#24425a;line-height:1.7}.g2-note b{color:#1f6f63}.g2-note span{display:inline-block;margin-inline-start:3mm;font-weight:700}' +
    '.g2-note i{display:inline-block;width:2mm;height:2mm;border-radius:50%;margin-inline-end:1mm}.g2-note small{font-weight:400;color:#4b6073}' +
    '.g2-ft{padding-top:1mm;margin-top:1.2mm;font-size:6.6pt;color:#6b7f90;border-top:.25mm solid #cdd9d6}.g2-ft .sr-lgs{margin-bottom:.6mm;font-size:7.4pt}' +
    '.sr-empty{background:#fff;padding:30px;border-radius:12px}' +
    '@media print{@page{size:A4 landscape;margin:0}' +
    'body.sr-open>*:not(#' + ID + '){display:none!important}' +
    '#' + ID + '{position:static;background:#fff;overflow:visible}.sr-bar{display:none}' +
    '.sr-body{padding:0;gap:0;display:block}.sr-pg{box-shadow:none;margin:0;width:297mm;height:209.5mm}' +
    '.sr-pop{display:none!important}' +
    '.sr-sc{width:auto!important;height:auto!important;overflow:visible;position:static}.sr-sc>.sr-pg{position:static!important;transform:none!important}' +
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
      '<div class="sr-pls"><button type="button" class="x" id="sr-plb" aria-expanded="false"></button><div class="sr-pop" id="sr-pop" hidden></div></div>' +
      '<select id="sr-model" aria-label="النموذج"><option value="1">النموذج الأول: جدول الأسابيع</option><option value="2">النموذج الثاني: بطاقات الأسابيع</option></select>' +
      '<span class="sr-zm"><button type="button" class="x" id="sr-zo" aria-label="تصغير">−</button><button type="button" class="x" id="sr-zi" aria-label="تكبير">+</button></span>' +
      '<button type="button" class="p" id="sr-print">طباعة / حفظ PDF</button>' +
      '<button type="button" class="x" id="sr-close" aria-label="إغلاق">إغلاق ✕</button></div>' +
      '<div class="sr-body" id="sr-body"></div>';
    document.body.appendChild(ov);
    document.body.classList.add('sr-open');
    var sel = ov.querySelector('#sr-term');
    sel.value = String(t);
    var plans = (typeof PL !== 'undefined' ? PL : []).filter(function (x) { return x && x.id != null; });
    var plb = ov.querySelector('#sr-plb'), pop = ov.querySelector('#sr-pop');
    var FUN = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px;margin-inline-end:5px"><path d="M3 5h18l-7 8v6l-4-2v-4z"/></svg>';
    var chosen = function () { return SELPLANS || plans.map(function (x) { return String(x.id); }); };
    var label = function () { var n = chosen().length; plb.innerHTML = FUN + 'الخطط: ' + (n === plans.length ? 'الكل' : n + ' من ' + plans.length) + ' ▾'; };
    var drawPop = function () {
      var c = chosen();
      pop.innerHTML = '<div class="sr-pa"><button type="button" data-all="1">تحديد الكل</button><button type="button" data-all="0">إلغاء الكل</button></div>' +
        plans.map(function (x) {
          return '<label><input type="checkbox" value="' + esc(x.id) + '"' + (c.indexOf(String(x.id)) >= 0 ? ' checked' : '') + '><i style="background:' + planColor(x.id) + '"></i>' + esc(x.name) + '</label>';
        }).join('');
    };
    var setSel = function (arr) { SELPLANS = arr.length === plans.length ? null : arr; label(); drawPop(); draw(); };
    pop.onchange = function () { setSel([].slice.call(pop.querySelectorAll('input:checked')).map(function (i) { return i.value; })); };
    pop.onclick = function (e) { var b = e.target.closest('[data-all]'); if (b) setSel(b.getAttribute('data-all') === '1' ? plans.map(function (x) { return String(x.id); }) : []); };
    ov.appendChild(pop);
    plb.onclick = function (e) {
      e.stopPropagation();
      pop.hidden = !pop.hidden;
      plb.setAttribute('aria-expanded', String(!pop.hidden));
      if (!pop.hidden && window.innerWidth > 640) {
        var r = plb.getBoundingClientRect();
        pop.style.top = (r.bottom + 6) + 'px';
        pop.style.right = Math.max(8, window.innerWidth - r.right) + 'px';
        pop.style.left = 'auto';
      }
    };
    ov.addEventListener('click', function (e) { if (!e.target.closest('.sr-pls') && !e.target.closest('#sr-pop')) { pop.hidden = true; plb.setAttribute('aria-expanded', 'false'); } });
    var mdl = ov.querySelector('#sr-model');
    mdl.value = String(model || 1);
    var draw = function () { ov.querySelector('#sr-body').innerHTML = (+mdl.value === 2 ? reportHTML2 : reportHTML)(+sel.value); };
    sel.onchange = draw; mdl.onchange = draw;
    var draw0 = draw;
    draw = function () {
      var body = ov.querySelector('#sr-body');
      if (+mdl.value === 2) {
        var n = 1, z;
        do { body.innerHTML = reportHTML2(+sel.value, n); z = fit(); n++; } while (z < .85 && n <= 4);
      } else { draw0(); fit(); }
      scalePages();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fit(); scalePages(); });
    };
    sel.onchange = draw; mdl.onchange = draw;
    ZM = 1;
    ov.querySelector('#sr-zi').onclick = function () { ZM = Math.min(4, ZM * 1.4); scalePages(); };
    ov.querySelector('#sr-zo').onclick = function () { ZM = Math.max(1, ZM / 1.4); scalePages(); };
    ov.querySelector('#sr-print').onclick = function () { window.print(); };
    var close = function () { ov.remove(); document.body.classList.remove('sr-open'); document.removeEventListener('keydown', onKey); };
    var onKey = function (e) { if (e.key === 'Escape') close(); };
    ov.querySelector('#sr-close').onclick = close;
    document.addEventListener('keydown', onKey);
    label(); drawPop();
    draw();
  }

  /* ملاءمة الجوال: تصغير الصفحة A4 على الشاشة لتناسب العرض (الطباعة تبقى بحجمها الحقيقي) */
  var ZM = 1;
  var PW = 297 / 25.4 * 96, PH = 209 / 25.4 * 96;
  function scalePages() {
    var ov = document.getElementById(ID);
    if (!ov) return;
    var body = ov.querySelector('.sr-body');
    if (!body) return;
    var z = Math.min(1, (ov.clientWidth - 20) / PW) * ZM;
    body.querySelectorAll('.sr-pg').forEach(function (pg) {
      var sc = pg.parentNode;
      if (!sc || !sc.classList || !sc.classList.contains('sr-sc')) {
        sc = document.createElement('div');
        sc.className = 'sr-sc';
        pg.parentNode.insertBefore(sc, pg);
        sc.appendChild(pg);
      }
      sc.style.width = (PW * z) + 'px';
      sc.style.height = (PH * z) + 'px';
      pg.style.transform = z < 1 ? 'scale(' + z + ')' : '';
    });
  }
  window.addEventListener('resize', scalePages);
  window.addEventListener('beforeprint', function () { var o = document.getElementById(ID); if (o) o.classList.add('sr-printing'); });
  window.addEventListener('afterprint', function () { var o = document.getElementById(ID); if (o) o.classList.remove('sr-printing'); });

  /* يضغط محتوى النموذج الثاني تدريجيًا حتى يتسع في الصفحة فلا يتداخل مع التذييل أو يُقص */
  function fit() {
    var minZ = 1;
    document.querySelectorAll('#' + ID + ' .g2').forEach(function (pg) {
      var inn = pg.querySelector('.g2-in');
      if (!inn) return;
      inn.style.zoom = '';
      inn.classList.add('g2-measure');
      inn.style.height = 'auto';
      var cs = getComputedStyle(pg), avail = pg.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 16, z = .96, n = 0;
      inn.style.zoom = z;
      while (inn.scrollHeight * z > avail && z > .35 && n++ < 70) { z -= .02; inn.style.zoom = z; }
      if (z < minZ) minZ = z;
      inn.style.height = '';
      inn.classList.remove('g2-measure');
    });
    return minZ;
  }
  window.addEventListener('beforeprint', fit);
  window.SP_semesterReportFit = fit;
  window.SP_semesterReport = open;
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-semrep]');
    if (b) { e.preventDefault(); open(b.getAttribute('data-semrep') || 1, b.getAttribute('data-model') || 1); }
  });
})();
