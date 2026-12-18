/// <reference path="../pb_data/types.d.ts" />
// Kurze Bild-Adresse /blob/<id> -> eigentliche Datei
routerAdd("GET", "/blob/{id}", (e) => {
  const id = e.request.pathValue("id");
  let r;
  try { r = $app.findRecordById("assets", id) } catch (err) { return e.string(404, "nicht gefunden") }
  e.response.header().set("Cache-Control", "private, max-age=31536000, immutable");
  return e.redirect(302, "/api/files/assets/" + id + "/" + r.get("file"));
});
