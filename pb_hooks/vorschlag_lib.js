// Abgleich des Projekts „Verbesserungsvorschläge“ mit GitHub-Issues.
// Server → GitHub: neue Vorschläge, Status, „Rückgängig machen“.
// GitHub → Server: Claude setzt ein Label set:arbeit | set:erledigt | set:frage | set:zurueckgenommen
// und schreibt eine Kommentarzeile „Rückmeldung: …“; der Server übernimmt das in den Vorschlag.
const REPO = "ralfseger/bauabnahme";
const MANAGED = (n) => n === "vorschlag" || n === "rueckgaengig" || n.indexOf("status:") === 0;
function data(r) { const v = r.get("data"); if (v == null) return {}; try { const s = typeof v === "string" ? v : r.getString("data"); return s ? JSON.parse(s) : {} } catch (e) { return {} } }
function token() {
  try { return toString($os.readFile($app.dataDir() + "/github_token")).trim() } catch (e) { return "" }
}
function api() { try { return toString($os.readFile($app.dataDir() + "/github_api")).trim() || "https://api.github.com" } catch (e) { return "https://api.github.com" } }
function gh(method, path, body) {
  const res = $http.send({
    url: api() + path, method, timeout: 30,
    headers: { "Authorization": "Bearer " + token(), "Accept": "application/vnd.github+json", "User-Agent": "bauabnahme-server", "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : "",
  });
  if (res.statusCode >= 300) throw new Error("GitHub " + method + " " + path + " → " + res.statusCode + " " + toString(res.body).slice(0, 200));
  return res.json;
}
function project() {
  const recs = $app.findRecordsByFilter("docs", "kind = 'project'", "", 0, 0);
  for (const r of recs) { const d = data(r); if (/verbesserungsvorschl/i.test(String(d.name || "") + " " + String(d.adresse || ""))) return r }
  return null;
}
function sig(d) { return [d.status || "offen", d.rueckgaengig ? 1 : 0, d.titel || "", d.beschreibung || "", d.gewerk || "", (d.fotos || []).length].join("|") }
function labels(d) { const l = ["vorschlag", "status:" + (d.status || "offen")]; if (d.rueckgaengig) l.push("rueckgaengig"); return l }
function body(d, r) {
  return [
    d.beschreibung || "(keine Beschreibung)",
    "",
    "---",
    `Vorschlag Nr. ${d.nr} aus der App (Datensatz ${r.id})`,
    d.gewerk ? "Gewerk: " + d.gewerk : "",
    d.erstelltVon ? "Angelegt von: " + d.erstelltVon : "",
    (d.fotos || []).length ? `Fotos: ${(d.fotos || []).length} (nur in der App sichtbar)` : "",
    d.rueckgaengig ? "\n**Der Administrator hat „Rückgängig machen“ gesetzt.**" : "",
    "",
    "_Diese Beschreibung wird vom Server gepflegt. Rückmeldungen bitte als Kommentar mit „Rückmeldung: …“ und einem Label set:arbeit, set:erledigt, set:frage oder set:zurueckgenommen._",
  ].filter((x) => x !== "").join("\n");
}
function run() {
  const log = [];
  if (!token()) return ["Kein GitHub-Schlüssel hinterlegt (pb_data/github_token)."];
  const p = project();
  if (!p) return ["Kein Projekt „Verbesserungsvorschläge“ gefunden."];
  const recs = $app.findRecordsByFilter("docs", "kind = 'defect' && project = {:p}", "", 0, 0, { p: p.id });
  const byIssue = {};
  // Server → GitHub
  for (const r of recs) {
    const d = data(r);
    try {
      if (!d.ghIssue) {
        const iss = gh("POST", `/repos/${REPO}/issues`, { title: `Vorschlag #${d.nr}: ${d.titel || "(ohne Titel)"}`, body: body(d, r), labels: labels(d) });
        d.ghIssue = iss.number; d.ghState = sig(d);
        if (d.status === "abgenommen") gh("PATCH", `/repos/${REPO}/issues/${iss.number}`, { state: "closed" });
        r.set("data", d); $app.save(r); log.push(`Issue #${iss.number} für Vorschlag ${d.nr} angelegt`);
      } else if (d.ghState !== sig(d)) {
        const cur = gh("GET", `/repos/${REPO}/issues/${d.ghIssue}`);
        const keep = (cur.labels || []).map((x) => x.name).filter((n) => !MANAGED(n));
        gh("PATCH", `/repos/${REPO}/issues/${d.ghIssue}`, { title: `Vorschlag #${d.nr}: ${d.titel || "(ohne Titel)"}`, body: body(d, r), labels: labels(d).concat(keep), state: d.status === "abgenommen" ? "closed" : "open" });
        d.ghState = sig(d); r.set("data", d); $app.save(r); log.push(`Issue #${d.ghIssue} aktualisiert`);
      }
    } catch (err) { log.push("Fehler bei Vorschlag " + d.nr + ": " + String(err)) }
    if (d.ghIssue) byIssue[d.ghIssue] = r;
  }
  // GitHub → Server
  let issues = [];
  try { issues = gh("GET", `/repos/${REPO}/issues?labels=vorschlag&state=all&per_page=100`) || [] } catch (err) { log.push(String(err)); return log }
  for (const iss of issues) {
    const set = (iss.labels || []).map((x) => x.name).filter((n) => n.indexOf("set:") === 0);
    if (!set.length) continue;
    const r = byIssue[iss.number];
    try {
      if (r) {
        const d = data(r), what = set[set.length - 1].slice(4);
        const cs = gh("GET", `/repos/${REPO}/issues/${iss.number}/comments?per_page=100`) || [];
        let rm = "";
        for (const c of cs) { const m = String(c.body || "").match(/Rückmeldung:\s*([\s\S]*)/); if (m) rm = m[1].trim() }
        if (d.status !== "abgenommen") {
          if (what === "arbeit" && d.status !== "arbeit") { d.status = "arbeit"; d.statusAt = Date.now() }
          if (what === "erledigt" && d.status !== "erledigt") { d.status = "erledigt"; d.statusAt = Date.now() }
          if (what === "zurueckgenommen") { d.status = "erledigt"; d.statusAt = Date.now(); d.rueckgaengig = false; d.zurueckgenommen = true }
          if (rm && rm !== d.rueckmeldung) { d.rueckmeldung = rm; d.rueckmeldungAt = Date.now() }
          r.set("data", d); $app.save(r); log.push(`Vorschlag ${d.nr}: ${what} übernommen`);
        }
      }
      for (const n of set) gh("DELETE", `/repos/${REPO}/issues/${iss.number}/labels/${encodeURIComponent(n)}`);
    } catch (err) { log.push("Fehler bei Issue #" + iss.number + ": " + String(err)) }
  }
  return log;
}
module.exports = { run };
