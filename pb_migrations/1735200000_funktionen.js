/// <reference path="../pb_data/types.d.ts" />
// Rolle + Funktion je Nutzer (Vorschlag #8):
//  - Mitarbeiter: Projektleitung (bearbeitet zugewiesene Projekte) oder Beobachter (sieht zugewiesene Projekte)
//  - Nachunternehmer: Bauleitung, Architekt, Fachplaner, Sachverständiger, Objektverwaltung, Ansprechpartner Firma
//    sehen, was ihre Firma betrifft, und Mängel, bei denen sie als zuständige Person eingetragen sind
//  - Beobachter dürfen „alle Projekte ansehen“ (projects_ro = "*")
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  if (!users.fields.getByName("funktion")) users.fields.add(new TextField({ name: "funktion", max: 100 }));
  app.save(users);

  // bestehende Nutzer: Funktion vorbelegen, Rechte bleiben unverändert
  for (const u of app.findRecordsByFilter("users", "funktion = ''", "", 0, 0)) {
    const role = u.getString("role");
    const f = role === "admin" ? "Admin" : role === "mitarbeiter" ? (u.getString("projects") ? "Projektleitung" : "Beobachter") : role === "nachunternehmer" ? "Ansprechpartner Firma" : "";
    if (f) { u.set("funktion", f); app.saveNoValidate(u) }
  }

  const docs = app.findCollectionByNameOrId("docs");
  const inProj = '(@request.auth.projects = "*" || (project != "" && @request.auth.projects ~ project))';
  const inRO = '(@request.auth.projects_ro = "*" || (project != "" && @request.auth.projects_ro ~ project))';
  const mine = '((kind != "defect" && kind != "unterlage" && kind != "protokoll")'
    + ' || (firma != "" && firma = @request.auth.firma)'
    + ' || (kind = "defect" && @request.auth.name != "" && data.person = @request.auth.name))';
  const read = '@request.auth.role = "admin"'
    + ' || (@request.auth.role = "mitarbeiter" && (kind = "template" || kind = "stamm" || ' + inProj + ' || ' + inRO + '))'
    + ' || (@request.auth.role = "nachunternehmer" && (kind = "project" || kind = "plan" || kind = "defect" || kind = "unterlage" || kind = "protokoll") && ' + inProj
    + ' && ' + mine
    + ' && (kind != "protokoll" || data.status != "entwurf"))';
  docs.listRule = read; docs.viewRule = read; docs.updateRule = read;
  app.save(docs);
}, (app) => {});
