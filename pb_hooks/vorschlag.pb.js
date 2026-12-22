/// <reference path="../pb_data/types.d.ts" />
// Verbesserungsvorschläge ↔ GitHub alle 10 Minuten abgleichen
cronAdd("ba_vorschlag_sync", "*/10 * * * *", () => {
  try { const log = require(`${__hooks}/vorschlag_lib.js`).run(); if (log.length) $app.logger().info("Vorschlag-Abgleich", "log", log.join(" | ")) }
  catch (err) { $app.logger().warn("Vorschlag-Abgleich fehlgeschlagen", "error", String(err)) }
});
// Sofort abgleichen (nur Administrator), z. B. zum Testen
routerAdd("POST", "/api/ba/vorschlag-sync", (e) => {
  const L = require(`${__hooks}/rights_lib.js`);
  if (L.role(e) !== "admin") return e.json(403, { message: "Nur für Administratoren." });
  try { return e.json(200, { log: require(`${__hooks}/vorschlag_lib.js`).run() }) }
  catch (err) { return e.json(500, { message: String(err) }) }
}, $apis.requireAuth());
