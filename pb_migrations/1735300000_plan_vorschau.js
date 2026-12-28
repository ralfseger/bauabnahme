/// <reference path="../pb_data/types.d.ts" />
// Kleine Vorschaubilder für die Planauswahl: PocketBase erzeugt sie beim ersten Abruf selbst.
// Gilt auch für bereits hochgeladene Pläne; an den Dateien und Daten ändert sich nichts.
migrate((app) => {
  const c = app.findCollectionByNameOrId("assets");
  c.fields.getByName("file").thumbs = ["480x0"];
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId("assets");
  c.fields.getByName("file").thumbs = [];
  app.save(c);
});
