// Reference implementation — derives the public JWKS Salesforce fetches for
// keyset registration. Cleaned copy of webpage-demo/generate-jwk.mjs.
// See ../../01-salesforce-setup.md (step 1).
import fs from "fs";
import { createPublicKey } from "crypto";

const pem = fs.readFileSync("./keys/public.pem", "utf8");
const keyObj = createPublicKey(pem);
const jwk = keyObj.export({ format: "jwk" });

const output = {
  keys: [
    {
      ...jwk,
      use: "sig",
      alg: "RS256",
      kid: process.env.JWT_KID || "<JWT_KID>"
    }
  ]
};

fs.writeFileSync("./keys/public.jwks.json", JSON.stringify(output, null, 2));
console.log("Created keys/public.jwks.json");
