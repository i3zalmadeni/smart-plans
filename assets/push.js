/* إشعارات الخطط الذكية: زر تذكير المنفذ، وبطاقة تحيل إلى «إشعارات لبيد». */
(function () {
  var SP = window.SP; if (!SP || !SP.ready) return;
  var LATER = 'sp-push-later';
  var later = function () { try { return Date.now() - Number(localStorage.getItem(LATER) || 0) < 7 * 864e5; } catch (e) { return false; } };
  var call = async function (body) { var r = await SP.sb.functions.invoke('sp-push', { body: body }); if (r.error) throw r.error; return r.data; };
  var card = function (html) {
    var d = document.createElement('div'); d.id = 'sp-push-card'; d.setAttribute('role', 'region'); d.setAttribute('aria-label', 'الإشعارات');
    d.style.cssText = 'position:fixed;z-index:90;inset-inline:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 12px);max-width:440px;margin-inline:auto;background:var(--surface,#fff);color:var(--ink,#0d2b45);border:1px solid var(--line,#e2edf1);border-top:5px solid var(--brand,#0f8a94);border-radius:16px;box-shadow:0 12px 34px rgba(0,0,0,.18);padding:14px 16px';
    d.innerHTML = html; document.body.appendChild(d);
    d.querySelector('[data-later]').onclick = function () { try { localStorage.setItem(LATER, Date.now()); } catch (e) {} d.remove(); };
    return d;
  };
  // زر «إشعار» في صفوف البرامج: تذكير من منسق الخطة يصل إلى جوال المنفذ
  var say = function (text, ok) {
    var old = document.getElementById('sp-push-msg'); if (old) old.remove();
    var d = document.createElement('div'); d.id = 'sp-push-msg'; d.setAttribute('role', 'alert'); d.textContent = text;
    d.style.cssText = 'position:fixed;z-index:200;inset-inline:12px;top:calc(env(safe-area-inset-top,0px) + 14px);max-width:440px;margin-inline:auto;padding:14px 18px;border-radius:14px;font-weight:700;text-align:center;color:#fff;box-shadow:0 12px 30px rgba(0,0,0,.25);background:' + (ok ? '#1f7a4d' : '#a85b00');
    d.onclick = function () { d.remove(); }; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 7000);
  };
  document.addEventListener('click', async function (e) {
    var b = e.target.closest && e.target.closest('[data-push]'); if (!b) return;
    e.preventDefault(); b.disabled = true;
    var who = b.getAttribute('data-owner') || 'المنفذ';
    var r = await SP.sb.rpc('sp_push_remind', { p_pid: b.getAttribute('data-push') });
    b.disabled = false;
    if (r.error) return say('تعذر إرسال الإشعار. حاول مرة أخرى.');
    if (r.data === 'sent') return say('أُرسل الإشعار إلى ' + who + ' ✅', true);
    if (r.data === 'no_owner') return say('هذا البرنامج غير مرتبط بمنفذ من منسوبي النواة.');
    if (r.data === 'recent') return say('أُرسل تذكير بهذا البرنامج خلال الساعة الأخيرة.');
    if (r.data === 'self') return say('أنت منفذ هذا البرنامج، والتذكير لا يُرسل إلى صاحبه.');
    say('وُضع التذكير في «إشعارات لبيد» لدى ' + who + '، ولم يفعّل إشعارات الجوال بعد. للتنبيه الفوري استخدم «تذكير» (واتساب).');
  });

  // التفعيل صار في «إشعارات لبيد». يُلغى اشتراك الخطط القديم متى فُعّل الجديد حتى لا يتكرر الإشعار.
  SP.ready.then(async function () {
    if (!SP.signedIn) return;
    try {
      if ('serviceWorker' in navigator) {
        var lb = await navigator.serviceWorker.getRegistration('/digital-core/');
        if (lb && lb.pushManager && await lb.pushManager.getSubscription()) {
          var old = await navigator.serviceWorker.getRegistration('/smart-plans/');
          var s = old && old.scope.indexOf('/smart-plans/') > 0 && await old.pushManager.getSubscription();
          if (s) { await call({ action: 'unsubscribe', subscription: s.toJSON() }); await s.unsubscribe(); }
          return;
        }
      }
    } catch (e) { console.warn('push', e); }
    if (!later()) card('<b>إشعارات لبيد</b><p style="margin:6px 0 10px">إشعاراتك صارت في صفحة واحدة خفيفة. افتحها وفعّل الإشعارات منها.</p><a class="btn pri" href="/digital-core/notifications.html">فتح إشعارات لبيد</a> <button type="button" class="btn" data-later>لاحقاً</button>');
  });
})();
