/// <reference path="../pb_data/types.d.ts" />
// Rollen: admin, mitarbeiter, nachunternehmer. Leserechte über Regeln, Schreibprüfung in pb_hooks/rights.pb.js
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  users.fields.add(new SelectField({ name: "role", values: ["admin", "mitarbeiter", "nachunternehmer"], maxSelect: 1 }));
  users.fields.add(new TextField({ name: "firma", max: 200 }));
  users.fields.add(new TextField({ name: "projects", max: 20000 }));
  users.listRule = 'id = @request.auth.id || @request.auth.role = "admin"';
  users.viewRule = users.listRule;
  users.createRule = '@request.auth.role = "admin"';
  users.updateRule = 'id = @request.auth.id || @request.auth.role = "admin"';
  users.deleteRule = '@request.auth.role = "admin"';
  users.manageRule = '@request.auth.role = "admin"';
  app.save(users);
  // bisherige Nutzer (vor Einführung der Rollen) werden Administratoren
  for (const u of app.findAllRecords("users")) { u.set("role", "admin"); app.save(u) }

  const docs = app.findCollectionByNameOrId("docs");
  docs.fields.add(new TextField({ name: "kind", max: 20 }));
  docs.fields.add(new TextField({ name: "project", max: 40 }));
  docs.fields.add(new TextField({ name: "firma", max: 200 }));
  const inProj = '(@request.auth.projects = "*" || (project != "" && @request.auth.projects ~ project))';
  const read = '@request.auth.role = "admin"'
    + ' || (@request.auth.role = "mitarbeiter" && (kind = "template" || ' + inProj + '))'
    + ' || (@request.auth.role = "nachunternehmer" && (kind = "project" || kind = "plan" || kind = "defect") && ' + inProj
    + ' && (kind != "defect" || (firma != "" && firma = @request.auth.firma)))';
  docs.listRule = read; docs.viewRule = read; docs.updateRule = read;
  docs.createRule = '@request.auth.role = "admin" || @request.auth.role = "mitarbeiter"';
  docs.deleteRule = '@request.auth.role = "admin" || @request.auth.role = "mitarbeiter"';
  app.save(docs);
  const lib = require(`${__hooks}/rights_lib.js`);
  for (const r of app.findAllRecords("docs")) { lib.derive(r); app.save(r) }

  const assets = app.findCollectionByNameOrId("assets");
  assets.deleteRule = '@request.auth.role = "admin" || @request.auth.role = "mitarbeiter"';
  app.save(assets);
}, (app) => {});
