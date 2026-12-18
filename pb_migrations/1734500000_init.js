/// <reference path="../pb_data/types.d.ts" />
// Legt die Datenstrukturen der Bauabnahme an. Nur angemeldete Nutzer haben Zugriff.
migrate((app) => {
  const auth = '@request.auth.id != ""';
  const docs = new Collection({
    type: "base", name: "docs",
    listRule: auth, viewRule: auth, createRule: auth, updateRule: auth, deleteRule: auth,
    fields: [
      { name: "parent", type: "text", required: true, max: 500 },
      { name: "data", type: "json", maxSize: 5000000 },
      { name: "created", type: "autodate", onCreate: true },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE INDEX idx_docs_parent ON docs (parent)"],
  });
  app.save(docs);
  const assets = new Collection({
    type: "base", name: "assets",
    listRule: auth, viewRule: auth, createRule: auth, updateRule: null, deleteRule: auth,
    fields: [
      { name: "file", type: "file", required: true, maxSelect: 1, maxSize: 52428800 },
      { name: "created", type: "autodate", onCreate: true },
    ],
  });
  app.save(assets);
  // keine Selbstregistrierung: Nutzer legt nur der Administrator an
  const users = app.findCollectionByNameOrId("users");
  users.createRule = null;
  app.save(users);
}, (app) => {
  for (const n of ["docs", "assets"]) { try { app.delete(app.findCollectionByNameOrId(n)) } catch (e) {} }
});
