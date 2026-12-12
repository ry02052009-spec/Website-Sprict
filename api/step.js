import crypto from "crypto";
import { cmd } from "../lib/db.js";

const EXPIRE = 600000;
const sign = (d) => crypto.createHmac("sha256", process.env.SECRET).update(d).digest("hex");

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Sai phương thức" });
  const { id, token } = req.body || {};
  let link = null;
  try {
    const raw = id ? await cmd(["HGET", "links", String(id)]) : null;
    link = raw ? JSON.parse(raw) : null;
  } catch {}
  if (!link) return res.status(404).json({ error: "Link không tồn tại" });

  const sponsors = link.sponsors || [];
  const total = Math.max(1, sponsors.length);
  const wait = (link.wait || 15) * 1000;

  if (!token) {
    const data = `${id}|0|${Date.now()}`;
    return res.json({ token: `${data}|${sign(data)}`, total, wait: link.wait || 15,
                      title: link.title, sponsors });
  }

  const parts = String(token).split("|");
  if (parts.length !== 4) return res.status(400).json({ error: "Token sai" });
  const [tid, n, ts, sig] = parts;
  const expected = sign(`${tid}|${n}|${ts}`);
  if (tid !== id || sig.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)))
    return res.status(403).json({ error: "Token không hợp lệ" });

  const elapsed = Date.now() - Number(ts);
  if (elapsed < wait - 500) return res.status(403).json({ error: "Bạn chưa đợi đủ thời gian" });
  if (elapsed > EXPIRE) return res.status(403).json({ error: "Token hết hạn, tải lại trang" });

  const done = Number(n) + 1;
  if (done >= total) return res.json({ done: true, content: link.content || "" });
  const next = `${id}|${done}|${Date.now()}`;
  return res.json({ token: `${next}|${sign(next)}` });
}
