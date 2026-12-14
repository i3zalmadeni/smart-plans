/* روابط الإشعارات المباشرة:
 *   #review-<سجل التنفيذ>  نافذة مراجعة التقرير واعتماده
 *   #task-<البرنامج>       صفحة البرنامج للتوثيق (مع طلب الدخول إن لزم)
 *   #my                    «برامجي» (مع التبديل إلى لوحة المنفّذ إن لزم) */
(function () {
  var SP = window.SP; if (!SP || !SP.ready) return;
  var switchTo = function (view) { // يبقى الرابط كما هو ويُعاد التحميل بالدور المطلوب
    if (!SP.rvCan || !window.RoleSwitch || SP.rvCoord === (view === 'coord')) return false;
    return SP.sb.auth.getSession().then(function (r) { RoleSwitch.save('smart_plans', r.data.session.user.id, view); location.reload(); }), true;
  };
  var go = function (hash) { history.replaceState(null, '', location.pathname + location.search + hash); route(); };
  var review = function (id, left) {
    if (location.hash !== '#review-' + id) return;
    var ready = window.CD_reviewReport && typeof EX !== 'undefined' && EX.some(function (e) { return String(e.id) === id; });
    if (ready) { go('#admin-follow'); setTimeout(function () { CD_reviewReport(id); }, 0); return; }
    if (left > 0) return void setTimeout(function () { review(id, left - 1); }, 250);
    go('#admin-follow'); if (window.toast) toast('التقرير غير موجود، وقد يكون حُذف.');
  };
  var open = function () {
    var m = (location.hash || '').match(/^#(review|task)-([A-Za-z0-9-]+)$|^#(my)$/);
    if (!m) return;
    SP.ready.then(function () {
      if (m[3]) { if (!switchTo('teacher')) location.replace('#me'); return; }
      if (!SP.signedIn) return SP.login();
      if (m[1] === 'task') return location.replace('#p-' + m[2]);
      if (switchTo('coord')) return;
      if (!SP.can('approve')) return location.replace('#report-' + m[2]);
      review(m[2], 60);
    });
  };
  addEventListener('hashchange', open); open();
})();
