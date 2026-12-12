import crypto from "crypto";

const WAIT = 15000;      // mỗi bước phải đợi tối thiểu 15 giây
const EXPIRE = 600000;   // token sống 10 phút

const sign = (d) =>
  crypto.createHmac("sha256", process.env.SECRET).update(d).digest("hex");

function getLinks() {
  try { return JSON.parse(process.env.LINKS || "{}"); } catch { return {}; }
}

async function checkTurnstile(cf, ip) {
  if (!process.env.TURNSTILE_SECRET) return true; // chưa bật thì bỏ qua
  if (!cf) return false;
  const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ secret: process.env.TURNSTILE_SECRET, response: cf, remoteip: ip || "" })
  });
  return (await r.json()).success === true;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Sai phương thức" });
  const { id, token, cf } = req.body || {};
  const link = getLinks()[id];
  if (!link) return res.status(404).json({ error: "Link không tồn tại" });

  const sponsors = Array.isArray(link.sponsors) ? link.sponsors : [];
  const total = Math.max(1, sponsors.length);

  // Bắt đầu: kiểm tra captcha rồi cấp token
  if (!token) {
    const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    if (!(await checkTurnstile(cf, ip)))
      return res.status(403).json({ error: "Xác minh captcha thất bại" });
    const ts = Date.now();
    const data = `${id}|0|${ts}`;
    return res.json({
      token: `${data}|${sign(data)}`,
      total,
      title: link.title || "Lấy nội dung",
      sponsors
    });
  }

  // Hoàn thành một bước
  const parts = String(token).split("|");
  if (parts.length !== 4) return res.status(400).json({ error: "Token sai" });
  const [tid, n, ts, sig] = parts;
  const data = `${tid}|${n}|${ts}`;
  const expected = sign(data);
  if (tid !== id || sig.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)))
    return res.status(403).json({ error: "Token không hợp lệ" });

  const elapsed = Date.now() - Number(ts);
  if (elapsed < WAIT) return res.status(403).json({ error: "Bạn chưa đợi đủ thời gian" });
  if (elapsed > EXPIRE) return res.status(403).json({ error: "Token hết hạn, tải lại trang" });

  const done = Number(n) + 1;
  if (done >= total) return res.json({ done: true, content: link.content || "" });

  const next = `${id}|${done}|${Date.now()}`;
  return res.json({ token: `${next}|${sign(next)}` });
}
