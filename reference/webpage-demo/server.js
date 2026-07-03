// Reference implementation — minimal backend for the SSO chat demo.
// Cleaned copy of webpage-demo/server.js. See ../../03-frontend-guide.md.
//
// Replace DEMO_USERS with your real auth check, and JWT_ISSUER/JWT_KID with
// values matching the Public Key Certificate Set registered in Salesforce.
import express from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = process.env.PORT || 3000;

const privateKeyPath = path.join(__dirname, "keys", "private.pem");
const privateKeyFromFile = fs.existsSync(privateKeyPath) ? fs.readFileSync(privateKeyPath, "utf8") : null;
const privateKey = process.env.PRIVATE_KEY || privateKeyFromFile;

// Realistic model: an external IdP / SSO only knows the user's email.
// Salesforce Contact Id lives inside the Salesforce org and never leaves it.
// The JWT `sub` claim carries the email; Apex resolves email -> Contact.
const DEMO_USERS = {
  "demo-user-a": {
    password: "<DEMO_PASSWORD>",
    name: "Demo User A",
    email: "demo-user-a@example.com"
  },
  "demo-user-b": {
    password: "<DEMO_PASSWORD>",
    name: "Demo User B",
    email: "demo-user-b@example.com"
  }
};

const ISSUER = process.env.JWT_ISSUER || "<JWT_ISSUER>";
const KEY_ID = process.env.JWT_KID || "<JWT_KID>";

// Public JWKS so Salesforce "Enhanced Chat User Verification" can register a
// keyset via Endpoint URL instead of a manual key upload. Serves only the
// PUBLIC key (never the private key). Derived from the SAME private key the app
// signs tokens with, so the published JWK always matches the signature — even
// when keys/ is gitignored and the private key comes from an env var in
// production.
function buildJwks() {
  const staticPath = path.join(__dirname, "keys", "public.jwks.json");
  if (fs.existsSync(staticPath)) {
    return JSON.parse(fs.readFileSync(staticPath, "utf8"));
  }
  if (privateKey) {
    const jwk = crypto.createPublicKey(privateKey).export({ format: "jwk" });
    return { keys: [{ ...jwk, use: "sig", alg: "RS256", kid: KEY_ID }] };
  }
  return { keys: [] };
}

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.get(["/jwks", "/jwks.json", "/.well-known/jwks.json"], (_req, res) => {
  res.json(buildJwks());
});

app.post("/login", (req, res) => {
  const { username, password } = req.body || {};
  const user = DEMO_USERS[(username || "").toLowerCase()];
  if (!user || user.password !== password) {
    return res.status(401).json({ error: "Invalid demo credentials" });
  }

  return res.json({
    ok: true,
    profile: {
      username,
      name: user.name,
      email: user.email
    }
  });
});

app.post("/api/identity-token", (req, res) => {
  if (!privateKey) {
    return res.status(500).json({ error: "Missing private key at webpage-demo/keys/private.pem" });
  }
  const { email } = req.body || {};
  if (!email) {
    return res.status(400).json({ error: "email is required" });
  }

  const token = jwt.sign(
    { sub: email },
    privateKey,
    {
      algorithm: "RS256",
      issuer: ISSUER,
      expiresIn: "10m",
      keyid: KEY_ID
    }
  );
  return res.json({ token });
});

app.listen(port, () => {
  console.log(`Demo server running on http://localhost:${port}`);
});
