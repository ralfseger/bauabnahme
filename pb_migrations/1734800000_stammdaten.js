/// <reference path="../pb_data/types.d.ts" />
// Stammdaten (Firmen und Personen): lesen Admin und Mitarbeiter, Nachunternehmer nicht
migrate((app) => {
  const docs = app.findCollectionByNameOrId("docs");
  const inProj = '(@request.auth.projects = "*" || (project != "" && @request.auth.projects ~ project))';
  const read = '@request.auth.role = "admin"'
    + ' || (@request.auth.role = "mitarbeiter" && (kind = "template" || kind = "stamm" || ' + inProj + '))'
    + ' || (@request.auth.role = "nachunternehmer" && (kind = "project" || kind = "plan" || kind = "defect") && ' + inProj
    + ' && (kind != "defect" || (firma != "" && firma = @request.auth.firma)))';
  docs.listRule = read; docs.viewRule = read; docs.updateRule = read;
  app.save(docs);
}, (app) => {});
