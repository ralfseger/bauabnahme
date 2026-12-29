// Hilfsfunktionen für den Mail-Workflow (Postausgang). Entwürfe werden nie automatisch versendet –
// erst ein Admin oder Mitarbeiter gibt jede Mail im Postausgang frei.
function data(r) {
  const v = r.get("data");
  if (v == null) return {};
  try { const s = typeof v === "string" ? v : r.getString("data"); return s ? JSON.parse(s) : {} } catch (e) { return {} }
}
const STL = { offen: "Offen", arbeit: "In Bearbeitung", erledigt: "Erledigt", abgenommen: "Abgenommen" };
function fmtD(s) { if (!s) return ""; const p = String(s).split("-"); return p.length === 3 ? `${p[2]}.${p[1]}.${p[0]}` : s }
function ymd(d) { return d.toISOString().slice(0, 10) }
function personRec(name) {
  if (!name) return null;
  const n = String(name).trim().toLowerCase();
  const recs = $app.findRecordsByFilter("docs", "kind = 'stamm'", "", 0, 0);
  for (const r of recs) { const d = data(r); if (d.typ === "person" && String(d.name || "").trim().toLowerCase() === n) return d }
  return null;
}
function personTo(name) { const d = personRec(name); return d && d.email ? { name: d.name, email: d.email, rolle: "Zuständige Person" } : null }
function userTo(id) {
  if (!id) return null;
  try { const u = $app.findRecordById("users", id); const em = u.getString("email"); return em ? { name: u.getString("name") || em, email: em, rolle: "Ersteller" } : null } catch (e) { return null }
}
function projTitle(pid) {
  try { const d = data($app.findRecordById("docs", pid)); return [d.adresse, d.name].filter(Boolean).join(" – ") || "Projekt" } catch (e) { return "Projekt" }
}
function uniq(list, skipEmail) {
  const seen = {}; const out = [];
  for (const x of list) {
    if (!x || !x.email) continue;
    const k = x.email.toLowerCase();
    if (seen[k] || (skipEmail && k === String(skipEmail).toLowerCase())) continue;
    seen[k] = 1; out.push(x);
  }
  return out;
}
function findDraft(key) {
  try { return $app.findFirstRecordByFilter("docs", "kind = 'mail' && data.key = {:k}", { k: key }) } catch (e) { return null }
}
// Entwurf anlegen; mit replace wird ein noch nicht gesendeter Entwurf mit gleichem Schlüssel ersetzt
function draft(pid, d, replace) {
  if (!d.an || !d.an.length) return;
  const old = d.key ? findDraft(d.key) : null;
  if (old) {
    const od = data(old);
    if (!replace || od.status !== "entwurf") return;
    old.set("data", Object.assign(od, d, { created: Date.now() })); $app.save(old); return;
  }
  const r = new Record($app.findCollectionByNameOrId("docs"));
  r.set("parent", `shared/projects/${pid}/mails`); r.set("kind", "mail"); r.set("project", pid); r.set("firma", "");
  r.set("data", Object.assign({ status: "entwurf", created: Date.now() }, d));
  $app.save(r);
}
function defectLines(pid, d) {
  return [
    "Projekt: " + projTitle(pid),
    `Mangel Nr. ${d.nr}: ${d.titel || "(ohne Bezeichnung)"}`,
    d.einheit || d.raum ? "Ort: " + [d.einheit, d.raum].filter(Boolean).join(", ") : "",
    d.gewerk ? "Gewerk: " + d.gewerk : "",
    d.firma ? "Firma: " + d.firma : "",
    d.frist ? "Frist zur Beseitigung: " + fmtD(d.frist) : "",
    "Status: " + (STL[d.status] || d.status || ""),
    d.beschreibung ? "\nBeschreibung:\n" + d.beschreibung : "",
  ].filter(Boolean).join("\n");
}
function sig() { return "\n\nZur App: {{LINK}}\n\nMit freundlichen Grüßen\nVBMH-Bauabnahme\n(automatisch vorbereitete Nachricht)" }
module.exports = { data, STL, fmtD, ymd, personTo, userTo, projTitle, uniq, draft, defectLines, sig };
