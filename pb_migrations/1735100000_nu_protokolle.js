/// <reference path="../pb_data/types.d.ts" />
// Nachunternehmer sehen die unterschriebenen bzw. versendeten Protokolle ihrer Firma (nur lesen)
migrate((app) => {
  const docs = app.findCollectionByNameOrId("docs");
  const inProj = '(@request.auth.projects = "*" || (project != "" && @request.auth.projects ~ project))';
  const inRO = '(project != "" && @request.auth.projects_ro ~ project)';
  const read = '@request.auth.role = "admin"'
    + ' || (@request.auth.role = "mitarbeiter" && (kind = "template" || kind = "stamm" || ' + inProj + ' || ' + inRO + '))'
    + ' || (@request.auth.role = "nachunternehmer" && (kind = "project" || kind = "plan" || kind = "defect" || kind = "unterlage" || kind = "protokoll") && ' + inProj
    + ' && ((kind != "defect" && kind != "unterlage" && kind != "protokoll") || (firma != "" && firma = @request.auth.firma))'
    + ' && (kind != "protokoll" || data.status != "entwurf"))';
  docs.listRule = read; docs.viewRule = read; docs.updateRule = read;
  app.save(docs);
  const recs = app.findRecordsByFilter("docs", 'kind = "protokoll"', "", 0, 0);
  for (const r of recs) {
    let d = {}; try { d = JSON.parse(r.getString("data") || "{}") } catch (e) {}
    const f = String(d.firma || "").trim();
    if (r.getString("firma") !== f) { r.set("firma", f); app.saveNoValidate(r) }
  }
}, (app) => {});
