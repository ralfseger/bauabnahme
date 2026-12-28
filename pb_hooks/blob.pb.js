/// <reference path="../pb_data/types.d.ts" />
// Kurze Bild-Adresse /blob/<id> -> eigentliche Datei; /blob/<id>?klein=1 -> Vorschaubild (480 px breit)
routerAdd("GET", "/blob/{id}", (e) => {
  const id = e.request.pathValue("id");
  let r;
  try { r = $app.findRecordById("assets", id) } catch (err) { return e.string(404, "nicht gefunden") }
  e.response.header().set("Cache-Control", "private, max-age=31536000, immutable");
  return e.redirect(302, "/api/files/assets/" + id + "/" + r.get("file") + (e.request.url.query().get("klein") ? "?thumb=480x0" : ""));
});

// Stand der letzten OneDrive-Sicherung (nur für Admins)
routerAdd("GET", "/api/bauabnahme/backup", (e) => {
  const role = e.auth ? e.auth.getString("role") : "";
  if (!e.hasSuperuserAuth() && role !== "admin") return e.json(403, { message: "nur Admin" });
  let s = "";
  try { s = toString($os.readFile(__hooks + "/../../letztes-backup")).trim() } catch (err) {}
  return e.json(200, { status: s });
}, $apis.requireAuth());
