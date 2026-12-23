/// <reference path="../pb_data/types.d.ts" />
// Mail-Workflow: Entwürfe im Postausgang bei Zuweisung, Statusänderung und Fristen; Versand erst nach Freigabe

// Zuweisung einer Person und Statusänderung eines Mangels → Entwürfe
onRecordUpdateRequest((e) => {
  const M = require(`${__hooks}/mail_lib.js`);
  if (e.record.getString("kind") !== "defect") return e.next();
  const before = M.data(e.record.original());
  e.next();
  try {
    const d = M.data(e.record), pid = e.record.getString("project"), id = e.record.id;
    const actor = e.auth ? e.auth.getString("email") : "";
    const pTo = d.wfPerson === false ? null : M.personTo(d.person);
    const cTo = d.wfErsteller === false ? null : M.userTo(d.erstelltVonId);
    if (d.person && d.person !== before.person && pTo) {
      M.draft(pid, {
        key: `${id}:person:${d.person}`, anlass: "zuweisung", defectId: id, an: M.uniq([pTo]),
        betreff: `Mangel Nr. ${d.nr} zugewiesen – ${M.projTitle(pid)}`,
        text: `Guten Tag ${pTo.name},\n\nIhnen wurde folgender Mangel zur Bearbeitung zugewiesen:\n\n${M.defectLines(pid, d)}${M.sig()}`,
      });
    }
    if (before.status && d.status !== before.status) {
      const an = M.uniq([pTo, cTo], actor);
      if (an.length) M.draft(pid, {
        key: `${id}:status`, anlass: "status", defectId: id, an,
        betreff: `Status geändert: Mangel Nr. ${d.nr} ist jetzt „${M.STL[d.status] || d.status}“ – ${M.projTitle(pid)}`,
        text: `Guten Tag,\n\nder Status des folgenden Mangels wurde von „${M.STL[before.status] || before.status}“ auf „${M.STL[d.status] || d.status}“ geändert:\n\n${M.defectLines(pid, d)}${d.rueckmeldung ? "\n\nRückmeldung der Firma:\n" + d.rueckmeldung : ""}${M.sig()}`,
      }, true);
    }
  } catch (err) { $app.logger().warn("Mail-Entwurf fehlgeschlagen", "error", String(err)) }
}, "docs");

// Täglich 6 Uhr (UTC): Erinnerungen 7 Tage vor Fristablauf und am Fristtag
cronAdd("ba_fristen", "0 6 * * *", () => {
  const M = require(`${__hooks}/mail_lib.js`);
  const today = M.ymd(new Date()), in7 = M.ymd(new Date(Date.now() + 7 * 864e5));
  const recs = $app.findRecordsByFilter("docs", "kind = 'defect'", "", 0, 0);
  for (const r of recs) {
    try {
      const d = M.data(r);
      if (!d.frist || (d.status !== "offen" && d.status !== "arbeit")) continue;
      const art = d.frist === in7 ? "frist7" : d.frist === today ? "frist0" : "";
      if (!art) continue;
      const pid = r.getString("project");
      const an = M.uniq([d.wfPerson === false ? null : M.personTo(d.person), d.wfErsteller === false ? null : M.userTo(d.erstelltVonId)]);
      M.draft(pid, {
        key: `${r.id}:${art}:${d.frist}`, anlass: art, defectId: r.id, an,
        betreff: (art === "frist7" ? "Erinnerung: Frist in 7 Tagen" : "Frist läuft heute ab") + ` – Mangel Nr. ${d.nr} – ${M.projTitle(pid)}`,
        text: `Guten Tag,\n\n${art === "frist7" ? "in 7 Tagen, am " + M.fmtD(d.frist) + "," : "heute, am " + M.fmtD(d.frist) + ","} läuft die Frist zur Beseitigung des folgenden Mangels ab:\n\n${M.defectLines(pid, d)}\n\nBitte geben Sie eine Rückmeldung zum Stand der Arbeiten.${M.sig()}`,
      });
    } catch (err) { $app.logger().warn("Fristen-Erinnerung fehlgeschlagen", "id", r.id, "error", String(err)) }
  }
});

// Freigabe: eine Mail aus dem Postausgang versenden (je Empfänger einzeln)
routerAdd("POST", "/api/ba/mail/{id}/send", (e) => {
  const L = require(`${__hooks}/rights_lib.js`);
  const role = L.role(e);
  let r;
  try { r = $app.findRecordById("docs", e.request.pathValue("id")) } catch (err) { return e.json(404, { message: "Mail nicht gefunden." }) }
  if (r.getString("kind") !== "mail") return e.json(400, { message: "Keine Mail." });
  if (role !== "admin" && !(role === "mitarbeiter" && L.inProject(e.auth, r.getString("project")))) return e.json(403, { message: "Keine Berechtigung." });
  const d = L.data(r);
  if (d.status === "gesendet") return e.json(400, { message: "Diese Mail wurde bereits gesendet." });
  const st = $app.settings();
  if (!st.smtp.enabled || !st.meta.senderAddress) return e.json(400, { message: "Mailversand ist nicht eingerichtet (Verwaltung /_/ → Settings → Mail settings)." });
  const app = st.meta.appURL && !/localhost|127\.0\.0\.1/.test(st.meta.appURL) ? st.meta.appURL.replace(/\/$/, "") : "https://" + e.request.host;
  const to = (d.an || []).filter((x) => x && x.email && x.aktiv !== false);
  if (!to.length) return e.json(400, { message: "Keine Empfänger ausgewählt." });
  // Direktlink zum Mangel bzw. Protokoll (Fragment bleibt auch bei Weiterleitungen erhalten)
  const pid = r.getString("project");
  const deep = d.defectId ? app + "/#m=" + pid + "/" + d.defectId : d.protokollId ? app + "/#pr=" + pid + "/" + d.protokollId : "";
  let text = String(d.text || "");
  if (deep) text = text.split("Zur App: {{LINK}}").join((d.defectId ? "Direkt zum Mangel: " : "Direkt zum Protokoll: ") + deep);
  text = text.split("{{LINK}}").join(deep || app);
  if (deep && text.indexOf(deep) < 0) text += "\n\n" + (d.defectId ? "Direkt zum Mangel: " : "Direkt zum Protokoll: ") + deep;
  // PDF als Anhang (Datei aus dem Speicher); falls das nicht geht, Link anfügen
  let attKey = "", attName = String(d.anhangName || "Protokoll.pdf").replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue").replace(/ß/g, "ss").replace(/[^A-Za-z0-9._-]+/g, "_");
  if (d.anhang) {
    try { const a = $app.findRecordById("assets", d.anhang); attKey = a.baseFilesPath() + "/" + a.getString("file") } catch (err) { attKey = "" }
    if (!attKey) text += "\n\nPDF: " + app + "/blob/" + d.anhang;
  }
  const html = "<div style=\"font-family:Arial,sans-serif;font-size:14px;line-height:1.5\">" +
    text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/(https?:\/\/[^\s]+)/g, "<a href=\"$1\">$1</a>").replace(/\n/g, "<br>") + "</div>";
  const sent = [];
  for (const t of to) {
    try {
      const msg = { from: { address: st.meta.senderAddress, name: st.meta.senderName || "VBMH-Bauabnahme" }, to: [{ address: t.email, name: t.name || "" }], subject: d.betreff || "Bauabnahme", text, html };
      let fsys = null, rd = null;
      try {
        if (attKey) { fsys = $app.newFilesystem(); rd = fsys.getReader(attKey); msg.attachments = {}; msg.attachments[attName] = rd }
        $app.newMailClient().send(new MailerMessage(msg));
      } finally { try { if (rd) rd.close() } catch (x) {} try { if (fsys) fsys.close() } catch (x) {} }
      sent.push(t.email);
    } catch (err) { return e.json(502, { message: "Versand an " + t.email + " fehlgeschlagen: " + String(err), gesendet: sent }) }
  }
  d.status = "gesendet"; d.gesendetAm = Date.now(); d.gesendetVon = e.auth ? (e.auth.getString("name") || e.auth.getString("email")) : "Admin"; d.gesendetAn = sent;
  r.set("data", d); $app.save(r);
  if (d.protokollId) {
    try { const p = $app.findRecordById("docs", d.protokollId); const pd = L.data(p); pd.status = "versendet"; pd.versendetAm = Date.now(); p.set("data", pd); $app.save(p) } catch (err) {}
  }
  return e.json(200, { ok: true, gesendet: sent.length });
}, $apis.requireAuth());
