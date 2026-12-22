// Gemeinsame Hilfsfunktionen für die Rechteprüfung (per require geladen)
function data(r) {
  const v = r.get("data");
  if (v == null) return {};
  try { const s = typeof v === "string" ? v : r.getString("data"); return s ? JSON.parse(s) : {} } catch (e) { return {} }
}
// Art, Projekt und Firma aus dem Pfad und den Daten ableiten – nie vom Client übernehmen
function derive(r) {
  const s = (r.getString("parent") || "").split("/");
  let kind = "other", project = "";
  if (s[1] === "projects" && s.length === 2) { kind = "project"; project = r.id }
  else if (s[1] === "projects" && s.length === 4) { project = s[2]; kind = s[3] === "plans" ? "plan" : s[3] === "defects" ? "defect" : s[3] === "unterlagen" ? "unterlage" : s[3] === "protokolle" ? "protokoll" : s[3] === "mails" ? "mail" : "other" }
  else if (s[1] === "templates" && s.length === 2) { kind = "template" }
  else if (s[1] === "stammdaten" && s.length === 2) { kind = "stamm" }
  r.set("kind", kind); r.set("project", project);
  r.set("firma", kind === "defect" || kind === "unterlage" || kind === "protokoll" ? String(data(r).firma || "").trim() : "");
}
function role(e) { if (e.hasSuperuserAuth && e.hasSuperuserAuth()) return "admin"; return e.auth ? e.auth.getString("role") : "" }
function inProject(auth, project) {
  const p = auth.getString("projects") || "";
  return p === "*" || (project !== "" && p.split(/[\s,]+/).indexOf(project) >= 0);
}
const NU_KEYS = ["status", "statusAt", "photos", "rueckmeldung", "rueckmeldungAt", "updated"];
// Nachunternehmer bei Unterlagen: Dateien hochladen, Eingang, Rückmeldung; Status nur auf „Erhalten“
const NU_UKEYS = ["dateien", "eingang", "status", "statusAt", "rueckmeldung", "rueckmeldungAt", "updated"];
module.exports = { data, derive, role, inProject, NU_KEYS, NU_UKEYS };
