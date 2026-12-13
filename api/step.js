import crypto from "crypto";
import { cmd } from "../lib/db.js";
import { record, status, autoCheck } from "../lib/track.js";

const EXPIRE = 1800000;
const sign = (d) => crypto.createHmac("sha256", process.env.SECRET).update(d).digest("hex");
const hp = (p) => crypto.createHash("sha256").update(String(p)).digest("hex");

async function load(id) {
  try {
    const raw = id ? await cmd(["HGET", "links", String(id)]) : null;
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export default async function handler(req, res) {
  try {
    if (req.method !== "POST") return res.status(405).json({ error: "Sai phương thức" });
    const { id, token, password } = req.body || {};
    const link = await load(id);
    if (!link || link.enabled === false) return res.status(404).json({ error: "Link không tồn tại hoặc đã tắt" });

    const st = await status(req);
    if (st.blocked)
      return res.status(403).json({ error: "Thiết bị của bạn đã bị chặn. Lý do: " + (st.blocked.reason || "vi phạm điều khoản") });

    if (link.expiresAt && Date.now() > link.expiresAt) return res.status(410).json({ error: "Link đã hết hạn" });
    if (link.maxCompletes) {
      const c = Number(await cmd(["HGET", "stats", id + ":c"])) || 0;
      if (c >= link.maxCompletes) return res.status(410).json({ error: "Link đã hết lượt nhận" });
    }

    const steps = link.steps && link.steps.length
      ? link.steps
      : (link.sponsors && link.sponsors.length
          ? link.sponsors.map((u) => ({ type: "link", url: u, wait: link.wait || 15, label: "" }))
          : [{ type: "wait", wait: link.wait || 10, url: "", label: "" }]);
    const total = steps.length;

    if (!token) {
      await cmd(["HINCRBY", "stats", id + ":v", 1]);
      await record("view", id, req);
      const data = `${id}|0|${Date.now()}`;
      return res.json({
        token: `${data}|${sign(data)}`,
        total,
        title: link.title, desc: link.desc, color: link.color, btnText: link.btnText,
        pauseHidden: !!link.pauseHidden,
        needsPassword: !!link.password,
        warning: st.warn ? st.warn.msg : "",
        steps: steps.map((s) => ({ type: s.type, url: s.url, wait: s.wait, label: s.label }))
      });
    }

    const parts = String(token).split("|");
    if (parts.length !== 4) return res.status(400).json({ error: "Token sai" });
    const [tid, n, ts, sig] = parts;
    const expected = sign(`${tid}|${n}|${ts}`);
    if (tid !== id || sig.length !== expected.length ||
        !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)))
      return res.status(403).json({ error: "Token không hợp lệ" });

    const idx = Number(n);
    const step = steps[idx];
    if (!step) return res.status(400).json({ error: "Bước không hợp lệ" });

    const elapsed = Date.now() - Number(ts);
    if (elapsed < step.wait * 1000 - 800) return res.status(403).json({ error: "Bạn chưa đợi đủ thời gian" });
    if (elapsed > EXPIRE) return res.status(403).json({ error: "Token hết hạn, tải lại trang" });

    const done = idx + 1;
    if (done >= total) {
      if (link.password) {
        const a = Buffer.from(hp(password || ""));
        const b = Buffer.from(link.password);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b))
          return res.status(403).json({ error: "Sai mật khẩu nội dung" });
      }
      await cmd(["HINCRBY", "stats", id + ":s" + idx, 1]);
      await cmd(["HINCRBY", "stats", id + ":c", 1]);
      await record("step", id, req, { n: done });
      await record("done", id, req, { n: done });
      await autoCheck(req);
      return res.json({ done: true, type: link.contentType || "text", content: link.content || "" });
    }
    await cmd(["HINCRBY", "stats", id + ":s" + idx, 1]);
    await record("step", id, req, { n: done });
    const next = `${id}|${done}|${Date.now()}`;
    return res.json({ token: `${next}|${sign(next)}` });
  } catch (e) {
    return res.status(500).json({ error: String((e && e.message) || e) });
  }
}
