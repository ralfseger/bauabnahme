// Vorschlag #28: Firma eines Mangels automatisch als am Bau beteiligt im Projekt hinterlegen
function addFirma(rec) {
  try {
    if (rec.getString("kind") !== "defect") return;
    const firma = rec.getString("firma"), pid = rec.getString("project");
    if (!firma || !pid) return;
    const p = $app.findRecordById("docs", pid);
    let d = {}; try { d = JSON.parse(p.getString("data") || "{}") } catch (x) {}
    const list = Array.isArray(d.firmen) ? d.firmen : [];
    if (firma === d.ag || firma === d.an || list.indexOf(firma) >= 0) return;
    d.firmen = list.concat([firma]);
    p.set("data", d); $app.save(p);
  } catch (err) { $app.logger().warn("Beteiligte Firma nicht ergänzt", "error", String(err)) }
}
module.exports = { addFirma };
