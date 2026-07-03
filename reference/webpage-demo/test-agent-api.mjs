// Reference implementation — test the agent directly via the Agent API,
// bypassing the messaging channel entirely. Cleaned copy of
// webpage-demo/scripts/test-agent.mjs. See ../../04-test-script.md.
//
// This proves whether the agent's case_lookup subagent actually invokes Apex
// when given a valid EndUserId, or whether it stalls and asks clarifying
// questions instead.
//
// Uses the sf CLI's current auth (no secrets hardcoded). Both --agent-id and
// --end-user-id are required — there is no default; find them with:
//   sf data query --query "SELECT Id FROM BotDefinition WHERE DeveloperName = '<AGENT_API_NAME>'" --target-org <TARGET_ORG_ALIAS>
//   sf data query --query "SELECT Id FROM MessagingEndUser ORDER BY CreatedDate DESC LIMIT 1" --target-org <TARGET_ORG_ALIAS>
//
// Usage:
//   cd webpage-demo && node scripts/test-agent.mjs --agent-id=<BOT_ID> --end-user-id=<MESSAGING_END_USER_ID>
//   node scripts/test-agent.mjs --agent-id=<BOT_ID> --end-user-id=<MESSAGING_END_USER_ID> --message="What are my open cases?"

import { execSync } from "node:child_process";
import crypto from "node:crypto";

const argv = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? true];
  })
);

const AGENT_ID = argv["agent-id"];
const END_USER_ID = argv["end-user-id"];
const MESSAGE = argv.message || "What are my open cases?";

if (!AGENT_ID || !END_USER_ID) {
  console.error("Usage: node test-agent-api.mjs --agent-id=<BOT_ID> --end-user-id=<MESSAGING_END_USER_ID> [--message=\"...\"]");
  process.exit(1);
}

function sh(cmd) {
  return execSync(cmd, { encoding: "utf8" }).trim();
}

console.log("Reading Salesforce auth from sf CLI…");
const orgInfo = JSON.parse(sh("sf org display --json"));
const instanceUrl = orgInfo.result.instanceUrl;
const orgId = orgInfo.result.id;

// The redacted output hides the token; grab it via a dedicated command.
const accessToken = sh("SF_TEMP_SHOW_SECRETS=true sf org display --json | node -e \"let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s);process.stdout.write(j.result.accessToken)})\"");

if (!accessToken || accessToken.startsWith("[REDACTED")) {
  console.error("Failed to read access token. Try: SF_TEMP_SHOW_SECRETS=true sf org display --json");
  process.exit(1);
}

console.log(`Org:        ${orgId}`);
console.log(`Instance:   ${instanceUrl}`);
console.log(`Agent id:   ${AGENT_ID}`);
console.log(`EndUserId:  ${END_USER_ID}`);
console.log(`Message:    ${MESSAGE}`);
console.log("");

// Agent API lives at api.salesforce.com; sessions are opened against
// the org's My Domain. The runtime path is:
//   POST /einstein/ai-agent/v1/agents/{agentId}/sessions
//   POST /einstein/ai-agent/v1/sessions/{sessionId}/messages
const API_BASE = "https://api.salesforce.com";

async function api(path, method, body) {
  const url = `${API_BASE}${path}`;
  const resp = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await resp.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  if (!resp.ok) {
    console.error(`\n>>> ${method} ${path} failed: ${resp.status}`);
    console.error(JSON.stringify(json, null, 2));
    process.exit(1);
  }
  return json;
}

// 1. Start session
const sessionKey = crypto.randomUUID();
console.log(">>> Starting session…");
const startResp = await api(`/einstein/ai-agent/v1/agents/${AGENT_ID}/sessions`, "POST", {
  externalSessionKey: sessionKey,
  instanceConfig: { endpoint: instanceUrl },
  streamingCapabilities: { chunkTypes: ["Text"] },
  bypassUser: true,
  // Try to seed the linked variables the agent uses.
  variables: [
    { name: "EndUserId", type: "Text", value: END_USER_ID },
    { name: "$Context.EndUserMessage", type: "Text", value: MESSAGE }
  ]
});
console.log(JSON.stringify(startResp, null, 2));
const sessionId = startResp.sessionId || startResp.session?.id;
if (!sessionId) {
  console.error("No sessionId returned; check payload shape.");
  process.exit(1);
}

// 2. Send message
console.log(`\n>>> Sending message to session ${sessionId}…`);
const msgResp = await api(`/einstein/ai-agent/v1/sessions/${sessionId}/messages`, "POST", {
  message: {
    sequenceId: Date.now(),
    type: "Text",
    text: MESSAGE
  },
  variables: [{ name: "EndUserId", type: "Text", value: END_USER_ID }]
});
console.log(JSON.stringify(msgResp, null, 2));

// 3. End session
await api(`/einstein/ai-agent/v1/sessions/${sessionId}`, "DELETE").catch(() => {});
console.log("\n>>> Done.");
