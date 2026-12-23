/**
 * Server-side Zoho OAuth 2.0 token manager.
 * Keeps all credentials strictly on the server and caches access tokens in memory.
 */

const DC_ACCOUNTS_URLS = {
  com: "https://accounts.zoho.com",
  eu: "https://accounts.zoho.eu",
  in: "https://accounts.zoho.in",
  au: "https://accounts.zoho.com.au",
  jp: "https://accounts.zoho.jp",
  ca: "https://accounts.zohocloud.ca",
  sa: "https://accounts.zoho.sa",
  ae: "https://accounts.zoho.ae",
};

const globalStore = globalThis;
if (!globalStore.__zohoCachedToken) {
  globalStore.__zohoCachedToken = {
    accessToken: null,
    expiresAt: 0,
  };
}
if (!globalStore.__zohoTokenPromise) {
  globalStore.__zohoTokenPromise = null;
}

export function invalidateZohoAccessToken() {
  globalStore.__zohoCachedToken = {
    accessToken: null,
    expiresAt: 0,
  };
  globalStore.__zohoTokenPromise = null;
}

function inferDcFromApiDomain() {
  const raw = process.env.API_DOMAIN?.trim().toLowerCase() || "";
  if (raw.endsWith(".zoho.in") || raw.includes(".zoho.in/")) return "in";
  if (raw.endsWith(".zoho.eu") || raw.includes(".zoho.eu/")) return "eu";
  if (raw.endsWith(".zoho.com.au") || raw.includes(".zoho.com.au/")) return "au";
  if (raw.endsWith(".zoho.jp") || raw.includes(".zoho.jp/")) return "jp";
  if (raw.endsWith(".zohocloud.ca") || raw.includes(".zohocloud.ca/")) return "ca";
  if (raw.endsWith(".zoho.sa") || raw.includes(".zoho.sa/")) return "sa";
  if (raw.endsWith(".zoho.ae") || raw.includes(".zoho.ae/")) return "ae";
  return "com";
}

export function getZohoAccountsBaseUrl() {
  const dc = (process.env.ZOHO_DC || inferDcFromApiDomain())
    .trim()
    .toLowerCase();
  return DC_ACCOUNTS_URLS[dc] || DC_ACCOUNTS_URLS.com;
}

export function getCatalystApiDomain() {
  if (process.env.API_DOMAIN?.trim()) {
    let domain = process.env.API_DOMAIN.trim().replace(/\/+$/, "");
    if (!/^https?:\/\//i.test(domain)) {
      domain = `https://${domain}`;
    }
    return domain;
  }
  const dc = (process.env.ZOHO_DC || "com").trim().toLowerCase();
  const domainMap = {
    com: "https://api.catalyst.zoho.com",
    eu: "https://api.catalyst.zoho.eu",
    in: "https://api.catalyst.zoho.in",
    au: "https://api.catalyst.zoho.com.au",
    jp: "https://api.catalyst.zoho.jp",
    ca: "https://api.catalyst.zohocloud.ca",
    sa: "https://api.catalyst.zoho.sa",
    ae: "https://api.catalyst.zoho.ae",
  };
  return domainMap[dc] || domainMap.com;
}

/**
 * Retrieve a valid Zoho OAuth access token.
 * Supports either a direct ZOHO_ACCESS_TOKEN or automatic refresh via
 * ZOHO_CLIENT_ID + ZOHO_CLIENT_SECRET + ZOHO_REFRESH_TOKEN.
 */
export async function getZohoAccessToken() {
  const directToken = process.env.ZOHO_ACCESS_TOKEN?.trim();
  if (directToken) {
    return directToken;
  }

  const now = Date.now();
  const cachedToken = globalStore.__zohoCachedToken;
  if (cachedToken.accessToken && cachedToken.expiresAt > now + 60_000) {
    return cachedToken.accessToken;
  }

  // Single-flight lock prevents thundering-herd OAuth refreshes under parallel chunks
  if (globalStore.__zohoTokenPromise) {
    return globalStore.__zohoTokenPromise;
  }

  const clientId = process.env.ZOHO_CLIENT_ID?.trim();
  const clientSecret = process.env.ZOHO_CLIENT_SECRET?.trim();
  const refreshToken = process.env.ZOHO_REFRESH_TOKEN?.trim();

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "Zoho OAuth credentials are not configured. Set ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, and ZOHO_REFRESH_TOKEN (or ZOHO_ACCESS_TOKEN) in your server environment."
    );
  }

  globalStore.__zohoTokenPromise = (async () => {
    try {
      const accountsUrl = getZohoAccountsBaseUrl();
      const params = new URLSearchParams({
        refresh_token: refreshToken,
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "refresh_token",
      });

      const response = await fetch(`${accountsUrl}/oauth/v2/token`, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
        cache: "no-store",
      });

      const rawText = await response.text();
      let data = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        data = null;
      }

      if (!response.ok) {
        throw new Error(
          `Failed to refresh Zoho OAuth token (HTTP ${response.status}${
            data?.error ? `: ${data.error}` : ""
          }). Verify your Zoho OAuth credentials and ZOHO_DC.`
        );
      }

      if (!data?.access_token) {
        throw new Error(
          `Zoho OAuth token response did not include an access_token${
            data?.error ? `: ${data.error}` : "."
          }`
        );
      }

      const expiresInMs = (Number(data.expires_in) || 3600) * 1000;
      globalStore.__zohoCachedToken = {
        accessToken: data.access_token,
        expiresAt: Date.now() + expiresInMs,
      };

      return globalStore.__zohoCachedToken.accessToken;
    } finally {
      globalStore.__zohoTokenPromise = null;
    }
  })();

  return globalStore.__zohoTokenPromise;
}

/**
 * Safe configuration status check (returns booleans only, never secrets).
 */
export function getServerAuthConfigStatus() {
  const hasOAuthRefresh = Boolean(
    process.env.ZOHO_CLIENT_ID?.trim() &&
      process.env.ZOHO_CLIENT_SECRET?.trim() &&
      process.env.ZOHO_REFRESH_TOKEN?.trim()
  );
  const hasDirectToken = Boolean(process.env.ZOHO_ACCESS_TOKEN?.trim());
  const hasAuth = hasOAuthRefresh || hasDirectToken;

  const hasZiaProject = Boolean(process.env.PROJECT_ID?.trim());

  return {
    oauthConfigured: hasAuth,
    oauthMode: hasDirectToken
      ? "direct_token"
      : hasOAuthRefresh
        ? "refresh_token"
        : "unconfigured",
    dc: (process.env.ZOHO_DC || "com").trim().toLowerCase(),
    ziaConfigured: hasAuth && hasZiaProject,
  };
}
