/* إشعارات الخطط الذكية: بطاقة «تفعيل الإشعارات» لكل منسوب مسجَّل الدخول. */
(function () {
  var SP = window.SP; if (!SP || !SP.ready) return;
  var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var supported = 'serviceWorker' in navigator && 'PushManager' in window && !!window.Notification;
  var LATER = 'sp-push-later';
  var later = function () { try { return Date.now() - Number(localStorage.getItem(LATER) || 0) < 7 * 864e5; } catch (e) { return false; } };
  var call = async function (body) { var r = await SP.sb.functions.invoke('sp-push', { body: body }); if (r.error) throw r.error; return r.data; };
  var bytes = function (s) { var b = atob((s + '==='.slice((s.length + 3) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, function (c) { return c.charCodeAt(0); }); };
  var card = function (html) {
    var d = document.createElement('div'); d.id = 'sp-push-card'; d.setAttribute('role', 'region'); d.setAttribute('aria-label', 'الإشعارات');
    d.style.cssText = 'position:fixed;z-index:90;inset-inline:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 12px);max-width:440px;margin-inline:auto;background:var(--surface,#fff);color:var(--ink,#0d2b45);border:1px solid var(--line,#e2edf1);border-top:5px solid var(--brand,#0f8a94);border-radius:16px;box-shadow:0 12px 34px rgba(0,0,0,.18);padding:14px 16px';
    d.innerHTML = html; document.body.appendChild(d);
    d.querySelector('[data-later]').onclick = function () { try { localStorage.setItem(LATER, Date.now()); } catch (e) {} d.remove(); };
    return d;
  };
  var laterBtn = '<button type="button" class="btn" data-later>لاحقاً</button>';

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
    if (who === (SP.access && SP.access.name)) return say('أنت منفذ هذا البرنامج، والتذكير لا يُرسل إلى صاحبه.');
    say(who + ' لم يفعّل الإشعارات بعد. استخدم زر «تذكير» (واتساب).');
  });

  SP.ready.then(async function () {
    if (!SP.signedIn) return;
    if (ios && !installed) { if (!later()) card('<b>تصلك الإشعارات على جوالك</b><p style="margin:6px 0 10px">اضغط زر المشاركة في Safari ثم «إضافة إلى الشاشة الرئيسية»، وافتح الخطط الذكية من الأيقونة.</p>' + laterBtn); return; }
    if (!supported || Notification.permission === 'denied') return;
    var reg, key, sub;
    try {
      await navigator.serviceWorker.register('sw.js'); reg = await navigator.serviceWorker.ready;
      sub = await reg.pushManager.getSubscription();
      // خروج المستخدم يلغي إشعارات هذا الجهاز، فلا تصل إلى من يستعمله بعده
      var out = SP.signOut;
      if (out) SP.signOut = async function () { try { var s = await reg.pushManager.getSubscription(); if (s) { await call({ action: 'unsubscribe', subscription: s.toJSON() }); await s.unsubscribe(); } } catch (e) {} return out(); };
      if (sub && Notification.permission === 'granted') { await call({ action: 'subscribe', subscription: sub.toJSON() }); return; }
      if (later()) return;
      key = (await call({ action: 'key' })).key; // يُجهَّز قبل الضغط لأن آيفون يشترط طلب الإذن من لمسة مباشرة
    } catch (e) { console.warn('push', e); return; }
    var d = card('<b>فعّل الإشعارات</b><p style="margin:6px 0 10px">ليصلك إسناد البرامج واعتماد التقارير وما ينتظر اعتمادك.</p><button type="button" class="btn pri" data-on>تفعيل</button> ' + laterBtn);
    d.querySelector('[data-on]').onclick = async function () {
      var p = d.querySelector('p');
      try {
        if ((await Notification.requestPermission()) !== 'granted') { p.textContent = 'لم يُسمح بالإشعارات. يمكنك تفعيلها من إعدادات الجهاز.'; return; }
        var s = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }));
        await call({ action: 'subscribe', subscription: s.toJSON() });
        p.textContent = 'فُعّلت الإشعارات على هذا الجهاز ✅'; d.querySelector('[data-on]').remove(); setTimeout(function () { d.remove(); }, 3000);
      } catch (e) { console.warn('push', e); p.textContent = 'تعذر التفعيل. حدّث الصفحة وحاول مرة أخرى.'; }
    };
  });
})();
