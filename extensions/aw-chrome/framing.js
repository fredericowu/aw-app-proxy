// Scoped framing rules for the AW extension.
//
// SECURITY: these rules strip X-Frame-Options and the CSP header from
// sub_frame responses. The ONLY thing that keeps that from being a global
// clickjacking downgrade is the `topDomains` condition (the tab's top-level
// site). buildRules() therefore NEVER emits a rule without it: an omitted
// topDomains means "all sites" in declarativeNetRequest.

export const RULE_ID_MIN = 1000;
export const RULE_ID_MAX = 1099;
export const RULE_ID_XFO = 1000;
export const RULE_ID_CSP = 1001;

export const KEY_ENABLED = "awFramingEnabled";
export const KEY_TOP = "awFramingTopDomains";
export const KEY_TARGETS = "awFramingTargetDomains";
export const DEFAULT_TOP_DOMAINS = ["workspace.aw.tekflox.com"];

const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;

function toTokens(input) {
  if (input == null) return [];
  const list = Array.isArray(input) ? input : String(input).split(/[\s,;]+/);
  return list.map((s) => String(s).trim()).filter(Boolean);
}

function normalizeOne(raw) {
  let s = raw.toLowerCase();
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, ""); // scheme
  s = s.replace(/[/?#].*$/, ""); // path / query / fragment
  s = s.replace(/:\d+$/, ""); // port
  s = s.replace(/^\*\./, "").replace(/^\.+/, "").replace(/\.+$/, "");
  const labels = s.split(".");
  // >= 2 labels: refuses a bare TLD such as "com" (would scope to the whole TLD).
  if (labels.length < 2 || !labels.every((l) => LABEL.test(l))) return null;
  return s;
}

/** Returns { domains: string[] (deduped, normalized), invalid: string[] }. */
export function normalizeDomains(input) {
  const domains = [];
  const invalid = [];
  for (const raw of toTokens(input)) {
    const d = normalizeOne(raw);
    if (d === null) invalid.push(raw);
    else if (!domains.includes(d)) domains.push(d);
  }
  return { domains, invalid };
}

/**
 * settings: { enabled?, topDomains?, targetDomains? } (raw storage values).
 * Returns { rules, error, enabled }. Fail-closed: any problem with the
 * domain lists yields rules: [] and a human-readable error.
 */
export function buildRules(settings = {}) {
  const enabled = settings.enabled === undefined ? true : settings.enabled === true;
  if (!enabled) return { rules: [], error: null, enabled: false };

  const topRaw = settings.topDomains === undefined ? DEFAULT_TOP_DOMAINS : settings.topDomains;
  const top = normalizeDomains(topRaw);
  if (top.invalid.length) {
    return { rules: [], enabled, error: `Invalid workspace domain: ${top.invalid.join(", ")}` };
  }
  if (top.domains.length === 0) {
    return { rules: [], enabled, error: "Workspace domain list is empty; framing stays off." };
  }
  const targets = normalizeDomains(settings.targetDomains === undefined ? [] : settings.targetDomains);
  if (targets.invalid.length) {
    return { rules: [], enabled, error: `Invalid target domain: ${targets.invalid.join(", ")}` };
  }

  const condition = () => {
    const c = { resourceTypes: ["sub_frame"], topDomains: [...top.domains] };
    if (targets.domains.length) c.requestDomains = [...targets.domains];
    return c;
  };

  const rules = [
    {
      id: RULE_ID_XFO,
      priority: 1,
      action: {
        type: "modifyHeaders",
        responseHeaders: [{ header: "x-frame-options", operation: "remove" }],
      },
      condition: condition(),
    },
    {
      id: RULE_ID_CSP,
      priority: 1,
      action: {
        type: "modifyHeaders",
        responseHeaders: [{ header: "content-security-policy", operation: "remove" }],
      },
      // Only a CSP that actually carries frame-ancestors is dropped.
      condition: {
        ...condition(),
        responseHeaders: [{ header: "content-security-policy", values: ["*frame-ancestors*"] }],
      },
    },
  ];
  return { rules, error: null, enabled };
}

export async function readSettings(storage) {
  const s = await storage.get([KEY_ENABLED, KEY_TOP, KEY_TARGETS]);
  return { enabled: s[KEY_ENABLED], topDomains: s[KEY_TOP], targetDomains: s[KEY_TARGETS] };
}

/** One atomic swap of the whole reserved id range. Returns buildRules' result. */
export async function applyRules(chromeApi, settings) {
  const result = buildRules(settings);
  const removeRuleIds = [];
  for (let i = RULE_ID_MIN; i <= RULE_ID_MAX; i++) removeRuleIds.push(i);
  await chromeApi.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules: result.rules });
  return result;
}
