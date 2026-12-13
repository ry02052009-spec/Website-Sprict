import crypto from "crypto";
import { cmd } from "./db.js";

const VN = 7 * 3600 * 1000;
export const day = (t = Date.now()) => new Date(t + VN).toISOString().slice(0, 10);
export const weekKey = (t = Date.now()) => {
  const dow = (new Date(t + VN).getUTCDay() + 6) % 7;
  return day(t - dow * 864e5);
};
export const yearKey = (t = Date.now()) => day(t).slice(0, 4);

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

export async function record(kind, slug, req, extra = {}) {
  const w = who(req);
  const d = day();
  const field = { view: "v", step: "s", done: "c", ad: "ad" }[kind];
  const ops = [cmd(["HINCRBY", "daily", d + ":" + field, 1])];
  if (kind !== "ad") {
    const ev = { t: Date.now(), k: kind, s: slug, ip: w.ipHash, c: w.country, city: w.city, dv: w.device, br: w.browser, ...extra };
    ops.push(cmd(["LPUSH", "events", JSON.stringify(ev)]), cmd(["LTRIM", "events", 0, 999]));
    ops.push(
      cmd(["HINCRBY", "utot", w.ipHash + ":" + field, 1]),
      cmd(["HINCRBY", "ud:" + d, w.ipHash + ":" + field, 1]),
      cmd(["EXPIRE", "ud:" + d, 864000]),
      cmd(["HSET", "uinfo", w.ipHash, JSON.stringify({ c: w.country, city: w.city, dv: w.device, br: w.browser, last: Date.now() })])
    );
    if (kind === "done") {
      ops.push(
        cmd(["HINCRBY", "uw:" + weekKey(), w.ipHash + ":c", 1]), cmd(["EXPIRE", "uw:" + weekKey(), 1814400]),
        cmd(["HINCRBY", "uy:" + yearKey(), w.ipHash + ":c", 1]), cmd(["EXPIRE", "uy:" + yearKey(), 34560000])
      );
    }
  }
  if (kind === "view") {
    ops.push(cmd(["HINCRBY", "geo", w.country, 1]), cmd(["HINCRBY", "dev", w.device, 1]), cmd(["HINCRBY", "brw", w.browser, 1]));
  }
  ops.push(cmd(["PFADD", "uv:all", w.ipHash]), cmd(["PFADD", "uvd:" + d, w.ipHash]));
  if (slug) ops.push(cmd(["PFADD", "uv:" + slug, w.ipHash]));
  await Promise.all(ops.map((p) => p.catch(() => {})));
}

export async function status(req) {
  const { ipHash } = who(req);
  const [b, w] = await Promise.all([cmd(["HGET", "blocked", ipHash]), cmd(["HGET", "warned", ipHash])]);
  let blocked = null, warn = null;
  try { blocked = b ? JSON.parse(b) : null; } catch {}
  try { warn = w ? JSON.parse(w) : null; } catch {}
  if (warn && warn.until && Date.now() > warn.until) warn = null;
  return { ipHash, blocked, warn };
}

// Giới hạn riêng từng người (ngày / tuần / năm). Trả về chuỗi lỗi hoặc "".
export async function limitMessage(ipHash) {
  const raw = await cmd(["HGET", "ulimit", ipHash]);
  if (!raw) return "";
  let l; try { l = JSON.parse(raw); } catch { return ""; }
  const checks = [
    [l.day, "ngày", "ud:" + day()],
    [l.week, "tuần", "uw:" + weekKey()],
    [l.year, "năm", "uy:" + yearKey()]
  ].filter((c) => Number(c[0]) > 0);
  if (!checks.length) return "";
  const vals = await Promise.all(checks.map((c) => cmd(["HGET", c[2], ipHash + ":c"])));
  for (let i = 0; i < checks.length; i++)
    if ((Number(vals[i]) || 0) >= Number(checks[i][0]))
      return "Bạn đã đạt giới hạn " + checks[i][0] + " lượt hoàn thành mỗi " + checks[i][1] + ". Vui lòng quay lại sau.";
  return "";
}
