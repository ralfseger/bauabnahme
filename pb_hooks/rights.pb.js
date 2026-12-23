/// <reference path="../pb_data/types.d.ts" />
// Schreibrechte je Rolle. Jede Funktion lädt die Hilfsfunktionen selbst (eigener Kontext je Hook).

onRecordCreateRequest((e) => {
  const L = require(`${__hooks}/rights_lib.js`);
  L.derive(e.record);
  const role = L.role(e), k = e.record.getString("kind");
  // Wer einen Mangel angelegt hat, setzt der Server – nicht der Client
  if (k === "defect" && e.auth) {
    const d = L.data(e.record);
    d.erstelltVon = e.auth.getString("name") || e.auth.getString("email");
    d.erstelltVonId = e.auth.id;
    if (!d.created) d.created = Date.now();
    e.record.set("data", d);
  }
  if (role === "admin") return e.next();
  if (role !== "mitarbeiter") throw new ForbiddenError("Keine Berechtigung zum Anlegen.");
  if (e.auth.getString("funktion") === "Beobachter") throw new ForbiddenError("Beobachter haben nur Lesezugriff.");
  if (k === "template" || k === "stamm") return e.next();
  if ((k === "plan" || k === "defect" || k === "unterlage" || k === "protokoll" || k === "mail") && L.inProject(e.auth, e.record.getString("project"))) return e.next();
  throw new ForbiddenError("Projekte legt nur der Administrator an.");
}, "docs");

onRecordUpdateRequest((e) => {
  const L = require(`${__hooks}/rights_lib.js`);
  const old = e.record.original();
  if (e.record.getString("parent") !== old.getString("parent")) throw new ForbiddenError("Verschieben nicht erlaubt.");
  L.derive(e.record);
  const role = L.role(e), k = e.record.getString("kind");
  if (role === "admin") return e.next();
  if (role === "mitarbeiter") {
    if (e.auth.getString("funktion") === "Beobachter") throw new ForbiddenError("Beobachter haben nur Lesezugriff.");
    if (k === "project") {
      const a = L.data(old), b = L.data(e.record);
      for (const key of ["name", "adresse", "ag", "an", "bl", "nr", "created", "vergabe", "firmen"]) {
        if (JSON.stringify(a[key]) !== JSON.stringify(b[key])) throw new ForbiddenError("Projektdaten ändert nur der Administrator.");
      }
    }
    if (k !== "template" && k !== "stamm" && !L.inProject(e.auth, e.record.getString("project"))) throw new ForbiddenError("Kein Zugriff auf dieses Projekt.");
    return e.next();
  }
  if (role === "nachunternehmer" && k === "unterlage") {
    const a = L.data(old), b = L.data(e.record);
    const keys = {}; Object.keys(a).forEach((x) => keys[x] = 1); Object.keys(b).forEach((x) => keys[x] = 1);
    for (const key in keys) {
      if (L.NU_UKEYS.indexOf(key) >= 0) continue;
      if (JSON.stringify(a[key]) !== JSON.stringify(b[key])) throw new ForbiddenError("Nachunternehmer dürfen nur Dateien und Rückmeldung ergänzen.");
    }
    if (a.status !== b.status && !(b.status === "erhalten" && a.status === "fehlt")) throw new ForbiddenError("Den Status prüft die Bauleitung.");
    const oldF = (a.dateien || []).map((f) => f.id), newF = (b.dateien || []).map((f) => f.id);
    if (oldF.some((id) => newF.indexOf(id) < 0)) throw new ForbiddenError("Vorhandene Dateien kann nur die Bauleitung entfernen.");
    return e.next();
  }
  if (role === "nachunternehmer") {
    if (k !== "defect") throw new ForbiddenError("Keine Berechtigung.");
    const a = L.data(old), b = L.data(e.record);
    const keys = {}; Object.keys(a).forEach((x) => keys[x] = 1); Object.keys(b).forEach((x) => keys[x] = 1);
    for (const key in keys) {
      if (L.NU_KEYS.indexOf(key) >= 0) continue;
      if (JSON.stringify(a[key]) !== JSON.stringify(b[key])) throw new ForbiddenError("Nachunternehmer dürfen nur Status, Fotos und Rückmeldung ändern.");
    }
    if (a.status !== b.status) {
      if (a.status === "abgenommen" || ["arbeit", "erledigt", "offen"].indexOf(b.status) < 0 || (b.status === "offen" && a.status === "abgenommen"))
        throw new ForbiddenError("Diesen Status kann nur die Bauleitung setzen.");
    }
    return e.next();
  }
  throw new ForbiddenError("Keine Berechtigung.");
}, "docs");

onRecordDeleteRequest((e) => {
  const L = require(`${__hooks}/rights_lib.js`);
  const role = L.role(e), k = e.record.getString("kind");
  if (role === "admin") return e.next();
  if (role === "mitarbeiter" && e.auth.getString("funktion") === "Beobachter") throw new ForbiddenError("Beobachter haben nur Lesezugriff.");
  if (role === "mitarbeiter" && (k === "template" || k === "stamm" || ((k === "plan" || k === "defect" || k === "unterlage" || k === "protokoll" || k === "mail") && L.inProject(e.auth, e.record.getString("project"))))) return e.next();
  throw new ForbiddenError("Keine Berechtigung zum Löschen.");
}, "docs");

// Nachunternehmer sehen vom Projekt nur Name/Adresse/Nummer – keine Zahlen, Teilnehmer oder Unterschriften
onRecordEnrich((e) => {
  const L = require(`${__hooks}/rights_lib.js`);
  const auth = e.requestInfo && e.requestInfo.auth;
  if (!auth || auth.collection().name !== "users" || auth.getString("role") !== "nachunternehmer") return e.next();
  if (e.record.getString("kind") === "project") {
    const d = L.data(e.record);
    e.record.set("data", { name: d.name || "", adresse: d.adresse || "", nr: d.nr || "", created: d.created || 0 });
  }
  e.record.hide("firma");
  return e.next();
}, "docs");

// Rolle, Firma und Projektfreigaben darf nur der Administrator ändern
onRecordUpdateRequest((e) => {
  const L = require(`${__hooks}/rights_lib.js`);
  if (L.role(e) === "admin") return e.next();
  const o = e.record.original();
  for (const f of ["role", "funktion", "firma", "projects", "projects_ro", "email", "verified"]) {
    if (String(o.get(f)) !== String(e.record.get(f))) throw new ForbiddenError("Diese Angabe ändert nur der Administrator.");
  }
  return e.next();
}, "users");
