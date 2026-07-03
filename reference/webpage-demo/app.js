// Reference implementation — chat widget integration.
// Cleaned copy of webpage-demo/public/app.js. See ../../03-frontend-guide.md.
const statusEl = document.getElementById("status");
const loginBtn = document.getElementById("loginBtn");

const EMBED_CONFIG = {
  orgId: "<ORG_ID>",
  deploymentName: "<EMBEDDED_DEPLOYMENT_API_NAME>",
  // Regenerated every time you click "Publish" on the embedded service
  // deployment in Setup — see ../../03-frontend-guide.md for how to fetch it.
  siteUrl: "<EMBEDDED_DEPLOYMENT_SITE_URL>",
  scrt2URL: "<ORG_SCRT2_URL>"
};

let activeProfile = null;

function setStatus(msg) {
  statusEl.textContent = msg;
}

async function fetchIdentityToken(email) {
  const resp = await fetch("/api/identity-token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email })
  });
  if (!resp.ok) throw new Error("Unable to fetch identity token");
  const data = await resp.json();
  return data.token;
}

function loadBootstrapScript() {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `${EMBED_CONFIG.siteUrl}/assets/js/bootstrap.min.js`;
    script.onload = resolve;
    script.onerror = reject;
    document.body.appendChild(script);
  });
}

async function initChat() {
  await loadBootstrapScript();
  window.addEventListener("onEmbeddedMessagingReady", async () => {
    try {
      const [firstName, ...rest] = (activeProfile.name || "").split(" ");
      const lastName = rest.join(" ");
      embeddedservice_bootstrap.prechatAPI.setHiddenPrechatFields({
        email: activeProfile.email,
        firstName,
        lastName
      });
      const token = await fetchIdentityToken(activeProfile.email);
      embeddedservice_bootstrap.userVerificationAPI.setIdentityToken({
        identityTokenType: "JWT",
        identityToken: token
      });
      setStatus(`Chat verified for ${activeProfile.name}. Ask: "What are my open cases?"`);
    } catch (e) {
      setStatus(`Token error: ${e.message}`);
    }
  });

  window.addEventListener("onEmbeddedMessagingIdentityTokenExpired", async () => {
    const token = await fetchIdentityToken(activeProfile.email);
    embeddedservice_bootstrap.userVerificationAPI.setIdentityToken({
      identityTokenType: "JWT",
      identityToken: token
    });
  });

  embeddedservice_bootstrap.settings.language = "en_US";
  embeddedservice_bootstrap.init(
    EMBED_CONFIG.orgId,
    EMBED_CONFIG.deploymentName,
    EMBED_CONFIG.siteUrl,
    { scrt2URL: EMBED_CONFIG.scrt2URL }
  );
}

loginBtn.addEventListener("click", async () => {
  try {
    setStatus("Logging in...");
    const username = document.getElementById("username").value;
    const password = document.getElementById("password").value;
    const resp = await fetch("/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });
    if (!resp.ok) throw new Error("Invalid credentials");
    const data = await resp.json();
    activeProfile = data.profile;
    setStatus(`Logged in as ${activeProfile.name}. Loading chat...`);
    await initChat();
  } catch (e) {
    setStatus(`Login failed: ${e.message}`);
  }
});
