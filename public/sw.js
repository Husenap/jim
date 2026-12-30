self.addEventListener("push", function (event) {
  if (event.data) {
    let data;
    try {
      data = event.data.json();
    } catch {
      return;
    }
    if (!data || typeof data !== "object" || typeof data.title !== "string")
      return;
    const options = {
      body: data.body,
      icon: data.icon || "/icon-512x512.png",
      badge: "/badge.png",
      vibrate: [100, 50, 100],
      data,
    };
    event.waitUntil(self.registration.showNotification(data.title, options));
  }
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  // Only same-origin, root-relative paths: reject protocol-relative
  // (`//evil.com`), absolute URLs, and non-strings.
  const path = event.notification.data?.path;
  const target =
    typeof path === "string" && path.startsWith("/") && !path.startsWith("//")
      ? path
      : "/";
  event.waitUntil(self.clients.openWindow(target));
});
