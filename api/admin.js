import crypto from "crypto";
import { cmd } from "../lib/db.js";
import { day, weekKey, yearKey } from "../lib/track.js";

const h = (s) => crypto.createHash("sha256").update(String(s)).digest();
const hp = (p) => crypto.createHash("sha256").update(String(p)).digest("hex");
const isUrl = (u) => /^https?:\/\/\S+$/.test(u);
const toObj = (a) => { const o = {}; for (let i = 0; i < (a || []).length; i += 2) o[a[i]] = Number(a[i + 1]); return o; };
const parseObj = (a) => { const o = {}; for (let i = 0; i < (a || []).length; i += 2) { try { o[a[i]] = JSON.parse(a[i + 1]); } catch {} } return o; };
const num = (v) => Math.max(0, Math.floor(Number(v) || 0));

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
      const stats = toObj(await cmd(["HGETALL", "stats"]));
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
      const slug = String(item.slug || "").trim().replace(/[\/\\?#%]/g, "-") || crypto.randomBytes(4).toString("hex");
      if (slug.length > 1000) return res.status(400).json({ error: "Mã tối đa 1000 ký tự" });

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
        contentType, content, steps,
        enabled: item.enabled !== false,
        pauseHidden: !!item.pauseHidden,
        manual: !!item.manual,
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

    if (action === "analytics") {
      const [lk, st, dl, geo, dev, brw, evs, uvAll] = await Promise.all([
        cmd(["HGETALL", "links"]), cmd(["HGETALL", "stats"]), cmd(["HGETALL", "daily"]),
        cmd(["HGETALL", "geo"]), cmd(["HGETALL", "dev"]), cmd(["HGETALL", "brw"]),
        cmd(["LRANGE", "events", 0, 149]), cmd(["PFCOUNT", "uv:all"])
      ]);
      const stats = toObj(st), daily = toObj(dl);

      const links = [];
      for (let i = 0; i < (lk || []).length; i += 2) {
        const d = JSON.parse(lk[i + 1]);
        links.push({ slug: lk[i], title: d.title || lk[i], steps: (d.steps && d.steps.length) || (d.sponsors && d.sponsors.length) || 1 });
      }
      const uvs = await Promise.all(links.map((l) => cmd(["PFCOUNT", "uv:" + l.slug]).catch(() => 0)));

      const slugs = links.map((l, i) => {
        const v = stats[l.slug + ":v"] || 0, c = stats[l.slug + ":c"] || 0;
        const funnel = Array.from({ length: l.steps }, (_, k) => stats[l.slug + ":s" + k] || 0);
        return {
          slug: l.slug, title: l.title, views: v, completes: c,
          rate: v ? Math.round((c / v) * 1000) / 10 : 0,
          uv: Number(uvs[i]) || 0, funnel,
          adGate: stats[l.slug + ":ad:gate"] || 0, adWait: stats[l.slug + ":ad:wait"] || 0
        };
      }).sort((a, b) => b.views - a.views);

      let views = 0, completes = 0, steps = 0, adHome = 0, adGate = 0, adWait = 0;
      for (const [k, v] of Object.entries(stats)) {
        if (k.endsWith(":v")) views += v;
        else if (k.endsWith(":c")) completes += v;
        else if (/:s\d+$/.test(k)) steps += v;
        else if (k.endsWith(":ad:home")) adHome += v;
        else if (k.endsWith(":ad:gate")) adGate += v;
        else if (k.endsWith(":ad:wait")) adWait += v;
      }

      const days = [];
      for (let i = 13; i >= 0; i--) {
        const d = day(Date.now() - i * 864e5);
        days.push({ d, v: daily[d + ":v"] || 0, s: daily[d + ":s"] || 0, c: daily[d + ":c"] || 0, ad: daily[d + ":ad"] || 0 });
      }
      const today = days[days.length - 1];
      const sortObj = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 12);
      const titles = {}; links.forEach((l) => (titles[l.slug] = l.title));
      titles._home = "Trang chủ";

      return res.json({
        totals: {
          views, steps, completes, uv: Number(uvAll) || 0,
          rate: views ? Math.round((completes / views) * 1000) / 10 : 0,
          adHome, adGate, adWait, adTotal: adHome + adGate + adWait, today
        },
        days, slugs,
        geo: sortObj(toObj(geo)), dev: sortObj(toObj(dev)), brw: sortObj(toObj(brw)),
        events: (evs || []).map((e) => { try { const o = JSON.parse(e); o.title = titles[o.s] || o.s; return o; } catch { return null; } }).filter(Boolean)
      });
    }

    if (action === "users") {
      const [info, tot, td, tw, ty, bl, wr, ul] = await Promise.all([
        cmd(["HGETALL", "uinfo"]), cmd(["HGETALL", "utot"]), cmd(["HGETALL", "ud:" + day()]),
        cmd(["HGETALL", "uw:" + weekKey()]), cmd(["HGETALL", "uy:" + yearKey()]),
        cmd(["HGETALL", "blocked"]), cmd(["HGETALL", "warned"]), cmd(["HGETALL", "ulimit"])
      ]);
      const T = toObj(tot), D = toObj(td), Wk = toObj(tw), Y = toObj(ty);
      const B = parseObj(bl), W = parseObj(wr), L = parseObj(ul);
      const now = Date.now();
      for (const k of Object.keys(W)) if (W[k].until && now > W[k].until) delete W[k];

      const users = [];
      for (let i = 0; i < (info || []).length; i += 2) {
        const ip = info[i]; let o = {};
        try { o = JSON.parse(info[i + 1]); } catch {}
        users.push({
          ip, ...o,
          tv: T[ip + ":v"] || 0, ts: T[ip + ":s"] || 0, tc: T[ip + ":c"] || 0,
          dtv: D[ip + ":v"] || 0, dts: D[ip + ":s"] || 0, dtc: D[ip + ":c"] || 0,
          wc: Wk[ip + ":c"] || 0, yc: Y[ip + ":c"] || 0,
          limit: L[ip] || null, blocked: B[ip] || null, warned: W[ip] || null
        });
      }
      users.sort((a, b) => b.dtc - a.dtc || b.wc - a.wc || (b.last || 0) - (a.last || 0));
      return res.json({ users: users.slice(0, 300) });
    }

    if (action === "userAction") {
      const { ip, op, text, hours, limits } = item || {};
      if (!/^[a-f0-9]{10}$/.test(String(ip))) return res.status(400).json({ error: "Mã người dùng sai" });
      const msg = String(text || "").slice(0, 300);
      if (op === "block") await cmd(["HSET", "blocked", ip, JSON.stringify({ reason: msg || "Vi phạm điều khoản", t: Date.now() })]);
      else if (op === "unblock") await cmd(["HDEL", "blocked", ip]);
      else if (op === "warn") {
        let hr = hours === undefined || hours === "" ? 24 : Number(hours);
        if (!Number.isFinite(hr) || hr < 0) hr = 24;
        const until = hr > 0 ? Date.now() + hr * 3600000 : 0;
        await cmd(["HSET", "warned", ip, JSON.stringify({ msg: msg || "Bạn đang sử dụng bất thường. Tiếp tục có thể bị chặn.", t: Date.now(), until })]);
      }
      else if (op === "unwarn") await cmd(["HDEL", "warned", ip]);
      else if (op === "limit") {
        const l = { day: num((limits || {}).day), week: num((limits || {}).week), year: num((limits || {}).year) };
        if (!l.day && !l.week && !l.year) await cmd(["HDEL", "ulimit", ip]);
        else await cmd(["HSET", "ulimit", ip, JSON.stringify(l)]);
      }
      else return res.status(400).json({ error: "Thao tác sai" });
      return res.json({ ok: true });
    }

    if (action === "delete") {
      const f = [id + ":v", id + ":c", id + ":ad:gate", id + ":ad:wait"];
      for (let i = 0; i < 15; i++) f.push(id + ":s" + i);
      await cmd(["HDEL", "links", id]);
      await cmd(["HDEL", "stats", ...f]);
      await cmd(["DEL", "uv:" + id]);
      return res.json({ ok: true });
    }
    return res.status(400).json({ error: "Hành động sai" });
  } catch (e) {
    return res.status(500).json({ error: String((e && e.message) || e) });
  }
}
