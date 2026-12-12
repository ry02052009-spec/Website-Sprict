import crypto from "crypto";

export default function handler(req, res) {
  const ts = Date.now().toString();
  const sig = crypto.createHmac("sha256", process.env.SECRET).update(ts).digest("hex");
  res.json({ token: `${ts}.${sig}` });
}
