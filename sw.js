// عامل الخدمة: يعرض الإشعار الواصل ويفتح الصفحة عند الضغط عليه. لا يخزّن أي ملفات.
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data.json(); } catch (x) { d = {}; }
  e.waitUntil(self.registration.showNotification(d.title || "الخطط الذكية", { body: d.body || "", icon: "assets/icon-192.png", dir: "rtl", lang: "ar", data: { url: d.url || "./" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow(new URL(e.notification.data.url, self.registration.scope).href));
});
