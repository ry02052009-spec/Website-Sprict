import crypto from "crypto";
import { cmd } from "../lib/db.js";
import { record, status, limitMessage } from "../lib/track.js";

const EXPIRE = 1800000;
const sign = (d) => crypto.createHmac("sha256", process.env.SECRET).update(d).digest("hex");
const hp = (p) => crypto.createHash("sha256").update(String(p)).digest("hex");
const mk = (id, n) => { const d = `${id}|${n}|${Date.now()}`; return `${d}|${sign(d)}`; };

async function load(id) {
  try {
    const raw = id ? await cmd(["HGET", "links", String(id)]) : null;
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

const stepsOf = (link) =>
  link.steps && link.steps.length
    ? link.steps
    : (link.sponsors && link.sponsors.length
        ? link.sponsors.map((u) => ({ type: "link", url: u, wait: link.wait || 15, label: "" }))
        : [{ type: "wait", wait: link.wait || 10, url: "", label: "" }]);

export default async function handler(req, res) {
  try {
    if (req.method !== "POST") return res.status(405).json({ error: "Sai phương thức" });
    const { id, token, password, action } = req.body || {};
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

    const steps = stepsOf(link);
    const total = steps.length;

    // 1) THÔNG TIN (khi mở trang)
    if (action === "info") {
      await cmd(["HINCRBY", "stats", id + ":v", 1]);
      await record("view", id, req);
      const limited = await limitMessage(st.ipHash);
      return res.json({
        total, title: link.title || "", desc: link.desc || "", color: link.color, btnText: link.btnText || "",
        pauseHidden: !!link.pauseHidden, manual: !!link.manual,
        needsPassword: !!link.password,
        warning: st.warn ? st.warn.msg : "",
        limited,
        steps: steps.map((s) => ({ type: s.type, url: s.url, wait: s.wait, label: s.label }))
      });
    }

    // 2) BẮT ĐẦU
    if (action === "start") {
      const lim = await limitMessage(st.ipHash);
      if (lim) return res.status(429).json({ error: lim });
      return res.json({ token: mk(id, 0) });
    }

    // Các thao tác còn lại cần token
    const parts = String(token || "").split("|");
    if (parts.length < 4) return res.status(400).json({ error: "Token sai" });
    const sig = parts.pop(), ts = parts.pop(), n = parts.pop(), tid = parts.join("|");
    const expected = sign(`${tid}|${n}|${ts}`);
    if (tid !== id || sig.length !== expected.length ||
        !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)))
      return res.status(403).json({ error: "Token không hợp lệ" });

    const idx = Number(n);
    if (!Number.isInteger(idx) || idx < 0 || idx > total) return res.status(400).json({ error: "Bước không hợp lệ" });
    const elapsed = Date.now() - Number(ts);
    if (elapsed > EXPIRE) return res.status(403).json({ error: "Phiên hết hạn, hãy tải lại trang" });

    // 3) BẮT ĐẦU MỘT BƯỚC (đóng dấu giờ)
    if (action === "begin") {
      if (idx >= total) return res.status(400).json({ error: "Bước không hợp lệ" });
      return res.json({ token: mk(id, idx) });
    }

    // 4) HOÀN THÀNH MỘT BƯỚC
    if (idx < total) {
      if (elapsed < steps[idx].wait * 1000 - 800) return res.status(403).json({ error: "Bạn chưa đợi đủ thời gian" });
      await cmd(["HINCRBY", "stats", id + ":s" + idx, 1]);
      await record("step", id, req, { n: idx + 1 });
      return res.json({ token: mk(id, idx + 1) });
    }

    // 5) NHẬN NỘI DUNG (đã xong mọi bước)
    if (link.password) {
      const a = Buffer.from(hp(password || ""));
      const b = Buffer.from(link.password);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b))
        return res.status(403).json({ error: "Sai mật khẩu nội dung" });
    }
    const lim = await limitMessage(st.ipHash);
    if (lim) return res.status(429).json({ error: lim });

    const first = await cmd(["SET", "used:" + sig, "1", "NX", "EX", "3600"]);
    if (first === "OK") {
      await cmd(["HINCRBY", "stats", id + ":c", 1]);
      await record("done", id, req, { n: total });
    }
    return res.json({ done: true, type: link.contentType || "text", content: link.content || "" });
  } catch (e) {
    return res.status(500).json({ error: String((e && e.message) || e) });
  }
}
