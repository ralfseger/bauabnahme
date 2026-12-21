/// <reference path="../pb_data/types.d.ts" />
// Projektrechte: Mitarbeiter können je Projekt „Bearbeiten“ (projects) oder „Nur ansehen“ (projects_ro) erhalten.
// Schreiben prüft pb_hooks/rights.pb.js nur gegen „projects“ – „projects_ro“ gibt ausschließlich Leserecht.
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  if (!users.fields.getByName("projects_ro")) users.fields.add(new TextField({ name: "projects_ro", max: 20000 }));
  app.save(users);
  const docs = app.findCollectionByNameOrId("docs");
  const inProj = '(@request.auth.projects = "*" || (project != "" && @request.auth.projects ~ project))';
  const inRO = '(project != "" && @request.auth.projects_ro ~ project)';
  const read = '@request.auth.role = "admin"'
    + ' || (@request.auth.role = "mitarbeiter" && (kind = "template" || kind = "stamm" || ' + inProj + ' || ' + inRO + '))'
    + ' || (@request.auth.role = "nachunternehmer" && (kind = "project" || kind = "plan" || kind = "defect") && ' + inProj
    + ' && (kind != "defect" || (firma != "" && firma = @request.auth.firma)))';
  docs.listRule = read; docs.viewRule = read; docs.updateRule = read;
  app.save(docs);
}, (app) => {});
