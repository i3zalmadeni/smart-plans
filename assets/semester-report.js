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

  /* نافذتان: «ملف الخطة» (يُعدّ للتخطيط)، و«المتابعة والإنجاز» (يتغير مع التنفيذ) */
  var GROUPS = {
    term: { title: 'ملف الخطة', models: [[5, 'ملف الخطة'], [2, 'توزيع البرامج على الأسابيع'], [6, 'الخطة الشاملة']] },
    ach: { title: 'المتابعة والإنجاز', models: [[9, 'التقرير الأسبوعي'], [4, 'ملف متابعة الخطة'], [10, 'متابعة الخطة حسب المجال'], [7, 'تقرير إنجاز الخطة'], [11, 'إنجاز الخطة حسب المجال'], [8, 'تقرير إنجاز الخطة الشاملة (الختامي)']] }
  };
  function groupOf(model) { return GROUPS.ach.models.some(function (m) { return m[0] === +model; }) ? GROUPS.ach : GROUPS.term; }

  /* المسموح بعرضه للمستخدم: المسؤول يرى الكل، ومنسق الخطة خططه، والمنفذ برامجه؛ وعند تعذّر التحقق لا يُعرض شيء */
  function scope() { return window.SP_achievement ? window.SP_achievement.scope() : { kind: 'none', label: '' }; }
  function visP() {
    var sc = scope(), all = typeof P !== 'undefined' ? P : [];
    return sc.kind === 'full' ? all : all.filter(function (p) { return sc.kind !== 'none' && window.SP_achievement.allowed(sc, p); });
  }
  function visPL() {
    var all = (typeof PL !== 'undefined' ? PL : []).filter(function (x) { return x && x.id != null; });
    if (scope().kind === 'full') return all;
    var ids = {}; visP().forEach(function (p) { ids[String(p.plan_id)] = 1; });
    return all.filter(function (x) { return ids[String(x.id)]; });
  }

  /* يبني بيانات الفصل: أسابيعه والبرامج الداخلة فيه */
  function build(term) {
    var weeks = (DATA.weeks || []).filter(function (w) { return +w.term === +term; });
    if (!weeks.length) return null;
    var first = weeks[0].start_date, last = weeks[weeks.length - 1].end_date;
    var scheduled = [], yearLong = [];
    visP().forEach(function (p) {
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

  /* ---------- النموذج الرابع: تقرير الخطة (منسق الخطة، إحصائيات، البرامج المنفذة وغير المنفذة) ---------- */
  function progState(p) {
    try { if (typeof stat === 'function') return stat(p); } catch (e) { /* ignore */ }
    return window.CD_DS ? window.CD_DS(p) : p.status;
  }
  function reportHTML4(term) {
    var data = build(term);
    if (!data) return '<div class="sr-empty">لا توجد أسابيع مسجلة لهذا الفصل.</div>';
    var today = todayISO();
    var items = data.scheduled.map(function (r) { return { p: r.p, s: r.s, e: r.e }; })
      .concat(data.yearLong.map(function (p) { return { p: p, s: '', e: '', year: true }; }));
    var plans = visPL();
    var f0 = data.weeks[0].start_date, l0 = data.weeks[data.weeks.length - 1].end_date;
    var fy = f0.slice(0, 4), ly = l0.slice(0, 4);
    var out = [];
    plans.forEach(function (pl) {
      var mine = items.filter(function (it) { return String(it.p.plan_id) === String(pl.id); });
      if (!mine.length) return;
      var done = [], todo = [];
      mine.forEach(function (it) {
        var st = progState(it.p);
        if (st === 'مكتمل') { it.tag = ''; done.push(it); return; }
        it.tag = st === 'قيد التنفيذ' ? 'قيد التنفيذ' : (it.e && it.e < today ? 'متأخر' : 'لم يبدأ');
        todo.push(it);
      });
      var late = todo.filter(function (x) { return x.tag === 'متأخر'; }).length;
      var prog = todo.filter(function (x) { return x.tag === 'قيد التنفيذ'; }).length;
      var execs = {};
      mine.forEach(function (it) { execs[ownerName(it.p)] = 1; });
      var pct = Math.round(done.length / mine.length * 100);
      var coord = String(pl.owner || '').trim() || 'غير محدد';
      var col = planColor(pl.id);
      var allP = visP().filter(function (x) { return String(x.plan_id) === String(pl.id) && x.status !== 'ملغي'; });
      var starts = allP.map(startOf).filter(Boolean).sort(), ends = allP.map(endOf).filter(Boolean).sort();
      var pS = starts[0] || '', pE = ends[ends.length - 1] || '';
      var span = pS && pE ? Math.max(1, Math.ceil((new Date(pE) - new Date(pS)) / 604800000)) : 0;
      var role = window.CD_role && coord !== 'غير محدد' ? window.CD_role(coord) : '';
      var av = coord === 'غير محدد' ? '<span class="g4-av0">—</span>' : (window.CD_avatar ? window.CD_avatar(coord, 64) : '<span class="g4-av0">' + esc(coord.charAt(0)) + '</span>');
      var dm4 = {}; allP.forEach(function (x) { if (x.domain) dm4[x.domain] = (dm4[x.domain] || 0) + 1; });
      var desc = String(pl.desc || '').trim() || planDesc(pl, allP, Object.keys(execs).length, Object.keys(dm4).sort(function (a, b) { return dm4[b] - dm4[a]; }));
      var info = '<section class="g4-info">' +
        '<div class="g4-who"><span class="g4-av">' + av + '</span><div><small>منسق الخطة</small><b>' + esc(coord) + '</b>' + (role ? '<em>' + esc(role) + '</em>' : '') + '</div></div>' +
        '<div class="g4-ds"><small>وصف الخطة</small><p' + (desc ? '' : ' class="no"') + '>' + (desc ? esc(desc) : 'لم يُكتب وصف لهذه الخطة بعد.') + '</p></div>' +
        '<div class="g4-pd"><div><small>بداية الخطة</small><b>' + (pS ? longDate(pS) : 'غير محدد') + '</b></div><div><small>نهاية الخطة</small><b>' + (pE ? longDate(pE) : 'غير محدد') + '</b></div>' +
        (span ? '<span>' + span + ' أسبوعًا تقريبًا</span>' : '') + '</div></section>';
      var when = function (it) { return it.year ? 'طوال العام' : (it.s === it.e ? dmy(it.s) : dmy(it.s) + ' – ' + dmy(it.e)); };
      var row = function (it, k, isDone) {
        return '<tr><td class="g4-n">' + (k + 1) + '</td><td class="g4-pn">' + esc(it.p.name) + '</td><td class="g4-po">' + esc(ownerName(it.p)) + '</td><td class="g4-pw">' + when(it) +
          (isDone ? '' : (it.tag ? ' <em class="g4-tg ' + (it.tag === 'متأخر' ? 'late' : it.tag === 'قيد التنفيذ' ? 'now' : 'new') + '">' + it.tag + '</em>' : '')) + '</td></tr>';
      };
      var list = function (arr, from, to, isDone, title, cls, emptyMsg, total) {
        var rows = arr.slice(from, to).map(function (it, k) { return row(it, from + k, isDone); }).join('');
        if (!rows) rows = '<tr><td colspan="4" class="g4-em">' + emptyMsg + '</td></tr>';
        return '<div class="g4-col ' + cls + '"><div class="g4-ch"><b>' + title + '</b><span>' + total + '</span></div>' +
          '<table class="g4-lt"><colgroup><col class="a"><col class="b"><col class="c"><col class="d"></colgroup><thead><tr><th>#</th><th>البرنامج</th><th>المنفذ</th><th>الفترة</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
      };
      var R1 = 11, R2 = 26;
      var maxLen = Math.max(done.length, todo.length);
      var extra = Math.max(0, Math.ceil((maxLen - R1) / R2));
      var total = 1 + extra;
      var ring = '<svg class="g4-ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.9" fill="none" stroke="#dfe9e7" stroke-width="3.6"/>' +
        '<circle cx="18" cy="18" r="15.9" fill="none" stroke="#1f7a6c" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="' + pct + ' 100" transform="rotate(-90 18 18)"/>' +
        '<text x="18" y="21.2" text-anchor="middle" font-size="9" font-weight="800" fill="#1f6f63">' + pct + '%</text></svg>';
      var tile = function (n, l, c) { return '<div class="g4-tl' + (c ? ' ' + c : '') + '"><b>' + n + '</b><span>' + l + '</span></div>'; };
      var head1 = '<header class="g4-hd" style="--pc:' + col + '">' +
        '<div class="g2-sc"><b>وزارة التعليم</b><span>متوسطة لبيد بن ربيعة</span><small>الخطط الذكية</small></div>' +
        '<div class="g4-ti"><small>ملف متابعة الخطة</small><h1>' + esc(pl.name) + '</h1>' +
        '<div class="g2-chips"><span class="g2-chip g4-co">' + esc(pl.year || '1448هـ') + '</span><span class="g2-chip">' + TERM_NAMES[term] + '</span></div></div>' +
        '<div class="g4-dt"><b>1448هـ</b><span>' + (fy === ly ? fy : fy + ' – ' + ly) + 'م</span><small>تاريخ الإصدار: ' + longDate(today) + '</small></div></header>' + info +
        '<section class="g4-stats">' + ring +
        tile(mine.length, 'إجمالي البرامج') + tile(done.length, 'منفذة', 'ok') + tile(todo.length, 'غير منفذة', 'wr') +
        tile(prog, 'قيد التنفيذ') + tile(late, 'متأخرة', late ? 'bad' : '') + tile(Object.keys(execs).length, 'عدد المنفذين') + '</section>';
      var head2 = '<header class="g2-hd2" style="border-inline-start-color:' + col + '"><b>' + esc(pl.name) + '</b><span>منسق الخطة: ' + esc(coord) + ' · ' + TERM_NAMES[term] + ' · 1448هـ (تابع)</span></header>';
      for (var pi = 0; pi < total; pi++) {
        var from = pi === 0 ? 0 : R1 + (pi - 1) * R2, to = pi === 0 ? R1 : from + R2;
        out.push('<section class="sr-pg g2 g4"><div class="g2-in">' + (pi === 0 ? head1 : head2) +
          '<div class="g4-cols">' +
          list(done, from, to, true, 'البرامج المنفذة', 'ok', 'لا توجد برامج منفذة حتى الآن', done.length) +
          list(todo, from, to, false, 'البرامج غير المنفذة', 'wr', 'جميع برامج الخطة منفذة', todo.length) + '</div>' +
          '<div class="g2-ft"><span>المنفذ: برنامج وُثّق تنفيذه واعتُمد تقريره · غير المنفذ: ما عدا ذلك' + (total > 1 ? ' · صفحة ' + (pi + 1) + ' من ' + total : '') + '</span></div>' +
          '</div></section>');
      }
    });
    return out.length ? out.join('') : '<div class="sr-empty">لا توجد برامج للخطط المختارة في هذا الفصل.</div>';
  }

  /* ---------- النموذج العاشر: متابعة الخطة حسب المجال (ملخص المجالات ثم صفحات كل مجال) ---------- */
  function domOf(p) { return String(p.domain || '').trim() || 'بلا مجال'; }
  var DOM_COLS = ['#1f7a6c', '#2b6fa8', '#8a5a9e', '#b36b05', '#a8434f', '#4d7c2f', '#0f7c8c', '#5b6b9a'];
  function reportDomains(term, only) {
    var data = build(term);
    if (!data) return '<div class="sr-empty">لا توجد أسابيع مسجلة لهذا الفصل.</div>';
    var today = todayISO(), termName = TERM_NAMES[term];
    var items = data.scheduled.map(function (r) { return { p: r.p, s: r.s, e: r.e }; })
      .concat(data.yearLong.map(function (p) { return { p: p, s: '', e: '', year: true }; }));
    var map = {};
    items.forEach(function (it) {
      var st = progState(it.p); it.done = st === 'مكتمل';
      it.tag = it.done ? '' : st === 'قيد التنفيذ' ? 'قيد التنفيذ' : (it.e && it.e < today ? 'متأخر' : 'لم يبدأ');
      var k = domOf(it.p); (map[k] = map[k] || []).push(it);
    });
    var keys = Object.keys(map).sort(function (a, b) { return map[b].length - map[a].length || a.localeCompare(b); });
    if (only) keys = keys.filter(function (k) { return k === only; });
    if (!keys.length) return '<div class="sr-empty">لا توجد برامج مطابقة لاختيارك في هذا الفصل.</div>';
    var num = function (arr, t) { return arr.filter(function (x) { return x.tag === t; }).length; };
    var tile = function (n, l, c) { return '<div class="g4-tl' + (c ? ' ' + c : '') + '"><b>' + n + '</b><span>' + l + '</span></div>'; };
    var ring = function (pct) {
      return '<svg class="g4-ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.9" fill="none" stroke="#dfe9e7" stroke-width="3.6"/>' +
        '<circle cx="18" cy="18" r="15.9" fill="none" stroke="#1f7a6c" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="' + pct + ' 100" transform="rotate(-90 18 18)"/>' +
        '<text x="18" y="21.2" text-anchor="middle" font-size="9" font-weight="800" fill="#1f6f63">' + pct + '%</text></svg>';
    };
    var stats = function (arr) {
      var d = arr.filter(function (x) { return x.done; }).length, late = num(arr, 'متأخر'), execs = {};
      arr.forEach(function (it) { execs[ownerName(it.p)] = 1; });
      return '<section class="g4-stats">' + ring(Math.round(d / arr.length * 100)) + tile(arr.length, 'إجمالي البرامج') + tile(d, 'منفذة', 'ok') + tile(arr.length - d, 'غير منفذة', 'wr') +
        tile(num(arr, 'قيد التنفيذ'), 'قيد التنفيذ') + tile(late, 'متأخرة', late ? 'bad' : '') + tile(Object.keys(execs).length, 'عدد المنفذين') + '</section>';
    };
    var header = function (title, col) {
      return '<header class="g4-hd" style="--pc:' + col + '"><div class="g2-sc"><b>وزارة التعليم</b><span>متوسطة لبيد بن ربيعة</span><small>الخطط الذكية</small></div>' +
        '<div class="g4-ti"><small>متابعة الخطة حسب المجال</small><h1>' + esc(title) + '</h1><div class="g2-chips"><span class="g2-chip g4-co">1448هـ</span><span class="g2-chip">' + termName + '</span></div></div>' +
        '<div class="g4-dt"><b>1448هـ</b><small>تاريخ الإصدار: ' + longDate(today) + '</small></div></header>';
    };
    var foot = function (extra) { return '<div class="g2-ft"><span>المنفذ: برنامج وُثّق تنفيذه واعتُمد تقريره · غير المنفذ: ما عدا ذلك' + extra + '</span></div>'; };
    var page = function (html) { return '<section class="sr-pg g2 g4 g10"><div class="g2-in">' + html + '</div></section>'; };
    var out = [];
    if (!only) {
      var all = [];
      keys.forEach(function (k) { all = all.concat(map[k]); });
      out.push(page(header('ملخص المجالات', '#1f7a6c') + stats(all) +
        '<div class="g4-col ok"><div class="g4-ch"><b>المجالات</b><span>' + keys.length + '</span></div><table class="g4-lt g10-sm"><colgroup><col class="a"><col class="b"><col class="n"><col class="n"><col class="n"><col class="n"><col class="n"><col class="p"></colgroup>' +
        '<thead><tr><th>#</th><th>المجال</th><th>البرامج</th><th>المنفذة</th><th>قيد التنفيذ</th><th>متأخرة</th><th>لم تبدأ</th><th>نسبة الإنجاز</th></tr></thead><tbody>' +
        keys.map(function (k, i) {
          var a = map[k], d = a.filter(function (x) { return x.done; }).length, pc = Math.round(d / a.length * 100);
          return '<tr><td class="g4-n">' + (i + 1) + '</td><td class="g4-pn">' + esc(k) + '</td><td>' + a.length + '</td><td>' + d + '</td><td>' + num(a, 'قيد التنفيذ') + '</td><td>' + num(a, 'متأخر') + '</td><td>' + num(a, 'لم يبدأ') + '</td><td><span class="g5-pb"><i style="width:' + pc + '%"></i></span> <small>' + pc + '%</small></td></tr>';
        }).join('') + '</tbody></table></div>' + foot('')));
    }
    var when = function (it) { return it.year ? 'طوال العام' : (it.s === it.e ? dmy(it.s) : dmy(it.s) + ' – ' + dmy(it.e)); };
    keys.forEach(function (k, ki) {
      var mine = map[k], done = mine.filter(function (x) { return x.done; }), todo = mine.filter(function (x) { return !x.done; });
      var col = DOM_COLS[ki % DOM_COLS.length];
      var list = function (arr, from, to, title, cls, emptyMsg) {
        var rows = arr.slice(from, to).map(function (it, i) {
          return '<tr><td class="g4-n">' + (from + i + 1) + '</td><td class="g4-pn">' + esc(it.p.name) + '<small class="g10-pl">' + esc(planName(it.p)) + '</small></td><td class="g4-po">' + esc(ownerName(it.p)) + '</td><td class="g4-pw">' + when(it) +
            (it.tag ? ' <em class="g4-tg ' + (it.tag === 'متأخر' ? 'late' : it.tag === 'قيد التنفيذ' ? 'now' : 'new') + '">' + it.tag + '</em>' : '') + '</td></tr>';
        }).join('') || '<tr><td colspan="4" class="g4-em">' + emptyMsg + '</td></tr>';
        return '<div class="g4-col ' + cls + '"><div class="g4-ch"><b>' + title + '</b><span>' + arr.length + '</span></div>' +
          '<table class="g4-lt"><colgroup><col class="a"><col class="b"><col class="c"><col class="d"></colgroup><thead><tr><th>#</th><th>البرنامج والخطة</th><th>المنفذ</th><th>الفترة</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
      };
      var R1 = 10, R2 = 14, maxLen = Math.max(done.length, todo.length), total = 1 + Math.max(0, Math.ceil((maxLen - R1) / R2));
      for (var pi = 0; pi < total; pi++) {
        var from = pi === 0 ? 0 : R1 + (pi - 1) * R2, to = pi === 0 ? R1 : from + R2;
        out.push(page((pi === 0 ? header(k, col) + stats(mine) : '<header class="g2-hd2" style="border-inline-start-color:' + col + '"><b>' + esc(k) + '</b><span>' + termName + ' · 1448هـ (تابع)</span></header>') +
          '<div class="g4-cols">' + list(done, from, to, 'البرامج المنفذة', 'ok', 'لا توجد برامج منفذة حتى الآن') + list(todo, from, to, 'البرامج غير المنفذة', 'wr', 'جميع برامج المجال منفذة') + '</div>' +
          foot(total > 1 ? ' · صفحة ' + (pi + 1) + ' من ' + total : '')));
      }
    });
    return out.join('');
  }

  /* ---------- النموذج التاسع: التقرير الأسبوعي للخطة (صفحة لكل خطة في أسبوع مختار) ---------- */
  function currentWeek(weeks) {
    var t = todayISO(), past = weeks.filter(function (w) { return w.start_date <= t; });
    return past.length ? past[past.length - 1].number : weeks[0].number;
  }
  function reportWeekly(term, num) {
    var data = build(term);
    if (!data) return '<div class="sr-empty">لا توجد أسابيع مسجلة لهذا الفصل.</div>';
    var weeks = data.weeks, i = 0;
    weeks.forEach(function (w, k) { if (+w.number === +num) i = k; });
    var w = weeks[i], nx = weeks[i + 1], today = todayISO(), termName = TERM_NAMES[term];
    var out = [];
    visPL().filter(function (x) { return !SELPLANS || SELPLANS.indexOf(String(x.id)) >= 0; }).forEach(function (pl) {
      var mine = data.scheduled.filter(function (r) { return String(r.p.plan_id) === String(pl.id); })
        .map(function (r) { var st = progState(r.p); return { p: r.p, s: r.s, e: r.e, done: st === 'مكتمل', st: st }; });
      if (!mine.length) return;
      mine.forEach(function (it) { it.tag = it.done ? 'منفذ' : it.st === 'قيد التنفيذ' ? 'قيد التنفيذ' : (it.e < today ? 'متأخر' : 'لم يبدأ'); });
      var now = mine.filter(function (it) { return it.s <= w.end_date && it.e >= w.start_date; });
      var late = mine.filter(function (it) { return !it.done && it.e < w.start_date; });
      var next = nx ? mine.filter(function (it) { return it.s >= nx.start_date && it.s <= nx.end_date; }) : [];
      var doneN = now.filter(function (x) { return x.done; }).length;
      var when = function (it) { return it.s === it.e ? dmy(it.s) : dmy(it.s) + ' – ' + dmy(it.e); };
      var cls = { 'منفذ': 'ok', 'متأخر': 'late', 'قيد التنفيذ': 'now', 'لم يبدأ': 'new' };
      var table = function (title, kind, arr, msg) {
        var rows = arr.map(function (it, k) {
          return '<tr><td class="g4-n">' + (k + 1) + '</td><td class="g4-pn">' + esc(it.p.name) + '</td><td class="g4-po">' + esc(ownerName(it.p)) + '</td><td class="g4-pw">' + when(it) +
            '</td><td class="g9-st"><em class="g4-tg ' + cls[it.tag] + '">' + it.tag + '</em></td></tr>';
        }).join('') || '<tr><td colspan="5" class="g4-em">' + msg + '</td></tr>';
        return '<div class="g4-col ' + kind + '"><div class="g4-ch"><b>' + title + '</b><span>' + arr.length + '</span></div>' +
          '<table class="g4-lt g9-lt"><colgroup><col class="a"><col class="b"><col class="c"><col class="d"><col class="e"></colgroup><thead><tr><th>#</th><th>البرنامج</th><th>المنفذ</th><th>الفترة</th><th>الحالة</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
      };
      var tile = function (n, l, c) { return '<div class="g4-tl' + (c ? ' ' + c : '') + '"><b>' + n + '</b><span>' + l + '</span></div>'; };
      var coord = String(pl.owner || '').trim() || 'غير محدد', asst = String(pl.assistant || '').trim();
      out.push('<section class="sr-pg g2 g4 g9"><div class="g2-in">' +
        '<header class="g4-hd" style="--pc:' + planColor(pl.id) + '"><div class="g2-sc"><b>وزارة التعليم</b><span>متوسطة لبيد بن ربيعة</span><small>الخطط الذكية</small></div>' +
        '<div class="g4-ti"><small>التقرير الأسبوعي للخطة</small><h1>' + esc(pl.name) + '</h1><div class="g2-chips"><span class="g2-chip g4-co">الأسبوع ' + w.number + '</span><span class="g2-chip">' + termName + '</span></div></div>' +
        '<div class="g4-dt"><b>الأسبوع ' + w.number + '</b><span>' + dmy(w.start_date) + ' – ' + dmy(w.end_date) + '</span><small>تاريخ الإصدار: ' + longDate(today) + '</small></div></header>' +
        '<div class="g9-who"><span>منسق الخطة: <b>' + esc(coord) + '</b></span>' + (asst ? '<span>المساند: <b>' + esc(asst) + '</b></span>' : '') + '</div>' +
        '<section class="g4-stats">' + tile(now.length, 'برامج الأسبوع') + tile(doneN, 'المنفذ منها', 'ok') + tile(now.length - doneN, 'المتبقي', 'wr') + tile(late.length, 'متأخر من أسابيع سابقة', late.length ? 'bad' : '') + tile(next.length, 'تبدأ الأسبوع القادم') + '</section>' +
        '<div class="g9-now">' + table('برامج هذا الأسبوع', 'ok', now, 'لا توجد برامج مجدولة في هذا الأسبوع.') + '</div>' +
        '<div class="g4-cols">' + table('المتأخرة من أسابيع سابقة', 'bad', late, 'لا توجد برامج متأخرة.') + table('القادم في الأسبوع التالي', 'wr', next, nx ? 'لا توجد برامج تبدأ الأسبوع القادم.' : 'هذا آخر أسابيع الفصل.') + '</div>' +
        '<div class="g2-ft"><span>حالة كل برنامج كما هي يوم الإصدار · المنفذ: برنامج وُثّق تنفيذه واعتُمد تقريره</span></div></div></section>');
    });
    return out.join('') || '<div class="sr-empty">لا توجد برامج مجدولة في الخطط المختارة.</div>';
  }

  /* ---------- النموذج الخامس: ملف الخطة المتكامل ---------- */
  function lines5(t) { return String(t || '').split(/\r?\n/).map(function (x) { return x.replace(/^[\s\-•*\d.)(]+\s*(?=\S)/, function (m) { return /^\s*[\-•*]/.test(m) ? '' : m; }).trim(); }).filter(Boolean); }
  function plain5(t) { return String(t || '').split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean); }
  function member5(line) {
    var m = line.split(/\s+[—–-]\s+|\s*—\s*/);
    return { name: (m[0] || '').trim(), role: m.slice(1).join(' — ').trim() };
  }
  function avatar5(name, px) {
    if (window.CD_avatar) return window.CD_avatar(name, px);
    return '<span class="g5-ini">' + esc(String(name).charAt(0)) + '</span>';
  }

  function outs5(p) {
    var a = String(p.expected_outputs || p.required_evidence || p.indicator || '').split(/[؛;\n]+/).map(function (x) { return x.trim(); }).filter(Boolean);
    return a.length ? '<ul>' + a.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '<span class="g5-na">—</span>';
  }
  var DOMX = {
    'التعليم والتعلم': ['تطبيق استراتيجيات التدريس الحديثة والتعلم الإلكتروني', 'ضعف تفاوت أداء المعلمين في توظيف الاستراتيجيات خلال الحصص'],
    'نواتج التعلم': ['ربط البرامج بنتائج الاختبارات الوطنية (نافس) والتقويم المستمر', 'تأخر ظهور أثر البرامج في نتائج الطلاب مقارنة بزمن الخطة'],
    'الإدارة المدرسية': ['استثمار المنصات الرقمية في المتابعة وصنع القرار المبني على البيانات', 'كثرة المهام الإدارية المتزامنة على الفريق'],
    'البيئة المدرسية': ['تحسين المرافق بالتعاون مع الإدارة والمدرسة المجاورة', 'محدودية الفناء والمرافق وتأخر الصيانة'],
    'الشراكة المجتمعية': ['إبرام شراكات مع الجهات المجتمعية وأولياء الأمور', 'الاعتماد على التزام أطراف خارجية في المواعيد'],
    'الأنشطة المدرسية': ['تنوع الأنشطة غير الصفية ونوادي الموهبة والإبداع', 'تزاحم الأنشطة مع الحصص والاختبارات'],
    'التنمية المهنية': ['برامج التنمية المهنية والرخصة المهنية للمعلمين', 'ضيق وقت المعلمين لحضور البرامج التدريبية'],
    'القيم والانضباط': ['تعزيز القيم والانضباط عبر برامج التحفيز والشراكة مع الأسرة', 'استمرار بعض سلوكيات الغياب والتأخر'],
    'الأمن والسلامة': ['ترسيخ ثقافة السلامة وخطط الإخلاء والتدريب عليها', 'الحاجة إلى تجهيزات وصيانة دورية لأدوات السلامة']
  };
  function sitFacts(progs) {
    var st = [], wk = [], seen = {};
    progs.forEach(function (x) {
      var t = String(x.p.need_desc || '').replace(/^\s*الوضع الوارد\s*[:：]\s*/, '').trim();
      if (!t || seen[t] || /ورد في خانة/.test(t)) return; seen[t] = 1;
      var short = t.split(/\s+/).slice(0, 14).join(' ');
      if (/جزئي|تدني|لا (يوجد|تمتلك|توجد)|تفتقد|ضعف|قصور/.test(t)) wk.push(short); else st.push(short);
    });
    return { s: st.slice(0, 2), w: wk.slice(0, 3) };
  }
  function planDesc(pl, progs, execsN, domList) {
    var d = domList.slice(0, 3).join(' و');
    var t = 'تضم ' + progs.length + ' برنامجًا ينفذها ' + execsN + ' منفذين' + (d ? ' في مجالات ' + d : '') + '، لتحقيق أهداف «' + pl.name + '» ومتابعة أثرها في المدرسة.';
    return t.split(/\s+/).slice(0, 30).join(' ');
  }
  function reportHTML5() {
    var today = todayISO();
    var plans = visPL().filter(function (x) { return (!SELPLANS || SELPLANS.indexOf(String(x.id)) >= 0); });
    var out = [];
    plans.forEach(function (pl) {
      var seen = {}, progs = [];
      visP().forEach(function (p) {
        if (String(p.plan_id) !== String(pl.id) || p.status === 'ملغي') return;
        var k = String(p.name || '').trim() + '|' + ownerName(p);
        if (seen[k]) return;
        seen[k] = 1;
        var st = startOf(p), en = endOf(p) || st, state = progState(p), done = state === 'مكتمل', tag = '';
        if (!done) tag = state === 'قيد التنفيذ' ? 'قيد التنفيذ' : (en && en < today ? 'متأخر' : 'لم يبدأ');
        progs.push({ p: p, s: st, e: en, done: done, tag: tag, owner: ownerName(p) });
      });
      progs.sort(function (a, b) { return (a.s || '9999').localeCompare(b.s || '9999') || String(a.p.code).localeCompare(String(b.p.code)); });
      if (!progs.length && !String(pl.desc || pl.goals || '').trim()) return;

      var col = planColor(pl.id);
      var coord = String(pl.owner || '').trim() || 'غير محدد';
      var role = window.CD_role && coord !== 'غير محدد' ? window.CD_role(coord) : '';
      var doneN = progs.filter(function (x) { return x.done; }).length, todoN = progs.length - doneN;
      var pct = progs.length ? Math.round(doneN / progs.length * 100) : 0;
      var starts = progs.map(function (x) { return x.s; }).filter(Boolean).sort(), ends = progs.map(function (x) { return x.e; }).filter(Boolean).sort();
      var pS = starts[0] || '', pE = ends[ends.length - 1] || '';
      var weeks = pS && pE ? Math.max(1, Math.ceil((new Date(pE) - new Date(pS)) / 604800000)) : 0;
      var when = function (x) { return !x.s ? 'طوال العام' : (x.s === x.e ? dmy(x.s) : dmy(x.s) + ' – ' + dmy(x.e)); };
      var pages = [];
      var tag = function (t) { return t ? '<em class="g4-tg ' + (t === 'متأخر' ? 'late' : t === 'قيد التنفيذ' ? 'now' : 'new') + '">' + t + '</em>' : ''; };
      var bar = function (title) { return '<header class="g5-bar"><b>' + title + '</b><span>' + esc(pl.name) + '</span></header>'; };
      var empty = function (msg) { return '<p class="g5-empty">' + msg + '</p>'; };
      var NEED = 'لم يُدخَل بعد — يُضاف من «تعديل الخطة ← ملف الخطة المفصّل».';

      /* 1) الغلاف */
      pages.push('<div class="g5-cover" style="--pc:' + col + '">' +
        '<div class="g5-cv-art" aria-hidden="true"><i></i><i></i><i></i></div>' +
        '<div class="g5-cv-tx">' +
        '<div class="g5-cv-top"><b>وزارة التعليم</b><span>متوسطة لبيد بن ربيعة</span><small>الخطط الذكية</small></div>' +
        '<div class="g5-cv-mid"><span class="g5-cv-chip">ملف الخطة</span><h1>' + esc(pl.name) + '</h1><p>العام الدراسي 1448هـ</p></div>' +
        '<div class="g5-cv-bt"><div class="g5-who"><span class="g5-av">' + (coord === 'غير محدد' ? '<span class="g5-ini">—</span>' : avatar5(coord, 70)) + '</span><div><small>منسق الخطة</small><b>' + esc(coord) + '</b>' + (role ? '<em>' + esc(role) + '</em>' : '') + '</div></div>' +
        '<div class="g5-cv-d"><small>تاريخ الإصدار</small><b>' + longDate(today) + '</b></div></div>' +
        '</div></div>');

      /* 2) نبذة وأهداف وإحصائيات */
      var domCount = {}; progs.forEach(function (x) { if (x.p.domain) domCount[x.p.domain] = (domCount[x.p.domain] || 0) + 1; });
      var domList = Object.keys(domCount).sort(function (a, b) { return domCount[b] - domCount[a]; });
      var goals = plain5(pl.goals);
      if (!goals.length) { var gs = {}; progs.forEach(function (x) { var g = String(x.p.goal || '').trim(); if (g && !gs[g]) { gs[g] = 1; goals.push(g); } }); }
      var desc = String(pl.desc || '').trim();
      var ring = '<svg class="g4-ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.9" fill="none" stroke="#dfe9e7" stroke-width="3.6"/><circle cx="18" cy="18" r="15.9" fill="none" stroke="#1f7a6c" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="' + pct + ' 100" transform="rotate(-90 18 18)"/><text x="18" y="21.2" text-anchor="middle" font-size="9" font-weight="800" fill="#1f6f63">' + pct + '%</text></svg>';
      var tile = function (n, l, c) { return '<div class="g4-tl' + (c ? ' ' + c : '') + '"><b>' + n + '</b><span>' + l + '</span></div>'; };
      var execMap = {};
      progs.forEach(function (x) { var o = (execMap[x.owner] = execMap[x.owner] || { n: x.owner, t: 0, d: 0 }); o.t++; if (x.done) o.d++; });
      var execs = Object.keys(execMap).map(function (k) { return execMap[k]; }).sort(function (a, b) { return b.t - a.t || a.n.localeCompare(b.n); });
      if (!desc) desc = planDesc(pl, progs, execs.length, domList);
      pages.push(bar('نبذة عن الخطة وأهدافها') +
        '<div class="g5-two"><div class="g5-card g5-wide"><h3>وصف الخطة</h3>' + (desc ? '<p class="g5-p">' + esc(desc) + '</p>' : empty(NEED)) +
        '<h3>أهداف الخطة</h3>' + (goals.length ? '<ol class="g5-goals">' + goals.map(function (g) { return '<li>' + esc(g.replace(/^\s*\d+[.)-]\s*/, '')) + '</li>'; }).join('') + '</ol>' : empty(NEED)) + '</div>' +
        '<div class="g5-side"><div class="g5-card"><h3>بيانات الخطة</h3><dl class="g5-dl"><dt>منسق الخطة</dt><dd>' + esc(coord) + '</dd><dt>العام</dt><dd>' + esc(pl.year || '1448هـ') + '</dd><dt>بداية الخطة</dt><dd>' + (pS ? longDate(pS) : 'غير محدد') + '</dd><dt>نهاية الخطة</dt><dd>' + (pE ? longDate(pE) : 'غير محدد') + '</dd><dt>المدة</dt><dd>' + (weeks ? weeks + ' أسبوعًا تقريبًا' : 'غير محدد') + '</dd></dl></div>' +
        '<div class="g5-card g5-st"><h3>إحصائيات الخطة</h3><div class="g5-stg">' + ring + '<div class="g5-tls">' + tile(progs.length, 'برنامجًا') + tile(doneN, 'منفذة', 'ok') + tile(todoN, 'غير منفذة', 'wr') + tile(execs.length, 'منفذًا') + '</div></div></div></div></div>');

      /* 3) فريقا التخطيط والتنفيذ */
      var tPlan = plain5(pl.team_plan).map(member5);
      if (!tPlan.length) {
        var by = function (re, role, fb) { var ns = window.CD_byRole ? window.CD_byRole(re) : []; return ns.length ? ns.map(function (n) { return { name: n, role: role }; }) : [{ name: fb, role: role + ' — لم يُحدَّد المكلّف بعد' }]; };
        tPlan = by(/مدير\s*(ال)?مدرسة/, 'مدير المدرسة', 'مدير المدرسة')
          .concat(by(/وكيل.*(الشؤون|شؤون)\s*التعليمية|وكيل\s*(ال)?مدرسة/, 'وكيل المدرسة للشؤون التعليمية', 'وكيل المدرسة للشؤون التعليمية'))
          .concat(by(/منسق\s*الخطط\s*الذكية/, 'منسق الخطط الذكية', 'منسق الخطط الذكية'))
          .concat([{ name: coord, role: 'منسق الخطة' }]);
        var sn = {}; tPlan = tPlan.filter(function (m) { var k = m.name + m.role; return sn[k] ? false : (sn[k] = 1); });
      }
      var tExec = plain5(pl.team_exec).map(member5);
      var execAuto = !tExec.length;
      if (execAuto) tExec = execs.filter(function (e) { return e.n !== 'غير محدد'; }).map(function (e) { return { name: e.n, role: 'منفذ — ' + e.t + ' ' + (e.t === 1 ? 'برنامج' : 'برامج') }; });
      var mcard = function (m) { return '<div class="g5-mb"><span class="g5-av sm">' + avatar5(m.name, 44) + '</span><div><b>' + esc(m.name) + '</b>' + (m.role ? '<em>' + esc(m.role) + '</em>' : '') + '</div></div>'; };
      var teamBox = function (title, arr, note) {
        return '<div class="g5-card"><h3>' + title + ' <span class="g5-cnt">' + arr.length + '</span></h3>' + (arr.length ? '<div class="g5-mg">' + arr.map(mcard).join('') + '</div>' : empty(NEED)) + (note || '') + '</div>';
      };
      pages.push(bar('فريق التخطيط وفريق التنفيذ') + '<div class="g5-two eq">' + teamBox('فريق التخطيط', tPlan) + teamBox('فريق التنفيذ', tExec, execAuto && tExec.length ? '<p class="g5-note">أُخذ فريق التنفيذ من منفذي برامج الخطة، ويمكن تحديده يدويًا من «ملف الخطة المفصّل».</p>' : '') + '</div>');

      /* 4) تحليل SWOT */
      var doms = {}; progs.forEach(function (x) { if (x.p.domain) doms[x.p.domain] = 1; });
      var domN = Object.keys(doms).length, lateN = progs.filter(function (x) { return x.tag === 'متأخر'; }).length, newN = progs.filter(function (x) { return x.tag === 'لم يبدأ'; }).length;
      var top = execs[0], noEv = progs.filter(function (x) { return !String(x.p.required_evidence || '').trim(); }).length;
      var sf = sitFacts(progs), topD = domList.slice(0, 3);
      var auto = {
        s: ['تنوع الخطة: ' + progs.length + ' برنامجًا في ' + domN + ' مجالات أبرزها ' + topD.join(' و')].concat(sf.s.map(function (x) { return 'واقع المدرسة: ' + x; }), ['تعدد المنفذين (' + execs.length + ') وتوزع المسؤوليات', 'نسبة الإنجاز الحالية ' + pct + '% (' + doneN + ' منفذة) ومنسق مسؤول للخطة']).slice(0, 5),
        w: sf.w.map(function (x) { return 'واقع المدرسة: ' + x; }).concat([todoN + ' برنامجًا لم تنفذ بعد' + (lateN ? ' (منها ' + lateN + ' متأخرة)' : ''), top && top.t > 1 ? 'تركز العبء على ' + top.n + ' (' + top.t + ' برامج)' : 'اعتماد التنفيذ على عدد محدود من المنفذين'], noEv ? [noEv + ' برنامجًا بلا مخرجات موثقة'] : []).slice(0, 5),
        o: topD.map(function (d) { return (DOMX[d] || [])[0]; }).filter(Boolean).concat(['دعم الإدارة المدرسية واستثمار منصة الخطط الذكية في المتابعة والتوثيق']).slice(0, 5),
        t: topD.map(function (d) { return (DOMX[d] || [])[1]; }).filter(Boolean).concat(['تزامن الأنشطة مع الاختبارات والإجازات وتداخل مواعيد البرامج']).slice(0, 5)
      };
      var sw = function (k, title, cls) {
        var a = plain5(pl['swot_' + k]); if (!a.length) a = auto[k];
        return '<div class="g5-sw ' + cls + '"><h3><i>' + k.toUpperCase() + '</i>' + title + '</h3>' + (a.length ? '<ul>' + a.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : empty(NEED)) + '</div>';
      };
      pages.push(bar('تحليل SWOT للخطة') + '<div class="g5-swg">' + sw('s', 'نقاط القوة', 's') + sw('w', 'نقاط الضعف', 'w') + sw('o', 'الفرص', 'o') + sw('t', 'التهديدات', 't') + '</div>');

      /* 5) برامج الخطة (جدول متتابع) */
      var R = 8, chunks = [];
      for (var i = 0; i < progs.length; i += R) chunks.push(progs.slice(i, i + R));
      if (!chunks.length) chunks.push([]);
      chunks.forEach(function (ch, ci) {
        pages.push(bar('برامج الخطة (' + progs.length + ')' + (chunks.length > 1 ? ' — ' + (ci + 1) + '/' + chunks.length : '')) +
          '<table class="g5-pt"><colgroup><col class="a"><col><col class="c"><col class="d"><col class="e"><col class="f"></colgroup><thead><tr><th>#</th><th>اسم البرنامج</th><th>المنفذ</th><th>الفترة</th><th>الحالة</th><th>المخرجات المتوقعة</th></tr></thead><tbody>' +
          (ch.length ? ch.map(function (x, k) {
            return '<tr><td class="g4-n">' + (ci * R + k + 1) + '</td><td class="g4-pn">' + esc(x.p.name) + '</td><td>' + esc(x.owner) + '</td><td class="g4-pw">' + when(x) + '</td><td>' + (x.done ? '<em class="g4-tg ok">منفذ</em>' : tag(x.tag)) + '</td><td class="g5-out">' + outs5(x.p) + '</td></tr>';
          }).join('') : '<tr><td colspan="6" class="g4-em">لا توجد برامج في هذه الخطة بعد</td></tr>') + '</tbody></table>');
      });

      /* 6) إحصائيات المنفذين */
      var maxT = Math.max.apply(null, execs.map(function (e) { return e.t; }).concat([1]));
      var erow = function (e, k) {
        var pc = e.t ? Math.round(e.d / e.t * 100) : 0;
        return '<tr><td class="g4-n">' + (k + 1) + '</td><td class="g5-en"><span class="g5-av xs">' + (e.n === 'غير محدد' ? '<span class="g5-ini">—</span>' : avatar5(e.n, 30)) + '</span>' + esc(e.n) + '</td><td class="g5-nm">' + e.t + '</td><td class="g5-nm ok">' + e.d + '</td><td class="g5-nm wr">' + (e.t - e.d) + '</td>' +
          '<td><span class="g5-pb"><i style="width:' + pc + '%"></i></span><small>' + pc + '%</small></td></tr>';
      };
      var ER = 9, eps = [];
      for (var j = 0; j < execs.length; j += ER * 2) eps.push(execs.slice(j, j + ER * 2));
      if (!eps.length) eps.push([]);
      eps.forEach(function (ep, pi) {
        var half = Math.ceil(ep.length / 2) || 0, a = ep.slice(0, ER), b = ep.slice(ER);
        var tb = function (arr, base) {
          return '<table class="g5-et"><thead><tr><th>#</th><th>المنفذ</th><th>البرامج</th><th>منفذة</th><th>غير منفذة</th><th>الإنجاز</th></tr></thead><tbody>' + arr.map(function (e, k) { return erow(e, base + k); }).join('') + '</tbody></table>';
        };
        pages.push(bar('إحصائيات المنفذين (' + execs.length + ')' + (eps.length > 1 ? ' — ' + (pi + 1) + '/' + eps.length : '')) +
          (ep.length ? '<div class="g5-two eq">' + tb(a, pi * ER * 2) + (b.length ? tb(b, pi * ER * 2 + ER) : '') + '</div>' : empty('لا يوجد منفذون مسجلون في هذه الخطة.')));
      });

      pages.forEach(function (html, k) {
        var cover = k === 0;
        out.push('<section class="sr-pg g2 g5' + (cover ? ' g5c' : '') + '" style="--pc:' + col + '"><div class="g2-in">' + html +
          (cover ? '' : '<div class="g2-ft g5-ft"><span>' + esc(pl.name) + ' · ملف الخطة · ' + longDate(today) + '</span><span>صفحة ' + (k + 1) + ' من ' + pages.length + '</span></div>') + '</div></section>');
      });
    });
    return out.length ? out.join('') : '<div class="sr-empty">لا توجد خطط مطابقة للاختيار.</div>';
  }

  /* ---------- النموذج السادس: الخطة الشاملة للمدرسة (ملف فصلي متكامل) ---------- */
  function mergeM(arr) {
    var m = {}, o = [];
    arr.forEach(function (x) { var k = String(x.name).replace(/^(الأستاذ|الاستاذ|أ\.|الأستاذة)\s*/, '').trim(); if (!m[k]) { m[k] = { name: x.name, roles: [] }; o.push(m[k]); } if (x.role && m[k].roles.indexOf(x.role) < 0) m[k].roles.push(x.role); });
    return o;
  }
  function reportHTML6(term) {
    var data = build(term);
    if (!data) return '<div class="sr-empty">لا توجد أسابيع مسجلة لهذا الفصل.</div>';
    var today = todayISO(), plansArr = (typeof PL !== 'undefined' ? PL : []);
    var plOf = function (id) { return plansArr.filter(function (x) { return String(x.id) === String(id); })[0] || { id: id, name: '—' }; };
    var items = data.scheduled.map(function (r) { return { p: r.p, s: r.s, e: r.e, active: r.active }; })
      .concat(data.yearLong.map(function (p) { return { p: p, s: '', e: '', active: null }; }));
    items.forEach(function (it) {
      var st = progState(it.p); it.done = st === 'مكتمل'; it.owner = ownerName(it.p); it.pl = plOf(it.p.plan_id);
      it.tag = it.done ? 'منفذ' : st === 'قيد التنفيذ' ? 'قيد التنفيذ' : (it.e && it.e < today ? 'متأخر' : 'لم يبدأ');
    });
    var total = items.length, doneN = items.filter(function (x) { return x.done; }).length, pct = total ? Math.round(doneN / total * 100) : 0;
    var wk = data.weeks, first = wk[0].start_date, last = wk[wk.length - 1].end_date, termName = TERM_NAMES[term];
    var logo = '<img class="g6-logo" src="assets/moe-logo.svg" alt="" onerror="if(!this.dataset.f){this.dataset.f=1;this.src=\'assets/moe-logo.png\'}else{this.style.display=\'none\'}">';
    var bar = function (t, sub) { return '<header class="g6-hd"><div class="g6-hd-r">' + logo + '<div><b>وزارة التعليم</b><small>Ministry of Education</small></div></div><h2>' + t + (sub ? '<small>' + sub + '</small>' : '') + '</h2><div class="g6-hd-l"><b>متوسطة لبيد بن ربيعة</b><small>' + termName + ' · 1448هـ</small></div></header>'; };
    var empty = function (m) { return '<p class="g5-empty">' + m + '</p>'; };
    var tile = function (n, l, c) { return '<div class="g4-tl' + (c ? ' ' + c : '') + '"><b>' + n + '</b><span>' + l + '</span></div>'; };
    var pages = [], toc = [];
    var add = function (title, html, tocTitle) { if (tocTitle !== null) toc.push({ t: tocTitle || title, i: pages.length }); pages.push(html); };
    var tagH = function (t) { return '<em class="g4-tg ' + (t === 'منفذ' ? 'ok' : t === 'متأخر' ? 'late' : t === 'قيد التنفيذ' ? 'now' : 'new') + '">' + t + '</em>'; };

    var pm = {}, pOrder = [];
    items.forEach(function (it) { var k = String(it.p.plan_id); if (!pm[k]) { pm[k] = { pl: it.pl, t: 0, d: 0, ex: {}, dom: {}, goals: {}, col: planColor(it.pl.id), s: [], e: [] }; pOrder.push(k); } var o = pm[k]; o.t++; if (it.done) o.d++; o.ex[it.owner] = 1; if (it.p.domain) o.dom[it.p.domain] = (o.dom[it.p.domain] || 0) + 1; if (it.p.goal) o.goals[it.p.goal] = 1; if (it.s) { o.s.push(it.s); o.e.push(it.e); } });
    var pls = pOrder.map(function (k) { return pm[k]; });
    var execMap = {}; items.forEach(function (it) { var o = (execMap[it.owner] = execMap[it.owner] || { n: it.owner, t: 0, d: 0 }); o.t++; if (it.done) o.d++; });
    var execs = Object.keys(execMap).map(function (k) { return execMap[k]; }).sort(function (a, b) { return b.t - a.t || a.n.localeCompare(b.n); });
    var ring = '<svg class="g4-ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.9" fill="none" stroke="#dfe9e7" stroke-width="3.6"/><circle cx="18" cy="18" r="15.9" fill="none" stroke="#1f7a6c" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="' + pct + ' 100" transform="rotate(-90 18 18)"/><text x="18" y="21.2" text-anchor="middle" font-size="9" font-weight="800" fill="#1f6f63">' + pct + '%</text></svg>';
    var byRole = function (re, role) { var ns = window.CD_byRole ? window.CD_byRole(re) : []; return ns.length ? ns.map(function (n) { return { name: n, role: role }; }) : [{ name: role, role: 'لم يُحدَّد المكلّف بعد' }]; };
    var dirM = byRole(/مدير\s*(ال)?مدرسة/, 'مدير المدرسة'), depM = byRole(/وكيل.*(الشؤون|شؤون)\s*التعليمية|وكيل\s*(ال)?مدرسة/, 'وكيل المدرسة للشؤون التعليمية'), spM = byRole(/منسق\s*الخطط\s*الذكية/, 'منسق الخطط الذكية');

    /* 1) الغلاف */
    add('', '<div class="g5-cover" style="--pc:#1f7a6c"><div class="g5-cv-art" aria-hidden="true"><i></i><i></i><i></i></div><div class="g5-cv-tx">' +
      '<div class="g5-cv-top g6-cvt">' + logo + '<div><b>وزارة التعليم</b><span>متوسطة لبيد بن ربيعة</span><small>إدارة التعليم · الخطط الذكية</small></div></div>' +
      '<div class="g5-cv-mid"><span class="g5-cv-chip">ملف الخطة الشاملة للمدرسة</span><h1>الخطة التشغيلية الشاملة<br>' + termName + '</h1><p>العام الدراسي 1448هـ · ' + wk.length + ' أسبوعًا · ' + dmy(first) + ' – ' + dmy(last) + '</p></div>' +
      '<div class="g5-cv-bt"><div class="g5-who"><div><small>تضم الخطة</small><b>' + pls.length + ' خطط · ' + total + ' برنامجًا · ' + execs.length + ' منفذًا</b></div></div><div class="g5-cv-d"><small>تاريخ الإصدار</small><b>' + longDate(today) + '</b></div></div></div></div>', null);
    pages.push('__TOC__');

    /* 2) رسالة وملخص تنفيذي */
    add('الملخص التنفيذي', bar('الملخص التنفيذي', 'نظرة عامة على الخطة الشاملة') + '<div class="g5-two"><div class="g5-card g5-wide"><h3>عن الخطة الشاملة</h3><p class="g5-p">تجمع هذه الخطة ' + pls.length + ' خطط تشغيلية للمدرسة في ملف واحد لـ' + termName + '، موزعة على ' + wk.length + ' أسبوعًا دراسيًا من ' + longDate(first) + ' إلى ' + longDate(last) + '. تضم ' + total + ' برنامجًا ينفذها ' + execs.length + ' منفذًا، وتُعرض برامجها أسبوعًا بأسبوع مع المنفذ والخطة المنتسبة إليها وحالة التنفيذ، ليكون الملف مرجعًا موحدًا للمتابعة والاعتماد.</p>' +
      '<h3>الخطط المشمولة</h3><table class="g5-pt g6-pl"><colgroup><col class="a"><col><col class="c"><col class="d"><col class="e"></colgroup><thead><tr><th>#</th><th>الخطة</th><th>المنسق</th><th>البرامج</th><th>الإنجاز</th></tr></thead><tbody>' +
      pls.map(function (o, k) { var pc = Math.round(o.d / o.t * 100); return '<tr><td class="g4-n">' + (k + 1) + '</td><td class="g4-pn"><i class="g6-dot" style="background:' + o.col + '"></i>' + esc(o.pl.name) + '</td><td>' + esc(o.pl.owner || 'غير محدد') + '</td><td class="g5-nm">' + o.t + '</td><td><span class="g5-pb"><i style="width:' + pc + '%"></i></span><small>' + pc + '%</small></td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="g5-side"><div class="g5-card g5-st"><h3>إحصائيات الفصل</h3><div class="g5-stg">' + ring + '<div class="g5-tls">' + tile(total, 'برنامجًا') + tile(doneN, 'منفذة', 'ok') + tile(total - doneN, 'غير منفذة', 'wr') + tile(pls.length, 'خطط') + '</div></div></div>' +
      '<div class="g5-card"><h3>بيانات الفصل</h3><dl class="g5-dl"><dt>الفصل</dt><dd>' + termName + '</dd><dt>البداية</dt><dd>' + longDate(first) + '</dd><dt>النهاية</dt><dd>' + longDate(last) + '</dd><dt>الأسابيع</dt><dd>' + wk.length + ' أسبوعًا</dd><dt>المنفذون</dt><dd>' + execs.length + '</dd></dl></div></div></div>');

    /* 3) ملف كل خطة: أهدافها ومجالاتها */
    for (var q = 0; q < pls.length; q += 2) {
      var pr = pls.slice(q, q + 2);
      add('الخطط وأهدافها', bar('الخطط المدرسية وأهدافها', pls.length > 2 ? (q / 2 + 1) + '/' + Math.ceil(pls.length / 2) : '') + '<div class="g5-two eq">' + pr.map(function (o) {
        var coord = String(o.pl.owner || '').trim() || 'غير محدد', role = window.CD_role && coord !== 'غير محدد' ? window.CD_role(coord) : '';
        var gl = Object.keys(o.goals), doms = Object.keys(o.dom).sort(function (x, y) { return o.dom[y] - o.dom[x]; });
        var st = o.s.sort()[0], en = o.e.sort().pop(), pc = Math.round(o.d / o.t * 100);
        return '<div class="g6-pf" style="--c:' + o.col + '"><div class="g6-pf-h"><b>' + esc(o.pl.name) + '</b><span>' + o.t + ' برنامجًا · ' + pc + '% منفذ</span></div>' +
          '<div class="g6-pf-c"><span class="g5-av sm">' + (coord === 'غير محدد' ? '<span class="g5-ini">—</span>' : avatar5(coord, 44)) + '</span><div><small>منسق الخطة</small><b>' + esc(coord) + '</b>' + (role ? '<em>' + esc(role) + '</em>' : '') + '</div><div class="g6-pf-d">' + (st ? '<small>مدة التنفيذ</small><b>' + dmy(st) + ' – ' + dmy(en) + '</b>' : '') + '</div></div>' +
          '<h4>مجالات الخطة</h4><div class="g6-chips">' + (doms.length ? doms.map(function (d) { return '<span>' + esc(d) + ' <small>' + o.dom[d] + '</small></span>'; }).join('') : '—') + '</div>' +
          '<h4>أهداف الخطة (' + gl.length + ')</h4><ol class="g6-gl">' + gl.slice(0, 9).map(function (g) { return '<li>' + esc(g) + '</li>'; }).join('') + '</ol>' + (gl.length > 9 ? '<p class="g5-note">و' + (gl.length - 9) + ' أهداف أخرى…</p>' : '') + '</div>';
      }).join('') + '</div>');
    }

    /* 4) فريق التخطيط (دمج الأدوار للشخص المكرر) وفريق التنفيذ */
    var tPlan = mergeM(dirM.concat(depM, spM, pls.filter(function (o) { return o.pl.owner; }).map(function (o) { return { name: o.pl.owner, role: 'منسق ' + o.pl.name }; })));
    var tExec = mergeM(execs.filter(function (e) { return e.n !== 'غير محدد'; }).map(function (e) { return { name: e.n, role: 'منفذ — ' + e.t + ' ' + (e.t === 1 ? 'برنامج' : 'برامج') }; }));
    var mcard = function (m) { var r = window.CD_role ? window.CD_role(m.name) : ''; return '<div class="g5-mb g6-mb"><span class="g5-av sm">' + avatar5(m.name, 48) + '</span><div><b>' + esc(m.name) + '</b>' + (r ? '<small>' + esc(r) + '</small>' : '') + '<div class="g6-rl">' + m.roles.map(function (x) { return '<em>' + esc(x) + '</em>'; }).join('') + '</div></div></div>'; };
    var box = function (t, a) { return '<div class="g5-card"><h3>' + t + ' <span class="g5-cnt">' + a.length + '</span></h3>' + (a.length ? '<div class="g5-mg g6-mg">' + a.map(mcard).join('') + '</div>' : empty('لا يوجد.')) + '</div>'; };
    add('فريقا التخطيط والتنفيذ', bar('فريق التخطيط وفريق التنفيذ') + '<div class="g5-two eq">' + box('فريق التخطيط', tPlan) + box('فريق التنفيذ', tExec) + '</div>');

    /* 5) الخطة الأسبوعية: أسبوع في كل صفحة */
    var card = function (it, lvl) {
      var col = planColor(it.p.plan_id), p = it.p, role = window.CD_role ? window.CD_role(it.owner) : '';
      var outs = String(p.expected_outputs || p.required_evidence || '').split(/[؛;\n]+/).map(function (x) { return x.trim(); }).filter(Boolean);
      var when = it.s ? (it.s === it.e ? dmy(it.s) : dmy(it.s) + ' – ' + dmy(it.e)) : 'طوال الفصل';
      return '<div class="g6-cd l' + lvl + '" style="--c:' + col + '"><div class="g6-cd-t"><span class="g5-av sm">' + (it.owner === 'غير محدد' ? '<span class="g5-ini">—</span>' : avatar5(it.owner, 44)) + '</span><div class="g6-cd-n"><b>' + esc(p.name) + '</b><span>' + esc(it.owner) + (role ? ' · ' + esc(role) : '') + '</span></div>' + tagH(it.tag) + '</div>' +
        '<div class="g6-cd-m"><span class="g6-cd-pl">' + esc(it.pl.name) + '</span><span>' + when + '</span>' + (p.location ? '<span>' + esc(p.location) + '</span>' : '') + '</div>' +
        (lvl <= 1 && p.goal ? '<p class="g6-cd-g"><b>الهدف:</b> ' + esc(p.goal) + '</p>' : '') +
        (lvl === 0 && outs.length ? '<p class="g6-cd-o"><b>المخرجات المتوقعة:</b> ' + outs.slice(0, 3).map(esc).join(' · ') + '</p>' : '') + '</div>';
    };
    var cGrid = function (its) { var n = its.length, lvl = n <= 4 ? 0 : n <= 8 ? 1 : 2; return '<div class="g6-cg c' + lvl + '">' + its.map(function (it) { return card(it, lvl); }).join('') + '</div>'; };
    wk.forEach(function (w, wi) {
      var its = items.filter(function (it) { return it.active && it.active[wi]; });
      var d = its.filter(function (x) { return x.done; }).length, gp = {};
      its.forEach(function (x) { var k = String(x.p.plan_id); gp[k] = gp[k] || { pl: x.pl, n: 0 }; gp[k].n++; });
      var ex = {}; its.forEach(function (x) { ex[x.owner] = 1; });
      var hero = '<div class="g6-wk"><div class="g6-wk-n"><small>الأسبوع</small><b>' + w.number + '</b></div><div class="g6-wk-d"><b>' + longDate(w.start_date) + '</b><span>إلى ' + longDate(w.end_date) + '</span></div>' +
        '<div class="g6-wk-s">' + tile(its.length, 'برنامجًا') + tile(Object.keys(ex).length, 'منفذًا') + tile(d, 'منفذة', 'ok') + '</div>' +
        '<div class="g6-wk-p">' + Object.keys(gp).map(function (k) { return '<span style="--c:' + planColor(gp[k].pl.id) + '"><i class="g6-dot" style="background:' + planColor(gp[k].pl.id) + '"></i>' + esc(gp[k].pl.name) + ' <b>' + gp[k].n + '</b></span>'; }).join('') + '</div></div>';
      add('الأسبوع ' + w.number, bar('الخطة الأسبوعية — الأسبوع ' + w.number, termName) + hero + (its.length ? cGrid(its) : empty('لا توجد برامج مجدولة في هذا الأسبوع.')), 'الأسبوع ' + w.number + ' (' + dmy(w.start_date) + ')');
    });
    var yl = items.filter(function (x) { return !x.active; });
    if (yl.length) add('برامج مستمرة', bar('برامج مستمرة طوال الفصل', yl.length + ' برنامجًا') + cGrid(yl));

    /* 6) SWOT */
    var dc = {}; items.forEach(function (x) { if (x.p.domain) dc[x.p.domain] = (dc[x.p.domain] || 0) + 1; });
    var dl = Object.keys(dc).sort(function (x, y) { return dc[y] - dc[x]; }), topD = dl.slice(0, 3);
    var sf = sitFacts(items), lateN = items.filter(function (x) { return x.tag === 'متأخر'; }).length, tp = execs[0];
    var auto = {
      s: ['خطة شاملة موحدة: ' + pls.length + ' خطط و' + total + ' برنامجًا في ' + dl.length + ' مجالات أبرزها ' + topD.join(' و')].concat(sf.s.map(function (x) { return 'واقع المدرسة: ' + x; }), ['تعدد المنفذين (' + execs.length + ') وتوزع المسؤوليات', 'نسبة الإنجاز الحالية ' + pct + '% ومتابعة رقمية عبر الخطط الذكية']).slice(0, 5),
      w: sf.w.map(function (x) { return 'واقع المدرسة: ' + x; }).concat([(total - doneN) + ' برنامجًا لم تنفذ بعد' + (lateN ? ' (منها ' + lateN + ' متأخرة)' : ''), tp && tp.t > 1 ? 'تركز العبء على ' + tp.n + ' (' + tp.t + ' برامج)' : 'اعتماد التنفيذ على عدد محدود من المنفذين']).slice(0, 5),
      o: topD.map(function (d) { return (DOMX[d] || [])[0]; }).filter(Boolean).concat(['دعم الإدارة المدرسية واستثمار منصة الخطط الذكية في المتابعة والتوثيق']).slice(0, 5),
      t: topD.map(function (d) { return (DOMX[d] || [])[1]; }).filter(Boolean).concat(['تزامن الأنشطة مع الاختبارات والإجازات وتداخل مواعيد البرامج']).slice(0, 5)
    };
    var sw = function (k, t, c) { return '<div class="g5-sw ' + c + '"><h3><i>' + k.toUpperCase() + '</i>' + t + '</h3><ul>' + auto[k].map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>'; };
    add('تحليل SWOT', bar('تحليل SWOT للمدرسة') + '<div class="g5-swg">' + sw('s', 'نقاط القوة', 's') + sw('w', 'نقاط الضعف', 'w') + sw('o', 'الفرص', 'o') + sw('t', 'التهديدات', 't') + '</div>');

    /* 7) إحصائيات المنفذين */
    var ER = 14;
    for (var j = 0; j < execs.length || j === 0; j += ER * 2) {
      var ep = execs.slice(j, j + ER * 2), a1 = ep.slice(0, ER), b1 = ep.slice(ER);
      var tb = function (arr, base) { return '<table class="g5-et g6-et"><thead><tr><th>#</th><th>المنفذ</th><th>البرامج</th><th>منفذة</th><th>غير منفذة</th><th>الإنجاز</th></tr></thead><tbody>' + arr.map(function (e, k) { var pc = e.t ? Math.round(e.d / e.t * 100) : 0; return '<tr><td class="g4-n">' + (base + k + 1) + '</td><td class="g5-en"><span class="g5-av xs">' + (e.n === 'غير محدد' ? '<span class="g5-ini">—</span>' : avatar5(e.n, 30)) + '</span>' + esc(e.n) + '</td><td class="g5-nm">' + e.t + '</td><td class="g5-nm ok">' + e.d + '</td><td class="g5-nm wr">' + (e.t - e.d) + '</td><td><span class="g5-pb"><i style="width:' + pc + '%"></i></span><small>' + pc + '%</small></td></tr>'; }).join('') + '</tbody></table>'; };
      add('إحصائيات المنفذين', bar('إحصائيات المنفذين (' + execs.length + ')') + (ep.length ? '<div class="g5-two eq">' + tb(a1, j) + (b1.length ? tb(b1, j + ER) : '') + '</div>' : empty('لا يوجد منفذون.')));
      if (!execs.length) break;
    }

    /* 8) الاعتماد */
    var sig = function (m) { return '<div class="g6-sg"><b>' + esc(m.role) + '</b><span class="g6-sg-n">' + esc(m.name === m.role ? '' : m.name) + '</span><i></i><small>التوقيع</small><i></i><small>التاريخ</small></div>'; };
    add('الاعتماد', bar('اعتماد الخطة', termName) + '<p class="g5-p g6-ap">اطّلعنا على الخطة التشغيلية الشاملة لـ' + termName + ' للعام الدراسي 1448هـ بما تضمنته من ' + pls.length + ' خطط و' + total + ' برنامجًا موزعة على ' + wk.length + ' أسبوعًا، ونعتمدها للتنفيذ والمتابعة.</p><div class="g6-sgs">' + [dirM[0], depM[0], spM[0]].map(sig).join('') + '</div>');

    /* الفهرس */
    var tocHtml = bar('فهرس الملف') + '<ol class="g6-toc">' + (function () {
      var out = [], wkFirst = null;
      toc.forEach(function (e, k) {
        var pg = e.i + 1;
        if (/^الأسبوع \d+/.test(e.t)) { if (!wkFirst) { wkFirst = pg; var n = toc.filter(function (z) { return /^الأسبوع \d+/.test(z.t); }).length; out.push('<li><span>الخطة الأسبوعية — ' + n + ' أسبوعًا (أسبوع في كل صفحة)</span><i></i><b>' + pg + ' – ' + (pg + n - 1) + '</b></li>'); } return; }
        if (k && toc[k - 1].t === e.t) return;
        out.push('<li><span>' + esc(e.t) + '</span><i></i><b>' + pg + '</b></li>');
      });
      return out.join('');
    })() + '</ol>';
    var ti = pages.indexOf('__TOC__'); pages[ti] = tocHtml;
    return pages.map(function (html, k) {
      var cover = k === 0;
      return '<section class="sr-pg g2 g5' + (cover ? ' g5c' : '') + '" style="--pc:#1f7a6c"><div class="g2-in">' + html + (cover ? '' : '<div class="g2-ft g5-ft"><span>متوسطة لبيد بن ربيعة · الخطة الشاملة · ' + termName + ' · ' + longDate(today) + '</span><span>صفحة ' + (k + 1) + ' من ' + pages.length + '</span></div>') + '</div></section>';
    }).join('');
  }

  var CSS = '' +
    '.sr-scope{position:absolute;bottom:1mm;left:5mm;font-size:7pt;font-weight:700;color:#5b7085}' +
    '#' + ID + '{-webkit-text-size-adjust:100%;text-size-adjust:100%;position:fixed;inset:0;z-index:9999;background:#e9eef2;overflow:auto;font-family:"Tajawal","Segoe UI",Tahoma,sans-serif;direction:rtl}' +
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
    '.sr-dn{display:inline-flex;align-items:center;gap:6px;font-size:.85rem;cursor:pointer}.sr-dn[hidden],#sr-wk[hidden],#sr-dom[hidden]{display:none}.sr-dn input{accent-color:#f0b429;width:16px;height:16px}' +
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
    '.g2-st{display:grid;grid-template-columns:1fr 1fr;gap:1.6mm;text-align:center;align-content:center}.g2-st div{background:#fff;border:.25mm solid #cdd9d6;border-radius:2mm;padding:.8mm 2mm}' +
    '.g2-st b{display:block;font-size:15pt;color:#1f6f63;line-height:1.1}.g2-st div span{font-size:7.5pt;color:#4b6073}.g2-st small{grid-column:1/-1;font-size:7pt;color:#6b7f90;text-align:center}' +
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
    '.g10-pl{display:block;font-size:7.2pt;font-weight:500;color:#6b7f90;margin-top:.3mm}.g10-sm col.n{width:24mm}.g10-sm col.p{width:62mm}.g10-sm col.a{width:9mm}.g9-who{display:flex;gap:8mm;font-size:9pt;color:#4b6073;margin-bottom:2mm}.g9-who b{color:#14263a}.g9-now{margin-bottom:3mm}.g9 .g4-cols{flex:none!important}' +
    '.g9-lt col.c{width:42mm}.g9-lt col.d{width:27mm}.g9-lt col.e{width:19mm}.g9-st{text-align:center}.g9-st .g4-tg{margin:0}.g4-col.bad .g4-ch{background:#b8434f}' +
    '.g4-hd{display:grid;grid-template-columns:62mm 1fr 44mm;gap:4mm;align-items:center;background:#eeeeee;border-radius:3mm;padding:2.5mm 3mm 2.5mm 0;margin-bottom:2mm;border-inline-start:8mm solid var(--pc,#1f7a6c)}' +
    '.g4-ti{text-align:center}.g4-ti small{font-size:8.5pt;color:#6b7f90;font-weight:700}.g4-ti h1{margin:.4mm 0 1.4mm;font-size:18pt;color:#14263a;line-height:1.25}' +
    '.g4-co{background:var(--pc,#1f7a6c)!important}' +
    '.g4-dt{display:flex;flex-direction:column;align-items:center;text-align:center;background:#fff;border:.25mm solid #cdd9d6;border-radius:2mm;padding:1.4mm 2mm}.g4-dt b{font-size:14pt;color:#1f6f63;line-height:1.1}.g4-dt span{font-size:8pt;color:#4b6073}.g4-dt small{font-size:6.6pt;color:#6b7f90;margin-top:.6mm}' +
    '.g4-stats{display:flex;align-items:center;gap:2.4mm;margin-bottom:2.2mm}.g4-ring{width:25mm;height:25mm;flex:none}' +
    '.g4-info{display:grid;grid-template-columns:62mm 1fr 58mm;gap:3mm;margin-bottom:2.2mm}.g4-info>div{background:#fff;border:.25mm solid #cdd9d6;border-radius:2.5mm;padding:2mm 3mm}' +
    '.g4-info small{display:block;font-size:7.4pt;color:#6b7f90;font-weight:700;margin-bottom:.6mm}' +
    '.g4-who{display:flex;align-items:center;gap:3mm}.g4-who b{display:block;font-size:11pt;color:#14263a;line-height:1.3}.g4-who em{font-style:normal;font-size:7.6pt;color:#4b6073}' +
    '.g4-av{width:17mm;height:17mm;border-radius:50%;overflow:hidden;flex:none;background:#e3f1ef;border:.5mm solid var(--pc,#1f7a6c);display:flex;align-items:center;justify-content:center}.g4-av img{width:100%!important;height:100%!important;object-fit:cover;border-radius:0!important;display:block}' +
    '.g4-av0,.g4-av .cd-av0,.g4-av>span{font-size:15pt;font-weight:800;color:#1f6f63;display:flex;align-items:center;justify-content:center;width:100%;height:100%}' +
    '.g4-ds p{margin:0;font-size:8.6pt;line-height:1.5;color:#24425a;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}.g4-ds p.no{color:#8aa3a0}' +
    '.g4-pd{display:grid;grid-template-columns:1fr 1fr;gap:1mm 3mm;align-content:center}.g4-pd b{font-size:9pt;color:#14263a}.g4-pd span{grid-column:1/-1;font-size:7.4pt;color:#6b7f90}' +
    '.g4-tl{flex:1;background:#fff;border:.25mm solid #cdd9d6;border-top:1mm solid #8aa3a0;border-radius:2mm;text-align:center;padding:1.6mm 1mm}.g4-tl b{display:block;font-size:19pt;line-height:1.1;color:#14263a}.g4-tl span{font-size:8pt;color:#4b6073;font-weight:700}' +
    '.g4-tl.ok{border-top-color:#1f7a6c}.g4-tl.ok b{color:#1f7a6c}.g4-tl.wr{border-top-color:#c27a10}.g4-tl.wr b{color:#b36b05}.g4-tl.bad{border-top-color:#b8434f}.g4-tl.bad b{color:#b8434f}' +
    '.g4-cols{display:flex;gap:3mm;flex:1 1 auto!important;min-height:0;align-items:flex-start}.g4-col{flex:1;min-width:0}' +
    '.g4-ch{display:flex;justify-content:space-between;align-items:center;color:#fff;border-radius:2mm 2mm 0 0;padding:1.6mm 3mm;font-size:10pt}.g4-ch span{background:#ffffff33;border-radius:4mm;padding:0 3mm;font-weight:800}' +
    '.g4-col.ok .g4-ch{background:#1f7a6c}.g4-col.wr .g4-ch{background:#c27a10}' +
    '.g4-lt{width:100%;border-collapse:collapse;table-layout:fixed;font-size:9pt}.g4-lt col.a{width:9mm}.g4-lt col.b{width:auto}.g4-lt col.c{width:42mm}.g4-lt col.d{width:29mm}' +
    '.g4-lt th{background:#eef4f3;color:#24425a;font-size:8pt;border:.2mm solid #cdd9d6;padding:.9mm 1.4mm;text-align:right}' +
    '.g4-lt td{border:.2mm solid #d4dfdd;padding:1.7mm 1.5mm;vertical-align:top;line-height:1.3;overflow-wrap:anywhere}.g4-lt tr:nth-child(even) td{background:#f7faf9}' +
    '.g4-n{text-align:center;color:#6b7f90;padding-inline:0!important;white-space:nowrap}.g4-pn{font-weight:700;color:#14263a}.g4-po{color:#24425a}.g4-pw{color:#4b6073;font-size:8pt;direction:ltr;text-align:right}' +
    '.g4-em{text-align:center;color:#8aa3a0;padding:5mm!important}' +
    '.g4-tg{font-style:normal;font-size:6.8pt;border-radius:1mm;padding:.1mm 1.2mm;color:#fff;white-space:nowrap;direction:rtl;display:inline-block;margin-top:.4mm}.g4-tg.late{background:#b8434f}.g4-tg.now{background:#2f6fb0}.g4-tg.new{background:#8aa3a0}' +
    '.g5c{padding:0!important}.g5c .g2-in{height:100%}' +
    '.g5-cover{position:relative;display:flex;height:100%;background:#fff;overflow:hidden}' +
    '.g5-cv-art{position:absolute;inset-block:0;inset-inline-start:0;width:38%;background:linear-gradient(160deg,var(--pc) 0%,#0f3d44 120%);overflow:hidden}' +
    '.g5-cv-art i{position:absolute;border-radius:50%;background:#fff;opacity:.1}.g5-cv-art i:nth-child(1){width:150mm;height:150mm;inset-block-start:-40mm;inset-inline-start:-60mm}.g5-cv-art i:nth-child(2){width:90mm;height:90mm;inset-block-end:-20mm;inset-inline-end:-25mm;opacity:.14}.g5-cv-art i:nth-child(3){width:40mm;height:40mm;inset-block-start:90mm;inset-inline-end:14mm;opacity:.18}' +
    '.g5-cv-tx{position:relative;margin-inline-start:auto;width:62%;box-sizing:border-box;padding:16mm 18mm 14mm 14mm;display:flex;flex-direction:column;justify-content:space-between;border-inline-start:2mm solid var(--pc)}' +
    '.g5-cv-top{display:flex;flex-direction:column;line-height:1.4}.g5-cv-top b{font-size:11pt;color:#4b6073}.g5-cv-top span{font-size:18pt;font-weight:800;color:#1f6f63}.g5-cv-top small{font-size:9pt;color:#6b7f90}' +
    '.g5-cv-chip{display:inline-block;background:var(--pc);color:#fff;font-weight:800;font-size:13pt;padding:1.6mm 7mm;border-radius:6mm}' +
    '.g5-cv-mid h1{margin:6mm 0 4mm;font-size:34pt;line-height:1.3;color:#14263a}.g5-cv-mid p{margin:0;font-size:13pt;color:#4b6073}' +
    '.g5-cv-bt{display:flex;justify-content:space-between;align-items:flex-end;gap:6mm;border-top:.4mm solid #d4dfdd;padding-top:5mm}.g5-cv-d small{display:block;font-size:8.5pt;color:#6b7f90}.g5-cv-d b{font-size:11pt;color:#14263a}' +
    '.g5-who{display:flex;align-items:center;gap:4mm}.g5-who small{display:block;font-size:8.5pt;color:#6b7f90;font-weight:700}.g5-who b{display:block;font-size:13pt;color:#14263a}.g5-who em{font-style:normal;font-size:9pt;color:#4b6073}' +
    '.g5-av{width:22mm;height:22mm;border-radius:50%;overflow:hidden;flex:none;background:#e3f1ef;border:.6mm solid var(--pc);display:flex;align-items:center;justify-content:center}.g5-av.sm{width:13mm;height:13mm;border-width:.4mm}.g5-av.xs{width:7mm;height:7mm;border-width:.3mm;display:inline-flex;vertical-align:middle;margin-inline-end:2mm}' +
    '.g5-av img{width:100%!important;height:100%!important;object-fit:cover;border-radius:0!important;display:block}.g5-ini,.g5-av>span{font-size:15pt;font-weight:800;color:#1f6f63;display:flex;align-items:center;justify-content:center;width:100%;height:100%}.g5-av.xs .g5-ini,.g5-av.xs>span{font-size:8pt}.g5-av.sm .g5-ini,.g5-av.sm>span{font-size:11pt}' +
    '.g5{background:#fff}.g5 .g2-in{padding:0}.g5-bar{display:flex;justify-content:space-between;align-items:center;background:#eeeeee;border-radius:2.5mm;border-inline-start:6mm solid var(--pc);padding:3mm 5mm;margin-bottom:4mm}.g5-bar b{font-size:16pt;color:#1f6f63}.g5-bar span{font-size:9.5pt;color:#4b6073;font-weight:700}' +
    '.g5-two{display:flex;gap:4mm;align-items:flex-start}.g5-two.eq>*{flex:1;min-width:0}.g5-wide{flex:1.5}.g5-side{flex:1;display:flex;flex-direction:column;gap:4mm}.g5-side>*{width:100%;box-sizing:border-box}' +
    '.g5-card{background:#fff;border:.3mm solid #cdd9d6;border-radius:3mm;padding:4mm 5mm;box-sizing:border-box}.g5-card h3{margin:0 0 2.2mm;font-size:12pt;color:#1f6f63;border-bottom:.3mm solid #e1ebe9;padding-bottom:1.6mm}.g5-card h3~h3{margin-top:5mm}' +
    '.g5-p{margin:0;font-size:10.5pt;line-height:1.8;color:#24425a}.g5-goals{margin:0;padding:0;list-style:none;counter-reset:g}.g5-goals li{counter-increment:g;position:relative;padding:1.8mm 11mm 1.8mm 0;font-size:10.5pt;line-height:1.6;color:#14263a;border-bottom:.2mm dashed #dfe9e7}.g5-goals li::before{content:counter(g);position:absolute;inset-inline-start:0;top:1.6mm;width:7mm;height:7mm;border-radius:50%;background:var(--pc);color:#fff;font-weight:800;font-size:9pt;display:flex;align-items:center;justify-content:center}' +
    '.g5-goals li{padding-inline-start:10mm;padding-inline-end:0}' +
    '.g5-dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:2mm 5mm;font-size:10pt}.g5-dl dt{color:#6b7f90;font-weight:700}.g5-dl dd{margin:0;color:#14263a;font-weight:700}' +
    '.g5-stg{display:flex;align-items:center;gap:4mm}.g5-stg .g4-ring{width:30mm;height:30mm}.g5-tls{flex:1;display:grid;grid-template-columns:1fr 1fr;gap:2.4mm}.g5-tls .g4-tl b{font-size:17pt}' +
    '.g5-empty{margin:0;color:#8aa3a0;font-size:9.5pt;border:.3mm dashed #cdd9d6;border-radius:2mm;padding:4mm;text-align:center}.g5-note{margin:3mm 0 0;font-size:8pt;color:#6b7f90}' +
    '.g5-cnt{background:var(--pc);color:#fff;border-radius:4mm;padding:0 3mm;font-size:9pt;margin-inline-start:2mm}' +
    '.g5-mg{display:grid;grid-template-columns:1fr 1fr;gap:3mm}.g5-mb{display:flex;align-items:center;gap:3mm;background:#f6faf9;border:.25mm solid #dbe7e4;border-radius:2.5mm;padding:2mm 3mm}.g5-mb b{display:block;font-size:10pt;color:#14263a}.g5-mb em{font-style:normal;font-size:8.4pt;color:#4b6073}' +
    '.g5-swg{display:grid;grid-template-columns:1fr 1fr;gap:4mm}.g5-sw{border-radius:3mm;border:.3mm solid;padding:3mm 5mm;min-height:66mm;box-sizing:border-box}.g5-sw h3{margin:0 0 2mm;font-size:12.5pt;display:flex;align-items:center;gap:3mm}.g5-sw h3 i{font-style:normal;width:9mm;height:9mm;border-radius:2mm;color:#fff;display:flex;align-items:center;justify-content:center;font-size:12pt;font-weight:800}' +
    '.g5-sw ul{margin:0;padding:0 5mm 0 0;font-size:10pt;line-height:1.7;color:#14263a}.g5-sw.s{background:#eaf6f1;border-color:#9fd3bf}.g5-sw.s i{background:#1f7a6c}.g5-sw.w{background:#fdf0ec;border-color:#e8b4a6}.g5-sw.w i{background:#c0553a}.g5-sw.o{background:#eaf1fb;border-color:#a9c4e8}.g5-sw.o i{background:#2f6fb0}.g5-sw.t{background:#fdf6e3;border-color:#e7cf8f}.g5-sw.t i{background:#b8860b}' +
    '.g5-pt{width:100%;border-collapse:collapse;table-layout:fixed;font-size:9.4pt}.g5-pt col.a{width:10mm}.g5-pt col.c{width:50mm}.g5-pt col.d{width:34mm}.g5-pt col.e{width:22mm}.g5-pt col.f{width:78mm}.g5-pt col.c{width:36mm}.g5-pt col.d{width:30mm}.g5-out ul{margin:0;padding:0 4mm 0 0;font-size:8.4pt;line-height:1.45}.g5-na{color:#8aa3a0}.g5-pt th{background:#1f7a6c;color:#fff;padding:2mm 2mm;text-align:right;font-size:9pt}.g5-pt td{border:.2mm solid #d4dfdd;padding:1.9mm 2mm;vertical-align:middle;line-height:1.35}.g5-pt tbody tr:nth-child(even) td{background:#f7faf9}' +
    '.g4-tg.ok{background:#1f7a6c}' +
    '.g5-et{flex:1;border-collapse:collapse;font-size:9.4pt;width:100%}.g5-et th{background:#1f7a6c;color:#fff;padding:1.8mm 2mm;font-size:8.6pt;text-align:right}.g5-et td{border:.2mm solid #d4dfdd;padding:1.8mm 2mm;vertical-align:middle}.g5-et tbody tr:nth-child(even) td{background:#f7faf9}.g5-nm{text-align:center;font-weight:800}.g5-nm.ok{color:#1f7a6c}.g5-nm.wr{color:#b36b05}.g5-en{font-weight:700;color:#14263a}' +
    '.g5-pb{display:inline-block;width:20mm;height:2.4mm;background:#dfe9e7;border-radius:2mm;vertical-align:middle;overflow:hidden}.g5-pb i{display:block;height:100%;background:#1f7a6c}.g5-et small{font-size:7.6pt;color:#4b6073;margin-inline-start:1.5mm}' +
    '.g5-og{display:grid;grid-template-columns:1fr 1fr;gap:3.5mm}.g5-ot{display:flex;gap:4mm;align-items:flex-start;background:#f6faf9;border:.3mm solid #cdd9d6;border-radius:3mm;padding:4mm 5mm}.g5-ot b{flex:none;width:9mm;height:9mm;border-radius:50%;background:var(--pc);color:#fff;display:flex;align-items:center;justify-content:center;font-size:11pt}.g5-ot span{font-size:11pt;line-height:1.6;color:#14263a}' +
    '.g6-dot{display:inline-block;width:2.6mm;height:2.6mm;border-radius:50%;margin-inline-end:1.6mm;flex:none;vertical-align:middle}.g6-gl{display:block;font-size:7.8pt;color:#6b7f90;margin-top:.8mm;font-weight:400}.g6-mg{grid-template-columns:1fr 1fr}' +
    '.g6-lg{display:flex;flex-wrap:wrap;gap:2mm 5mm;font-size:8.6pt;color:#24425a;margin:-1mm 0 3mm}.g6-wt col.w{width:14mm}.g6-wt col.x{width:24mm}.g6-wn{text-align:center;font-weight:800;font-size:12pt;color:#1f6f63;background:#eef6f4!important}' +
    '.g6-ul{margin:0;padding:0;list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:.6mm 5mm;font-size:8.6pt}.g6-ul li{display:flex;align-items:baseline;gap:1mm;line-height:1.35}.g6-ul b{font-weight:700;color:#14263a}.g6-ul em{font-style:normal;color:#6b7f90;font-size:7.6pt;white-space:nowrap}.g6-ul em::before{content:"· "}.g6-yl{font-size:10pt;gap:2mm 6mm}' +
    '.g6-hd{display:flex;align-items:center;justify-content:space-between;gap:6mm;margin:-1mm 0 4mm;padding-bottom:3mm;border-bottom:.7mm solid #1f7a6c;position:relative}.g6-hd::after{content:"";position:absolute;inset-inline-start:0;bottom:-1.6mm;width:28mm;height:.7mm;background:#d9a441}' +
    '.g6-hd h2{margin:0;font-size:17pt;color:#14263a;text-align:center;flex:1}.g6-hd-r{display:flex;align-items:center;gap:3mm;min-width:62mm}.g6-hd-r b,.g6-hd-l b{display:block;font-size:10.5pt;color:#1f6f63}.g6-hd small{display:block;font-size:7.8pt;color:#6b7f90}.g6-hd-l{min-width:62mm;text-align:left}.g6-hd-l b{font-size:11.5pt}' +
    '.g6-cvt>div{display:flex;flex-direction:column;line-height:1.5}.g6-logo{height:13mm;width:auto;max-width:22mm;object-fit:contain}.g6-cvt{flex-direction:row!important;align-items:center;gap:6mm}.g6-cvt .g6-logo{height:24mm;max-width:40mm}' +
    '.g6-grp{border-inline-start:1.2mm solid var(--c);background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--c) 7%,#fff));border-radius:1.5mm;padding:1.2mm 2.5mm 1.4mm;margin-bottom:1.6mm}.g6-grp:last-child{margin-bottom:0}' +
    '.g6-pn{display:block;font-size:8.6pt;font-weight:800;color:var(--c);margin-bottom:.6mm;filter:brightness(.8)}.g6-pn small{background:var(--c);color:#fff;border-radius:3mm;padding:0 1.8mm;font-size:7.4pt;margin-inline-start:1mm;display:inline}' +
    '.g6-ul li{border-bottom:.2mm dotted #cdd9d6;padding-bottom:.4mm;justify-content:space-between}.g6-wn{width:15mm;text-align:center}.g6-wn b{display:block;font-size:16pt;line-height:1}.g6-wn small{display:block;font-size:7pt;color:#6b7f90;font-weight:600}' +
    '.g6-wd{text-align:center;font-size:8.2pt;color:#24425a;font-weight:700;line-height:1.35}.g6-wd i{font-style:normal;color:#8aa3a0;font-weight:400;font-size:7pt}' +
    '.g6-wt td{vertical-align:top;padding:1.6mm 2mm}.g6-et td{padding:1.1mm 2mm}.g6-et th{padding:1.4mm 2mm}' +
    '.g6-hd h2 small{display:block;font-size:8.6pt;color:#6b7f90;font-weight:600;margin-top:.8mm}' +
    '.g6-toc{margin:6mm 14mm;padding:0;list-style:none;counter-reset:t}.g6-toc li{display:flex;align-items:baseline;gap:3mm;font-size:13pt;padding:3.2mm 0;color:#14263a}.g6-toc li::before{counter-increment:t;content:counter(t);width:9mm;height:9mm;border-radius:50%;background:#1f7a6c;color:#fff;font-weight:800;font-size:10pt;display:flex;align-items:center;justify-content:center;flex:none;align-self:center}.g6-toc i{flex:1;border-bottom:.35mm dotted #9bb5b1;transform:translateY(-1mm)}.g6-toc b{color:#1f6f63}' +
    '.g6-pf{flex:1;min-width:0;border:.3mm solid #cdd9d6;border-top:2mm solid var(--c);border-radius:3mm;padding:4mm 5mm;background:#fff}.g6-pf-h{display:flex;justify-content:space-between;align-items:baseline;gap:3mm;margin-bottom:3mm}.g6-pf-h b{font-size:13pt;color:#14263a}.g6-pf-h span{font-size:8.6pt;color:#fff;background:var(--c);padding:.6mm 3mm;border-radius:4mm;white-space:nowrap}' +
    '.g6-pf-c{display:flex;align-items:center;gap:3mm;background:#f6faf9;border-radius:2.5mm;padding:2.5mm 3mm}.g6-pf-c small{display:block;font-size:7.6pt;color:#6b7f90}.g6-pf-c b{display:block;font-size:10pt}.g6-pf-c em{font-style:normal;font-size:8pt;color:#4b6073}.g6-pf-d{margin-inline-start:auto;text-align:left}' +
    '.g6-pf h4{margin:3.5mm 0 1.6mm;font-size:10pt;color:#1f6f63}.g6-chips{display:flex;flex-wrap:wrap;gap:1.4mm}.g6-chips span{background:#e8f3f0;color:#1f6f63;border-radius:3mm;padding:.5mm 2.4mm;font-size:8.2pt;font-weight:700}.g6-chips small{color:#6b7f90}' +
    '.g6-gl{margin:0;padding:0 5mm 0 0;font-size:8.6pt;line-height:1.55;color:#24425a}.g6-gl li{padding:.4mm 0;border-bottom:.2mm dotted #dfe9e7}' +
    '.g6-mb{align-items:flex-start}.g6-mb small{display:block;font-size:7.8pt;color:#6b7f90}.g6-rl{display:flex;flex-wrap:wrap;gap:1mm;margin-top:1mm}.g6-rl em{font-style:normal;font-size:7.8pt;background:#e8f3f0;color:#1f6f63;border-radius:3mm;padding:.3mm 2mm;font-weight:700}' +
    '.g6-wk{display:grid;grid-template-columns:auto 1fr auto;grid-template-areas:"n d s" "p p p";gap:2mm 6mm;align-items:center;background:linear-gradient(100deg,#1f7a6c,#2b8f8a);color:#fff;border-radius:3mm;padding:3.5mm 6mm;margin-bottom:3.5mm}.g6-wk-n{grid-area:n;text-align:center;background:#fff;color:#1f6f63;border-radius:3mm;padding:1.2mm 5mm}.g6-wk-n small{display:block;font-size:8pt;font-weight:700}.g6-wk-n b{display:block;font-size:24pt;line-height:1}' +
    '.g6-wk-d{grid-area:d}.g6-wk-d b{display:block;font-size:13pt}.g6-wk-d span{font-size:10pt;opacity:.9}.g6-wk-s{grid-area:s;display:flex;gap:2mm}.g6-wk-s .g4-tl{background:rgba(255,255,255,.16);border:0;color:#fff;min-width:19mm}.g6-wk-s .g4-tl b{color:#fff;font-size:15pt}.g6-wk-s .g4-tl span{color:#e3f4f0;font-size:7.6pt}' +
    '.g6-wk-p{grid-area:p;display:flex;flex-wrap:wrap;gap:1.6mm 3mm}.g6-wk-p span{background:rgba(255,255,255,.95);color:#14263a;border-radius:3mm;padding:.5mm 2.6mm;font-size:8.4pt;font-weight:700}.g6-wk-p b{background:var(--c);color:#fff;border-radius:3mm;padding:0 1.6mm;margin-inline-start:.8mm}' +
    '.g6-cg{display:grid;gap:2.6mm}.g6-cg.c0,.g6-cg.c1{grid-template-columns:1fr 1fr}.g6-cg.c2{grid-template-columns:1fr 1fr 1fr}' +
    '.g6-cd{border:.3mm solid #d4dfdd;border-inline-start:1.6mm solid var(--c);border-radius:2.5mm;padding:2.4mm 3mm;background:#fff;box-sizing:border-box;break-inside:avoid}.g6-cd-t{display:flex;align-items:center;gap:2.4mm}.g6-cd-n{flex:1;min-width:0}.g6-cd-n b{display:block;font-size:10.4pt;color:#14263a;line-height:1.3}.g6-cd-n span{font-size:8pt;color:#4b6073}' +
    '.g6-cd-m{display:flex;flex-wrap:wrap;gap:1mm 2.4mm;margin-top:1.6mm;font-size:7.8pt;color:#6b7f90}.g6-cd-pl{color:var(--c);font-weight:800;filter:brightness(.8)}.g6-cd-g,.g6-cd-o{margin:1.4mm 0 0;font-size:8pt;line-height:1.45;color:#24425a}.g6-cd-g b,.g6-cd-o b{color:#1f6f63}' +
    '.g6-cd.l2{padding:1.8mm 2.4mm}.g6-cd.l2 .g6-cd-n b{font-size:9pt}.g6-cd.l2 .g5-av.sm{width:9mm;height:9mm}.g6-cd .g4-tg{white-space:nowrap}' +
    '.g6-ap{font-size:12pt;line-height:2;margin:8mm 6mm}.g6-sgs{display:grid;grid-template-columns:repeat(3,1fr);gap:8mm;margin:14mm 6mm}.g6-sg{border:.3mm solid #cdd9d6;border-radius:3mm;padding:5mm;text-align:center}.g6-sg b{display:block;font-size:11pt;color:#1f6f63}.g6-sg-n{display:block;min-height:6mm;font-size:10.5pt;font-weight:700;margin:2mm 0 10mm}.g6-sg i{display:block;border-bottom:.3mm solid #8aa3a0;margin:8mm 4mm 1mm}.g6-sg small{font-size:8pt;color:#6b7f90}' +
    '.g5-ft{display:flex;justify-content:space-between;margin-top:auto}' +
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
    var g = groupOf(model);
    if (!g.models.some(function (m) { return m[0] === +model; })) model = g.models[0][0];
    var ov = document.createElement('div');
    ov.id = ID;
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-label', g.title);
    ov.innerHTML = '<div class="sr-bar"><b>' + g.title + '</b>' +
      '<select id="sr-term" aria-label="الفصل الدراسي"><option value="1">الفصل الدراسي الأول</option><option value="2">الفصل الدراسي الثاني</option></select>' +
      '<div class="sr-pls"><button type="button" class="x" id="sr-plb" aria-expanded="false"></button><div class="sr-pop" id="sr-pop" hidden></div></div>' +
      '<select id="sr-wk" aria-label="الأسبوع" hidden></select>' +
      '<select id="sr-dom" aria-label="المجال" hidden></select>' +
      '<select id="sr-model" aria-label="التقرير">' + g.models.map(function (m) { return '<option value="' + m[0] + '">' + m[1] + '</option>'; }).join('') + '</select>' +
      '<label class="sr-dn" id="sr-dnl" hidden><input type="checkbox" id="sr-dn" checked> المنفذة فقط</label>' +
      '<span class="sr-zm"><button type="button" class="x" id="sr-zo" aria-label="تصغير">−</button><button type="button" class="x" id="sr-zi" aria-label="تكبير">+</button></span>' +
      '<button type="button" class="p" id="sr-pdf">حفظ PDF (A4)</button>' +
      /* الطباعة المباشرة تحترم المقاس في غير سفاري فقط */
      (/Apple/.test(navigator.vendor || '') ? '' : '<button type="button" class="x" id="sr-print">طباعة</button>') +
      '<button type="button" class="x" id="sr-close" aria-label="إغلاق">إغلاق ✕</button></div>' +
      '<div class="sr-body" id="sr-body"></div>';
    document.body.appendChild(ov);
    document.body.classList.add('sr-open');
    var sel = ov.querySelector('#sr-term');
    sel.value = String(t);
    var plans = visPL();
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
    mdl.value = String(model);
    var draw = function () { ov.querySelector('#sr-body').innerHTML = (+mdl.value === 2 ? reportHTML2 : reportHTML)(+sel.value); };
    sel.onchange = draw; mdl.onchange = draw;
    var draw0 = draw, wkSel = ov.querySelector('#sr-wk');
    /* قائمة أسابيع الفصل للتقرير الأسبوعي؛ تبدأ بالأسبوع الجاري */
    var fillWeeks = function () {
      var weeks = (DATA.weeks || []).filter(function (w) { return +w.term === +sel.value; });
      if (wkSel.dataset.term === sel.value) return;
      wkSel.dataset.term = sel.value;
      wkSel.innerHTML = weeks.map(function (w) { return '<option value="' + w.number + '">الأسبوع ' + w.number + ' (' + dmy(w.start_date) + ')</option>'; }).join('');
      if (weeks.length) wkSel.value = String(currentWeek(weeks));
    };
    var domSel = ov.querySelector('#sr-dom');
    /* قائمة مجالات برامج الخطط المختارة (ضمن صلاحية المستخدم) */
    var fillDoms = function () {
      var ids = chosen(), seen = {}, cur = domSel.value;
      visP().forEach(function (p) { if (p.status !== 'ملغي' && ids.indexOf(String(p.plan_id)) >= 0) seen[domOf(p)] = 1; });
      domSel.innerHTML = '<option value="">كل المجالات</option>' + Object.keys(seen).sort(function (a, b) { return a.localeCompare(b); }).map(function (d) { return '<option value="' + esc(d) + '">' + esc(d) + '</option>'; }).join('');
      if (cur && seen[cur]) domSel.value = cur;
    };
    draw = function () {
      var body = ov.querySelector('#sr-body');
      domSel.hidden = +mdl.value !== 10 && +mdl.value !== 11;
      if (!domSel.hidden) fillDoms();
      wkSel.hidden = +mdl.value !== 9;
      if (!wkSel.hidden) fillWeeks();
      var acm = +mdl.value === 7 || +mdl.value === 8 || +mdl.value === 11;
      var sc = scope();
      if (sc.kind === 'none') {
        ov.querySelector('#sr-dnl').hidden = true;
        body.innerHTML = '<div class="sr-empty">هذه التقارير متاحة لمسؤولي الخطط ومنفذي البرامج بعد تسجيل الدخول.</div>';
        return;
      }
      ov.querySelector('#sr-dnl').hidden = !acm;
      if (acm && window.SP_achievement) {
        window.SP_achievement.ensureStyle();
        body.innerHTML = window.SP_achievement.html(+mdl.value, +sel.value, chosen(), ov.querySelector('#sr-dn').checked, domSel.value);
        body.querySelectorAll('img').forEach(function (im) { im.loading = 'eager'; });
        window.SP_achievement.fit();
        window.SP_achievement.load().then(function (ch) { if (ch && document.getElementById(ID)) draw(); });
      } else if (+mdl.value === 10) { body.innerHTML = reportDomains(+sel.value, domSel.value); fit(); }
      else if (+mdl.value === 9) { body.innerHTML = reportWeekly(+sel.value, +wkSel.value); fit(); }
      else if (+mdl.value === 2) {
        var n = 1, z;
        do { body.innerHTML = reportHTML2(+sel.value, n); z = fit(); n++; } while (z < .85 && n <= 4);
      } else if (+mdl.value === 6) { body.innerHTML = reportHTML6(+sel.value); body.querySelectorAll('img').forEach(function (im) { im.loading = 'eager'; }); fit(); }
      else if (+mdl.value === 5) { body.innerHTML = reportHTML5(); body.querySelectorAll('img').forEach(function (im) { im.loading = 'eager'; }); fit(); }
      else if (+mdl.value === 4) { body.innerHTML = reportHTML4(+sel.value); body.querySelectorAll('img').forEach(function (im) { im.loading = 'eager'; }); fit(); }
      else { draw0(); fit(); }
      if (!acm && sc.kind !== 'full') body.querySelectorAll('.sr-pg').forEach(function (pg) {
        pg.insertAdjacentHTML('beforeend', '<span class="sr-scope">نطاق التقرير: ' + esc(sc.label) + '</span>');
      });
      scalePages();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fit(); if (acm && window.SP_achievement) window.SP_achievement.fit(); scalePages(); });
    };
    sel.onchange = draw; mdl.onchange = draw;
    ov.querySelector('#sr-dn').onchange = draw;
    wkSel.onchange = draw;
    domSel.onchange = draw;
    ZM = 1;
    ov.querySelector('#sr-zi').onclick = function () { ZM = Math.min(4, ZM * 1.4); scalePages(); };
    ov.querySelector('#sr-zo').onclick = function () { ZM = Math.max(1, ZM / 1.4); scalePages(); };
    var pr = ov.querySelector('#sr-print');
    if (pr) pr.onclick = function () { window.print(); };
    ov.querySelector('#sr-pdf').onclick = function () {
      var m = ov.querySelector('#sr-model');
      window.SP_pdf.save(ov, m.options[m.selectedIndex].textContent.replace(/[()]/g, '').trim() + (!domSel.hidden && domSel.value ? ' - ' + domSel.value : ''));
    };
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
    body.querySelectorAll('.sr-pg').forEach(function (pg) {
      var PW = pg.offsetWidth || (297 / 25.4 * 96), PH = pg.offsetHeight || (209 / 25.4 * 96);
      var z = Math.min(1, (ov.clientWidth - 20) / PW) * ZM;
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

  /* تصغير كتلة داخل صفحة بنسبة z دون خاصية zoom: سفاري الآيباد يصغّر بها الأعمدة ولا يصغّر الخط، فيتشوّه التقرير.
     نكبّر مساحة التخطيط بمقدار 1/z ثم نصغّرها بـ transform، والهامش السالب يبقي حيّزها في الصفحة كما هو. */
  function squeeze(el, W, H, z) {
    var w = W / z, h = H / z, s = el.style;
    s.flex = 'none'; s.minWidth = '0'; s.width = w + 'px'; s.height = h + 'px';
    s.marginInlineEnd = -(w - W) + 'px'; s.marginBottom = -(h - H) + 'px';
    s.transformOrigin = 'top right'; s.transform = 'scale(' + z + ')';
  }
  function unsqueeze(el) {
    var s = el.style;
    s.flex = s.minWidth = s.width = s.height = s.marginInlineEnd = s.marginBottom = s.transformOrigin = s.transform = '';
  }
  window.SP_squeeze = squeeze; window.SP_unsqueeze = unsqueeze;

  /* يضغط محتوى الصفحة تدريجيًا حتى يتسع فيها فلا يتداخل مع التذييل أو يُقص */
  function fit() {
    var minZ = 1;
    document.querySelectorAll('#' + ID + ' .g2').forEach(function (pg) {
      var inn = pg.querySelector('.g2-in');
      if (!inn) return;
      unsqueeze(inn);
      var cs = getComputedStyle(pg);
      var H = pg.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      var W = pg.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      var avail = H - 16, z = .96, n = 0;
      inn.classList.add('g2-measure');
      for (;;) {
        squeeze(inn, W, H, z);
        inn.style.height = 'auto';
        if (inn.scrollHeight * z <= avail || z <= .35 || n++ >= 70) break;
        z -= .02;
      }
      if (z < minZ) minZ = z;
      inn.classList.remove('g2-measure');
      squeeze(inn, W, H, z);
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
