import crypto from "crypto";
import { cmd } from "./db.js";

// Ngày theo giờ Việt Nam (UTC+7)
export const day = (t = Date.now()) => new Date(t + 7 * 3600 * 1000).toISOString().slice(0, 10);

export function who(req) {
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "0";
  const ipHash = crypto.createHmac("sha256", process.env.SECRET || "x").update(ip).digest("hex").slice(0, 10);
  const ua = String(req.headers["user-agent"] || "");
  const device = /iPad|Tablet/i.test(ua) ? "Máy tính bảng" : /Mobi|Android|iPhone/i.test(ua) ? "Điện thoại" : "Máy tính";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome"
    : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Khác";
  let city = "";
  try { city = decodeURIComponent(req.headers["x-vercel-ip-city"] || ""); } catch {}
  const country = String(req.headers["x-vercel-ip-country"] || "??");
  return { ipHash, device, browser, country, city };
}

// kind: view | step | done | ad
export async function record(kind, slug, req, extra = {}) {
  const w = who(req);
  const d = day();
  const field = { view: "v", step: "s", done: "c", ad: "ad" }[kind];
  const ops = [cmd(["HINCRBY", "daily", d + ":" + field, 1])];
  if (kind !== "ad") {
    const ev = { t: Date.now(), k: kind, s: slug, ip: w.ipHash, c: w.country, city: w.city, dv: w.device, br: w.browser, ...extra };
    ops.push(cmd(["LPUSH", "events", JSON.stringify(ev)]), cmd(["LTRIM", "events", 0, 999]));
  }
  if (kind === "view") {
    ops.push(cmd(["HINCRBY", "geo", w.country, 1]), cmd(["HINCRBY", "dev", w.device, 1]), cmd(["HINCRBY", "brw", w.browser, 1]));
  }
  ops.push(cmd(["PFADD", "uv:all", w.ipHash]), cmd(["PFADD", "uvd:" + d, w.ipHash]));
  if (slug) ops.push(cmd(["PFADD", "uv:" + slug, w.ipHash]));
  await Promise.all(ops.map((p) => p.catch(() => {})));
}
