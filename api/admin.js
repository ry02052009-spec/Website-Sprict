import crypto from "crypto";
import { cmd } from "../lib/db.js";

const h = (s) => crypto.createHash("sha256").update(String(s)).digest();
const hp = (p) => crypto.createHash("sha256").update(String(p)).digest("hex");
const isUrl = (u) => /^https?:\/\/\S+$/.test(u);

export default async function handler(req, res) {
  try {
    if (req.method !== "POST") return res.status(405).json({ error: "Sai phương thức" });
    const { password, action, item, id } = req.body || {};
    if (!process.env.ADMIN_PASSWORD)
      return res.status(500).json({ error: "Chưa có biến ADMIN_PASSWORD" });
    if (!crypto.timingSafeEqual(h(password), h(process.env.ADMIN_PASSWORD)))
      return res.status(401).json({ error: "Sai mật khẩu" });

    if (action === "list") {
      const arr = (await cmd(["HGETALL", "links"])) || [];
      const st = (await cmd(["HGETALL", "stats"])) || [];
      const stats = {};
      for (let i = 0; i < st.length; i += 2) stats[st[i]] = Number(st[i + 1]);
      const items = [];
      for (let i = 0; i < arr.length; i += 2) {
        const d = JSON.parse(arr[i + 1]);
        const slug = arr[i];
        items.push({
          slug, ...d,
          password: undefined,
          hasPassword: !!d.password,
          steps: d.steps || (d.sponsors || []).map((u) => ({ type: "link", url: u, wait: d.wait || 15, label: "" })),
          views: stats[slug + ":v"] || 0,
          completes: stats[slug + ":c"] || 0
        });
      }
      items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      return res.json({ items });
    }

    if (action === "save") {
      // Mã tự do: gõ gì cũng được, chỉ đổi / \ ? # % thành - vì chúng phá đường link
      const slug = String(item.slug || "").trim().replace(/[\/\\?#%]/g, "-") || crypto.randomBytes(4).toString("hex");
      if (slug.length > 100)
        return res.status(400).json({ error: "Mã tối đa 100 ký tự" });

      const steps = (Array.isArray(item.steps) ? item.steps : []).slice(0, 15).map((s) => ({
        type: s.type === "wait" ? "wait" : "link",
        url: String(s.url || "").trim(),
        wait: Math.min(300, Math.max(3, Number(s.wait) || 10)),
        label: String(s.label || "").slice(0, 60)
      }));
      for (const s of steps)
        if (s.type === "link" && !isUrl(s.url))
          return res.status(400).json({ error: "Có bước link chưa nhập đúng URL (phải bắt đầu bằng http)" });
      if (!steps.length) steps.push({ type: "wait", url: "", wait: 10, label: "" });

      const contentType = item.contentType === "redirect" ? "redirect" : "text";
      const content = String(item.content || "");
      if (contentType === "redirect" && !isUrl(content.trim()))
        return res.status(400).json({ error: "Link chuyển hướng không hợp lệ" });

      const old = await cmd(["HGET", "links", slug]);
      const prev = old ? JSON.parse(old) : {};
      let pass = prev.password || "";
      if (item.clearPassword) pass = "";
      if (item.password) pass = hp(item.password);

      const data = {
        title: String(item.title || "Lấy nội dung").slice(0, 100),
        desc: String(item.desc || "").slice(0, 300),
        color: /^#[0-9a-fA-F]{6}$/.test(item.color) ? item.color : "#6c7bff",
        btnText: String(item.btnText || "").slice(0, 30),
        contentType, content,
        steps,
        enabled: item.enabled !== false,
        pauseHidden: !!item.pauseHidden,
        expiresAt: Number(item.expiresAt) || 0,
        maxCompletes: Math.max(0, Number(item.maxCompletes) || 0),
        password: pass,
        createdAt: prev.createdAt || Date.now()
      };
      await cmd(["HSET", "links", slug, JSON.stringify(data)]);
      return res.json({ ok: true, slug });
    }
    if (action === "getAds") {
      const arr = (await cmd(["HGETALL", "settings"])) || [];
      const s = {};
      for (let i = 0; i < arr.length; i += 2) s[arr[i]] = arr[i + 1];
      return res.json({ home: s.adHome || "", gate: s.adGate || "", wait: s.adWait || "" });
    }

    if (action === "saveAds") {
      const a = item || {};
      await cmd(["HSET", "settings",
        "adHome", String(a.home || "").slice(0, 20000),
        "adGate", String(a.gate || "").slice(0, 20000),
        "adWait", String(a.wait || "").slice(0, 20000)]);
      return res.json({ ok: true });
    }
    if (action === "delete") {
      await cmd(["HDEL", "links", id]);
      await cmd(["HDEL", "stats", id + ":v", id + ":c"]);
      return res.json({ ok: true });
    }
    return res.status(400).json({ error: "Hành động sai" });
  } catch (e) {
    return res.status(500).json({ error: String(e && e.message || e) });
  }
}
