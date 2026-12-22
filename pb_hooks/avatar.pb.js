/// <reference path="../pb_data/types.d.ts" />
// Avatare aller Nutzer (nur Name und Bild) für die Anzeige in der App
routerAdd("GET", "/api/ba/avatare", (e) => {
  const recs = $app.findRecordsByFilter("users", "avatar != ''", "", 0, 0);
  return e.json(200, { items: recs.map((r) => ({ id: r.id, name: r.getString("name"), email: r.getString("email"), avatar: r.getString("avatar") })) });
}, $apis.requireAuth());
