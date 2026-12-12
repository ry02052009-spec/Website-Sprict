import { cmd } from "../lib/db.js";

export default async function handler(req, res) {
  try {
    const arr = (await cmd(["HGETALL", "links"])) || [];
    const st = (await cmd(["HGETALL", "stats"])) || [];
    const stats = {};
    for (let i = 0; i < st.length; i += 2) stats[st[i]] = Number(st[i + 1]);

    const now = Date.now();
    const items = [];
    for (let i = 0; i < arr.length; i += 2) {
      const slug = arr[i];
      const d = JSON.parse(arr[i + 1]);
      if (d.enabled === false) continue;
      if (d.expiresAt && now > d.expiresAt) continue;
      const completes = stats[slug + ":c"] || 0;
      if (d.maxCompletes && completes >= d.maxCompletes) continue;

      const steps = d.steps && d.steps.length
        ? d.steps
        : (d.sponsors && d.sponsors.length
            ? d.sponsors.map(() => ({ type: "link", wait: d.wait || 15 }))
            : [{ type: "wait", wait: d.wait || 10 }]);

      items.push({
        slug,
        title: d.title || "Lấy nội dung",
        desc: d.desc || "",
        color: d.color || "#6c7bff",
        totalSteps: steps.length,
        linkSteps: steps.filter((s) => s.type === "link").length,
        waitSteps: steps.filter((s) => s.type !== "link").length,
        totalSeconds: steps.reduce((a, s) => a + (Number(s.wait) || 0), 0),
        hasPassword: !!d.password,
        contentType: d.contentType || "text",
        expiresAt: d.expiresAt || 0,
        remaining: d.maxCompletes ? d.maxCompletes - completes : 0,
        completes,
        views: stats[slug + ":v"] || 0,
        createdAt: d.createdAt || 0
      });
    }
    items.sort((a, b) => b.createdAt - a.createdAt);
    res.setHeader("Cache-Control", "no-store");
    return res.json({ items });
  } catch (e) {
    return res.status(500).json({ error: String((e && e.message) || e) });
  }
}
