/// <reference path="../pb_data/types.d.ts" />
// Vorschlag #28: beteiligte Firmen (Logik in beteiligte_lib.js)
onRecordAfterCreateSuccess((e) => { require(`${__hooks}/beteiligte_lib.js`).addFirma(e.record); e.next() }, "docs");
onRecordAfterUpdateSuccess((e) => { require(`${__hooks}/beteiligte_lib.js`).addFirma(e.record); e.next() }, "docs");
// Beobachter dürfen keine Dateien hochladen oder löschen
onRecordCreateRequest((e) => { if (e.auth && e.auth.getString("funktion") === "Beobachter") throw new ForbiddenError("Beobachter haben nur Lesezugriff."); e.next() }, "assets");
onRecordDeleteRequest((e) => { if (e.auth && e.auth.getString("funktion") === "Beobachter") throw new ForbiddenError("Beobachter haben nur Lesezugriff."); e.next() }, "assets");
