import crypto from "crypto";

export default function handler(req, res) {
  const token = (req.body && req.body.token) || "";
  const [ts, sig] = token.split(".");
  if (!ts || !sig) return res.status(400).json({ error: "Token sai" });

  const expected = crypto.createHmac("sha256", process.env.SECRET).update(ts).digest("hex");
  if (sig.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)))
    return res.status(403).json({ error: "Token không hợp lệ" });

  const elapsed = Date.now() - Number(ts);
  if (elapsed < 20000) return res.status(403).json({ error: "Bạn chưa đợi đủ thời gian" });
  if (elapsed > 600000) return res.status(403).json({ error: "Token hết hạn" });

  res.json({ script: process.env.SCRIPT_CONTENT });
}
