import crypto from "crypto";
import { cmd } from "../lib/db.js";

const h = (s) => crypto.createHash("sha256").update(String(s)).digest();

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Sai phương thức" });
  const { password, action, item, id } = req.body || {};
  if (!process.env.ADMIN_PASSWORD || !crypto.timingSafeEqual(h(password), h(process.env.ADMIN_PASSWORD)))
    return res.status(401).json({ error: "Sai mật khẩu" });

  try {
    if (action === "list") {
      const arr = (await cmd(["HGETALL", "links"])) || [];
      const items = [];
      for (let i = 0; i < arr.length; i += 2)
        items.push({ slug: arr[i], ...JSON.parse(arr[i + 1]) });
      return res.json({ items });
    }
    if (action === "save") {
      const slug = String(item.slug || "").trim() || crypto.randomBytes(4).toString("hex");
      if (!/^[a-zA-Z0-9_-]{1,40}$/.test(slug))
        return res.status(400).json({ error: "Mã chỉ gồm chữ, số, - và _" });
      const sponsors = (item.sponsors || []).filter((u) => /^https?:\/\//.test(u));
      const data = {
        title: String(item.title || "Lấy nội dung").slice(0, 100),
        content: String(item.content || ""),
        wait: Math.min(120, Math.max(5, Number(item.wait) || 15)),
        sponsors
      };
      await cmd(["HSET", "links", slug, JSON.stringify(data)]);
      return res.json({ ok: true, slug });
    }
    if (action === "delete") {
      await cmd(["HDEL", "links", id]);
      return res.json({ ok: true });
    }
    return res.status(400).json({ error: "Hành động sai" });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
