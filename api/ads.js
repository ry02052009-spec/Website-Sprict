import { cmd } from "../lib/db.js";

export default async function handler(req, res) {
  try {
    const arr = (await cmd(["HGETALL", "settings"])) || [];
    const s = {};
    for (let i = 0; i < arr.length; i += 2) s[arr[i]] = arr[i + 1];
    res.setHeader("Cache-Control", "no-store");
    return res.json({ home: s.adHome || "", gate: s.adGate || "", wait: s.adWait || "" });
  } catch (e) {
    return res.status(500).json({ error: String((e && e.message) || e) });
  }
}
