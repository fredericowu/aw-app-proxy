# AW (Chrome extension)

Copy of `aw-sync-chrome` (cookie sync to the AW container Chrome, unchanged) plus a
scoped framing toggle. `aw-sync-chrome` stays as is and is retired separately.
Out of scope: iOS/Safari, Firefox, Web Store.

## Framing toggle (default ON)

The Mini Browser in direct mode (Proxy Off) shows a blank frame for sites that send
`X-Frame-Options` or CSP `frame-ancestors`. While a tab is on a workspace domain, the
extension removes those headers from **sub-frame** responses only.

Rules (dynamic, ids 1000-1099, written only by `background.js`):

| id | removes | extra condition |
|---|---|---|
| 1000 | `x-frame-options` | none |
| 1001 | `content-security-policy` (whole header) | only when the value matches `*frame-ancestors*` |

Both: `resourceTypes: ["sub_frame"]`, `topDomains: [<workspace domains>]` (default
`workspace.aw.tekflox.com`, subdomains included), plus `requestDomains` only when the
optional target allowlist is non-empty. `topDomains` (Chrome 145+) is used instead of
`initiatorDomains` because after a click inside the frame the initiator is the framed site.

### Risk

This weakens clickjacking protection for the framed sites. The whole safety property is
the `topDomains` scope: nothing is touched unless the tab itself is on a listed workspace
domain. The code never emits a rule without `topDomains`; an empty or invalid list means
no rules and a visible error. CSP removal drops the other directives of that header too
(declarativeNetRequest cannot edit a header value); use the target allowlist to narrow it.

### Third-party cookies / sign-in

declarativeNetRequest cannot rewrite `Set-Cookie`, so there is no cookie toggle (and no
global `chrome.cookies` rewrite, by design). If sign-in inside the frame fails and Chrome
blocks third-party cookies, add an exception for `[*.]workspace.aw.tekflox.com`
(Settings, Privacy and security, Third-party cookies, "Sites allowed to use third-party
cookies"; label not verified against a live Chrome).

## Install

Download the zip from the Proxy app window (Extensions), unzip, `chrome://extensions`,
Developer mode, Load unpacked. Requires Chrome 145+.

## Verification

Automated: `node --test tests/js/framing.test.mjs` (also run by `tests/test_aw_chrome_extension.py`),
and the zip route tests.

Manual (not run by the author; needs a real Chrome):
1. Fresh install, popup never opened: `chrome.declarativeNetRequest.getDynamicRules()` in the
   service-worker console returns 2 rules. Toggle off: none. Restart Chrome: state kept.
2. Mini Browser, Proxy Off: open google.com; it renders, and still renders after clicking a link inside.
3. teams.microsoft.com: note rendering and whether sign-in completes.
4. A normal google.com tab still has `x-frame-options` in DevTools Network.
5. A non-workspace page that frames google.com is still blocked.
6. Cookie sync: Sync Current Tab Cookies still works.

Known unverified: topDomains on nested frames, responseHeaders condition with
modifyHeaders. Fallbacks: session rules with `tabIds`; remove CSP unconditionally in scope.
