/// <reference path="../pb_data/types.d.ts" />
// Nachunternehmer sehen in freigegebenen Projekten auch die Unterlagen, die ihrer Firma zugeordnet sind
migrate((app) => {
  const docs = app.findCollectionByNameOrId("docs");
  const inProj = '(@request.auth.projects = "*" || (project != "" && @request.auth.projects ~ project))';
  const inRO = '(project != "" && @request.auth.projects_ro ~ project)';
  const read = '@request.auth.role = "admin"'
    + ' || (@request.auth.role = "mitarbeiter" && (kind = "template" || kind = "stamm" || ' + inProj + ' || ' + inRO + '))'
    + ' || (@request.auth.role = "nachunternehmer" && (kind = "project" || kind = "plan" || kind = "defect" || kind = "unterlage") && ' + inProj
    + ' && ((kind != "defect" && kind != "unterlage") || (firma != "" && firma = @request.auth.firma)))';
  docs.listRule = read; docs.viewRule = read; docs.updateRule = read;
  app.save(docs);
  // Firma-Spalte bei bestehenden Unterlagen nachtragen
  const recs = app.findRecordsByFilter("docs", 'kind = "unterlage"', "", 0, 0);
  for (const r of recs) {
    let d = {}; try { d = JSON.parse(r.getString("data") || "{}") } catch (e) {}
    const f = String(d.firma || "").trim();
    if (r.getString("firma") !== f) { r.set("firma", f); app.saveNoValidate(r) }
  }
}, (app) => {});
