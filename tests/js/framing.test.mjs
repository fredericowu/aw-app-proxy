import test from "node:test";
import assert from "node:assert/strict";
import { buildRules, normalizeDomains, applyRules } from "../../extensions/aw-chrome/framing.js";

test("defaults: exactly 2 rules, sub_frame only, scoped by topDomains", () => {
  const { rules, error } = buildRules({});
  assert.equal(error, null);
  assert.equal(rules.length, 2);
  for (const r of rules) {
    assert.deepEqual(r.condition.resourceTypes, ["sub_frame"]);
    assert.deepEqual(r.condition.topDomains, ["workspace.aw.tekflox.com"]);
    assert.equal("initiatorDomains" in r.condition, false);
    assert.equal("requestDomains" in r.condition, false);
    assert.equal(r.action.type, "modifyHeaders");
    assert.equal(r.action.responseHeaders.length, 1);
    assert.equal(r.action.responseHeaders[0].operation, "remove");
    assert.equal("requestHeaders" in r.action, false);
  }
  assert.deepEqual(rules.map((r) => r.action.responseHeaders[0].header), ["x-frame-options", "content-security-policy"]);
  assert.deepEqual(rules[1].condition.responseHeaders, [{ header: "content-security-policy", values: ["*frame-ancestors*"] }]);
  assert.equal(rules[0].condition.responseHeaders, undefined);
  assert.deepEqual(rules.map((r) => r.id), [1000, 1001]);
});

test("disabled yields no rules", () => {
  assert.deepEqual(buildRules({ enabled: false }).rules, []);
});

test("empty or invalid domain list fails closed with an error", () => {
  for (const topDomains of [[], "", "   ", ["com"], ["bad domain!"], ["ok.example.com", "-x-"]]) {
    const r = buildRules({ enabled: true, topDomains });
    assert.deepEqual(r.rules, [], JSON.stringify(topDomains));
    assert.ok(r.error, JSON.stringify(topDomains));
  }
  const t = buildRules({ targetDomains: ["nope"] });
  assert.deepEqual(t.rules, []);
  assert.ok(t.error);
});

test("never a rule without topDomains", () => {
  for (const s of [{}, { topDomains: ["a.example.com"] }, { targetDomains: ["google.com"] }, { topDomains: [] }]) {
    for (const r of buildRules(s).rules) assert.ok(r.condition.topDomains?.length > 0);
  }
});

test("requestDomains only when the target allowlist is non-empty", () => {
  const { rules } = buildRules({ targetDomains: "Google.com, https://teams.microsoft.com/x" });
  for (const r of rules) assert.deepEqual(r.condition.requestDomains, ["google.com", "teams.microsoft.com"]);
});

test("normalizeDomains", () => {
  assert.deepEqual(normalizeDomains("*.Workspace.AW.tekflox.com, workspace.aw.tekflox.com:8443/p"), {
    domains: ["workspace.aw.tekflox.com"], invalid: [],
  });
  assert.deepEqual(normalizeDomains(["a b"]).invalid, ["a b"]);
});

test("applyRules swaps the whole reserved range atomically", async () => {
  const calls = [];
  const api = { declarativeNetRequest: { updateDynamicRules: async (a) => calls.push(a) } };
  await applyRules(api, {});
  assert.equal(calls.length, 1);
  assert.equal(calls[0].removeRuleIds.length, 100);
  assert.equal(calls[0].removeRuleIds[0], 1000);
  assert.equal(calls[0].removeRuleIds.at(-1), 1099);
  assert.equal(calls[0].addRules.length, 2);
  await applyRules(api, { enabled: false });
  assert.equal(calls[1].addRules.length, 0);
});
