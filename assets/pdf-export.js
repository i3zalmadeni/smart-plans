/* ===== حفظ التقارير ملف PDF بمقاس A4 بالعرض =====
 * سفاري (الآيباد والآيفون والماك) يتجاهل «@page size» فيطبع التقرير بمقاس غير A4، فنصنع الملف بأنفسنا:
 * كل صفحة تقرير (.sr-pg) تُرسم صورةً وتوضع في صفحة A4 بالعرض كاملةً (هوامش التقرير داخل الصفحة نفسها).
 */
(function () {
  'use strict';
  var W = 841.89, H = 595.28;            /* A4 بالعرض بالنقاط */
  var FONTS = 'https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap';
  var libP = null, fontP = null;

  function lib() {
    if (window.modernScreenshot) return Promise.resolve(window.modernScreenshot);
    return libP || (libP = new Promise(function (ok, no) {
      var s = document.createElement('script');
      s.src = 'assets/vendor/modern-screenshot.js';
      s.onload = function () { ok(window.modernScreenshot); };
      s.onerror = function () { libP = null; s.remove(); no(new Error('تعذّر تحميل أداة الحفظ')); };
      document.head.appendChild(s);
    }));
  }
  function dataURL(blob) {
    return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsDataURL(blob); });
  }
  /* خط «تجوّل» يُضمَّن داخل الصورة وإلا رُسم النص بخط بديل؛ وإن تعذّر جلبه نكمل بخط الجهاز */
  function fontCss() {
    return fontP || (fontP = fetch(FONTS).then(function (r) { return r.text(); }).then(function (css) {
      var urls = (css.match(/url\((https:[^)]+)\)/g) || []).map(function (u) { return u.slice(4, -1); });
      return Promise.all(urls.map(function (u) { return fetch(u).then(function (r) { return r.blob(); }).then(dataURL).then(function (d) { css = css.split(u).join(d); }); }))
        .then(function () { return css; });
    }).catch(function () { fontP = null; return ''; }));
  }

  /* ملف PDF بسيط: صفحة لكل صورة JPEG */
  function makePDF(shots) {
    var enc = new TextEncoder(), parts = [], len = 0, offs = [];
    var put = function (x) { var b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
    var obj = function (n, body, stream) {
      offs[n] = len; put(n + ' 0 obj\n' + body + '\n');
      if (stream) { put('stream\n'); put(stream); put('\nendstream\n'); }
      put('endobj\n');
    };
    put('%PDF-1.4\n%âãÏÓ\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Count ' + shots.length + ' /Kids [' + shots.map(function (s, i) { return (3 + i * 3) + ' 0 R'; }).join(' ') + '] >>');
    shots.forEach(function (s, i) {
      /* الصفحة الطولية A4 بهامش 5 مم، والعرضية تملأ الورقة */
      var tall = s.h > s.w, PW = tall ? H : W, PH = tall ? W : H, iw = PW, ih = PH, ix = 0, iy = 0;
      if (tall) { iw = PW - 28.35; ih = iw * s.h / s.w; if (ih > PH - 28.35) { ih = PH - 28.35; iw = ih * s.w / s.h; } ix = (PW - iw) / 2; iy = PH - 14.17 - ih; }
      var p = 3 + i * 3, draw = enc.encode('q ' + iw + ' 0 0 ' + ih + ' ' + ix + ' ' + iy + ' cm /Im0 Do Q');
      obj(p, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /XObject << /Im0 ' + (p + 2) + ' 0 R >> >> /Contents ' + (p + 1) + ' 0 R >>');
      obj(p + 1, '<< /Length ' + draw.length + ' >>', draw);
      obj(p + 2, '<< /Type /XObject /Subtype /Image /Width ' + s.w + ' /Height ' + s.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + s.data.length + ' >>', s.data);
    });
    var xref = len, n = 3 + shots.length * 3;
    put('xref\n0 ' + n + '\n0000000000 65535 f \n');
    for (var k = 1; k < n; k++) put(('0000000000' + offs[k]).slice(-10) + ' 00000 n \n');
    put('trailer\n<< /Size ' + n + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF');
    return new Blob(parts, { type: 'application/pdf' });
  }
  function bytes(url) {
    var b = atob(url.slice(url.indexOf(',') + 1)), a = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
    return a;
  }

  /* pages: عناصر صفحات التقرير؛ tick(i, n) للتقدم؛ stop() للإلغاء */
  function build(pages, tick, stop) {
    return Promise.all([lib(), fontCss()]).then(function (r) {
      var ms = r[0], css = r[1], shots = [];
      var next = function (i) {
        if (stop && stop()) return Promise.resolve(null);
        if (i >= pages.length) return Promise.resolve(makePDF(shots));
        if (tick) tick(i + 1, pages.length);
        return ms.domToCanvas(pages[i], {
          scale: 2, backgroundColor: '#ffffff', font: css ? { cssText: css } : undefined,
          width: pages[i].offsetWidth, height: pages[i].offsetHeight,
          /* المعاينة تضع الصفحة بموضع مطلق فيحمل «left» إزاحة سالبة على الشاشات الضيقة؛ تُصفَّر */
          style: { transform: 'none', position: 'relative', left: '0', right: 'auto', top: '0', bottom: 'auto', inset: '0 auto auto 0', margin: '0', boxShadow: 'none', borderRadius: '0' }
        }).then(function (cv) {
          shots.push({ w: cv.width, h: cv.height, data: bytes(cv.toDataURL('image/jpeg', .9)) });
          cv.width = cv.height = 0;
          return new Promise(function (ok) { setTimeout(ok, 0); }).then(function () { return next(i + 1); });
        });
      };
      return next(0);
    });
  }

  /* نافذة التقدم، ثم زرّا المشاركة والتنزيل (المشاركة تحتاج ضغطة جديدة من المستخدم) */
  /* pagesIn: صفحات جاهزة (تقرير طولي) فيبدأ التنزيل تلقائياً؛ done: تنظيف بعد التجهيز */
  function save(root, name, pagesIn, done) {
    var pages = pagesIn || [].slice.call(root.querySelectorAll('.sr-body .sr-pg'));
    var end = function () { if (done) { done(); done = null; } };
    if (!pages.length || root.querySelector('.pdfx')) { end(); return; }
    var box = document.createElement('div'), stopped = false, url = '';
    box.className = 'pdfx';
    box.setAttribute('role', 'dialog');
    box.setAttribute('style', 'position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;background:rgba(10,30,40,.55);padding:16px');
    box.innerHTML = '<div style="background:#fff;color:#14263a;border-radius:14px;padding:20px 22px;min-width:260px;text-align:center;display:flex;flex-direction:column;gap:12px">' +
      '<b class="pdfx-t" aria-live="polite">جارٍ تجهيز الملف…</b><div class="pdfx-a" style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap"></div>' +
      '<button type="button" class="pdfx-x" style="border:0;background:none;color:#64788a;font:inherit;cursor:pointer">إلغاء</button></div>';
    root.appendChild(box);
    var title = box.querySelector('.pdfx-t'), acts = box.querySelector('.pdfx-a'), x = box.querySelector('.pdfx-x');
    x.onclick = function () { stopped = true; end(); if (url) URL.revokeObjectURL(url); box.remove(); };
    var BTN = 'border:0;border-radius:8px;padding:10px 18px;font:inherit;font-weight:700;cursor:pointer;text-decoration:none;background:#1f7a6d;color:#fff';
    build(pages, function (i, n) { title.textContent = 'جارٍ تجهيز الصفحة ' + i + ' من ' + n + '…'; }, function () { return stopped; }).then(function (blob) {
      if (!blob || stopped) return;
      var file = name + '.pdf';
      title.textContent = 'الملف جاهز — ' + pages.length + ' صفحة (A4' + (pagesIn ? '' : ' بالعرض') + ')';
      url = URL.createObjectURL(blob);
      var f = null;
      try { f = new File([blob], file, { type: 'application/pdf' }); } catch (e) { f = null; }
      if (f && navigator.canShare && navigator.canShare({ files: [f] })) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'pdfx-share'; b.setAttribute('style', BTN); b.textContent = 'طباعة أو مشاركة';
        b.onclick = function () { navigator.share({ files: [f] }).catch(function () { }); };
        acts.appendChild(b);
      }
      var a = document.createElement('a');
      a.className = 'pdfx-dl'; a.href = url; a.download = file; a.setAttribute('style', BTN); a.textContent = 'تنزيل الملف';
      acts.appendChild(a);
      x.textContent = 'إغلاق';
      end();
      if (pagesIn) a.click();
    }).catch(function (e) {
      title.textContent = 'تعذّر تجهيز الملف. أعد المحاولة.';
      x.textContent = 'إغلاق';
      end();
      if (window.console) console.error(e);
    });
  }

  window.SP_pdf = { build: build, save: save };
})();
