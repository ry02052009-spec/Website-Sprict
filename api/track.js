import { cmd } from "../lib/db.js";
import { record } from "../lib/track.js";

export default async function handler(req, res) {
  try {
    if (req.method !== "POST") return res.status(405).json({ error: "Sai phương thức" });
    const { id, slot } = req.body || {};
    if (!["home", "gate", "wait"].includes(slot)) return res.status(400).json({ error: "Sai vị trí" });
    const slug = slot === "home" ? "_home" : String(id || "").slice(0, 100);
    if (!slug) return res.status(400).json({ error: "Thiếu mã" });
    await cmd(["HINCRBY", "stats", slug + ":ad:" + slot, 1]);
    await record("ad", slug, req, { slot });
    return res.json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: String((e && e.message) || e) });
  }
}
