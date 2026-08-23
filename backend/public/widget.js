/**
 * =====================================================================
 * SURAKSHA CONSENT WIDGET
 * =====================================================================
 * Yeh file company apni website ke <head> mein is tarah embed karti hai:
 *
 *   <script src="https://[backend]/widget.js" data-widget-id="abc123"></script>
 *
 * Jab bhi koi visitor us website pe aata hai, yeh script:
 *   1. Backend se banner config (text/color) fetch karta hai
 *   2. Neeche ek consent banner dikhata hai (agar pehle se decide nahi kiya)
 *   3. Accept/Reject click hone pe backend ko REAL consent event bhejta hai
 *   4. Visitor ka decision localStorage mein save karta hai (dobara na pooche)
 *
 * IMPORTANT DESIGN CHOICE: hum visitor ka koi PII (email/naam) nahi
 * bhejte — sirf ek random, anonymous "visitorId" generate karke bhejte
 * hain. Yeh khud DPDPA ke "minimum data collection" principle ko follow
 * karta hai.
 *
 * IMPORTANT LIMITATION (read before relying on this for enforcement):
 * this widget RECORDS the visitor's consent/withdrawal decision — it
 * does NOT and CANNOT automatically stop other scripts on the host
 * page (Google Analytics, ad pixels, other trackers) from running,
 * because SuRaksha has no way to know what those scripts are or
 * control their loading. "Withdraw" here means "the withdrawal event
 * is recorded as evidence," not "third-party cookies were deleted."
 *
 * What this DOES provide as a real (not fake) enforcement hook: a
 * `window.SurakshaConsent` object and a `suraksha:consent` DOM event
 * that the SITE'S OWN analytics/marketing scripts can check before
 * firing — e.g. only initialize Google Analytics after seeing an
 * ACCEPT event. That is genuine integration work the site owner still
 * has to do; this widget cannot do it for them.
 * =====================================================================
 */
(function () {
  'use strict';

  // Exposed so the host page's own scripts can gate themselves on real
  // consent state instead of firing unconditionally. See the
  // IMPORTANT LIMITATION note above — this is an integration point,
  // not automatic enforcement.
  window.SurakshaConsent = window.SurakshaConsent || {
    getStatus: function () { return null; }, // overwritten below once we know the widget ID
  };

  // ---- 1. Apna khud ka <script> tag dhoondo, taaki widget-id aur
  //         backend ka origin dono nikaal sakein ----
  var scriptTag = document.currentScript;
  if (!scriptTag) {
    console.error('[SuRaksha Widget] Could not detect script tag. Widget will not load.');
    return;
  }

  var widgetId = scriptTag.getAttribute('data-widget-id');
  var apiOrigin;
  try {
    apiOrigin = new URL(scriptTag.src).origin;
  } catch (e) {
    console.error('[SuRaksha Widget] Invalid script src.');
    return;
  }

  if (!widgetId) {
    console.error('[SuRaksha Widget] Missing data-widget-id attribute.');
    return;
  }

  var STORAGE_KEY = 'suraksha_consent_' + widgetId;
  var VISITOR_KEY = 'suraksha_visitor_id';

  // ---- 2. Anonymous visitor ID banao (ya jo pehle se hai use karo) ----
  var visitorId = localStorage.getItem(VISITOR_KEY);
  if (!visitorId) {
    // crypto.randomUUID() is cryptographically strong and collision-
    // resistant, unlike Math.random() (not designed for uniqueness
    // guarantees at scale). This ID is anonymous — never treated as
    // PII/security identity — but as the evidence key underlying every
    // consent record, collisions between visitors would corrupt the
    // compliance evidence itself.
    visitorId = (window.crypto && window.crypto.randomUUID)
      ? window.crypto.randomUUID()
      : 'v_' + Math.random().toString(36).slice(2) + Date.now().toString(36); // fallback for very old browsers
    localStorage.setItem(VISITOR_KEY, visitorId);
  }

  // ---- 3. Backend se banner config fetch karo (policyVersion samet) ----
  var widgetCategories = []; // populated once config loads; used by activateGrantedCategories() calls below
  fetch(apiOrigin + '/api/public/widget/' + widgetId)
    .then(function (res) {
      if (!res.ok) throw new Error('Widget config not found');
      return res.json();
    })
    .then(function (config) {
      widgetCategories = config.categories || [];

      // NECESSARY-tagged scripts don't require consent AT ALL (that's
      // the definition of "necessary") — they must activate immediately
      // once config loads, regardless of whether the visitor has made
      // (or ever makes) any decision. Every OTHER branch below also
      // calls activateGrantedCategories with the visitor's actual
      // decision, but this call ensures NECESSARY specifically isn't
      // stuck waiting for a click that determines the other categories.
      activateScriptsForCategory('NECESSARY');

      var stored = readStoredConsent();
      // Re-prompt if the visitor has never decided, OR if the company
      // has since bumped policyVersion (a material notice/policy
      // change) — an "Accept" recorded against an old notice version
      // is not valid consent to a materially different one, so we
      // don't just silently keep honoring it forever.
      if (!stored || stored.policyVersion !== config.policyVersion) {
        renderBanner(config.bannerText, config.themeColor, config.policyVersion);
      } else if (stored.action === 'ACCEPT' || stored.action === 'REJECT') {
        // Returning visitor whose decision is still current for this
        // policyVersion — surface it via the integration hook right
        // away, without waiting for a fresh click, so a page-load-time
        // check (e.g. "should I init analytics?") sees the real state,
        // AND activate their previously-granted script categories —
        // otherwise a returning visitor who already accepted would see
        // analytics/marketing scripts blocked on every subsequent visit.
        window.SurakshaConsent.getStatus = function () { return stored; };
        activateGrantedCategories(stored.action === 'ACCEPT' ? widgetCategories : []);
        renderPreferencesLink(config.themeColor, config.policyVersion);
      } else if (stored.action === 'WITHDRAW') {
        // Withdrawn — only NECESSARY activates (already done above),
        // nothing else.
        activateGrantedCategories([]);
      }
    })
    .catch(function (err) {
      console.error('[SuRaksha Widget] Failed to load config:', err.message);
    });

  function readStoredConsent() {
    var raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch (e) {
      return null; // old-format value from before versioning existed — treat as unset, will re-prompt once
    }
  }

  function writeStoredConsent(action, policyVersion) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ action: action, policyVersion: policyVersion }));
    window.SurakshaConsent.getStatus = function () { return { action: action, policyVersion: policyVersion }; };
    // Real, usable integration hook: the site's own scripts can listen
    // for this instead of polling, e.g.
    //   window.addEventListener('suraksha:consent', function (e) {
    //     if (e.detail.action === 'ACCEPT') { /* init analytics */ }
    //   });
    try {
      window.dispatchEvent(new CustomEvent('suraksha:consent', { detail: { action: action, policyVersion: policyVersion } }));
    } catch (e) {
      // Very old browsers without CustomEvent support — getStatus() above still works via polling.
    }
  }

  // =====================================================================
  // REAL SCRIPT-BLOCKING ENFORCEMENT (Phase 8)
  // The `suraksha:consent` event/getStatus() above is a hook the site's
  // OWN scripts can check — but it can't stop a <script> tag from
  // running, because by the time our widget.js runs, a normal
  // <script src="https://analytics.example.com/ga.js"> already fired
  // the moment the browser's HTML parser reached it. There is no way
  // for widget.js to retroactively "unrun" that.
  //
  // The fix real consent platforms use (this is the same pattern
  // Cookiebot/OneTrust/etc. use, not a SuRaksha invention): the site
  // owner marks non-essential scripts with type="text/plain" instead
  // of the browser's real script MIME type. Browsers do NOT execute
  // text/plain scripts — that inertness is the actual enforcement
  // mechanism, done by the browser itself, not by us. widget.js then
  // finds and "activates" (rewrites to a real, executable script) only
  // the categories that have been granted consent.
  //
  //   <script type="text/plain" data-suraksha-category="analytics"
  //           src="https://analytics.example.com/ga.js"></script>
  //   <script type="text/plain" data-suraksha-category="marketing">
  //     /* inline tracking code */
  //   </script>
  //
  // HONEST LIMITATIONS (read before relying on this):
  //   - Requires the site owner to actually tag their scripts this way.
  //     We cannot force-block a normal, untagged <script> tag someone
  //     else added — that already ran before we ever loaded.
  //   - Applies to scripts loaded via <script> tags. Cookies set by an
  //     iframe's own origin (a third-party embed) are outside what any
  //     client-side script on the parent page can control — the iframe
  //     is a separate browsing context with its own script execution
  //     the parent page cannot intercept.
  //   - "Withdraw" cannot un-execute a script that already ran and set
  //     cookies before withdrawal — it only prevents NOT-YET-ACTIVATED
  //     categories from activating. Removing already-set cookies would
  //     require knowing their exact names in advance (site-specific,
  //     not something SuRaksha can know generically) — not attempted
  //     here rather than faking it.
  // =====================================================================
  var activatedCategories = {};

  function activateScriptsForCategory(category) {
    if (activatedCategories[category]) return; // idempotent — never re-run a category twice
    activatedCategories[category] = true;
    var pending = document.querySelectorAll('script[type="text/plain"][data-suraksha-category="' + category + '"]');
    for (var i = 0; i < pending.length; i++) {
      var old = pending[i];
      var fresh = document.createElement('script');
      for (var a = 0; a < old.attributes.length; a++) {
        var attr = old.attributes[a];
        if (attr.name === 'type') continue; // deliberately skip — we set the real type below
        fresh.setAttribute(attr.name, attr.value);
      }
      fresh.type = 'text/javascript';
      if (!old.getAttribute('src')) fresh.text = old.text; // inline script — copy its code
      // Replacing (not just appending) so a script tag inserted
      // dynamically later by other page code that scans the DOM
      // doesn't see two copies.
      if (old.parentNode) old.parentNode.replaceChild(fresh, old);
    }
  }

  // NECESSARY is always activated regardless of the visitor's decision
  // — by definition, "necessary" means the site cannot function
  // without it (e.g. the session cookie itself), so it isn't something
  // consent withholds.
  function activateGrantedCategories(grantedCategories) {
    activateScriptsForCategory('NECESSARY');
    (grantedCategories || []).forEach(activateScriptsForCategory);
  }
  // Exposed so a returning visitor whose consent is already decided
  // (see the config-load branch below) can trigger activation without
  // waiting for a fresh click, and so this SDK's behavior is testable/
  // inspectable from outside this closure.
  window.SurakshaConsent.activateGrantedCategories = activateGrantedCategories;

  // ---- 4. Banner ko actual HTML/CSS ke saath render karo ----
  function renderBanner(bannerText, themeColor, policyVersion) {
    var banner = document.createElement('div');
    banner.setAttribute('id', 'suraksha-consent-banner');
    banner.style.cssText =
      'position:fixed;bottom:0;left:0;right:0;z-index:999999;' +
      'background:' + (themeColor || '#1F2937') + ';color:#fff;' +
      'padding:16px 24px;display:flex;align-items:center;justify-content:space-between;' +
      'gap:16px;flex-wrap:wrap;font-family:-apple-system,Segoe UI,Roboto,sans-serif;' +
      'font-size:14px;box-shadow:0 -2px 10px rgba(0,0,0,0.15);';

    var textEl = document.createElement('span');
    textEl.textContent = bannerText || 'We use cookies and collect data as per our Privacy Policy.';
    textEl.style.flex = '1';
    textEl.style.minWidth = '200px';

    var btnGroup = document.createElement('div');
    btnGroup.style.cssText = 'display:flex;gap:8px;';

    var rejectBtn = makeButton('Reject', 'transparent', '#fff', '1px solid rgba(255,255,255,0.4)');
    var acceptBtn = makeButton('Accept', '#fff', '#111827', 'none');

    rejectBtn.onclick = function () { handleDecision('REJECT', policyVersion, textEl.textContent, banner); };
    acceptBtn.onclick = function () { handleDecision('ACCEPT', policyVersion, textEl.textContent, banner); };

    btnGroup.appendChild(rejectBtn);
    btnGroup.appendChild(acceptBtn);
    banner.appendChild(textEl);
    banner.appendChild(btnGroup);
    document.body.appendChild(banner);
  }

  function makeButton(label, bg, color, border) {
    var btn = document.createElement('button');
    btn.textContent = label;
    btn.style.cssText =
      'background:' + bg + ';color:' + color + ';border:' + border + ';' +
      'padding:8px 18px;border-radius:6px;cursor:pointer;font-weight:600;font-size:13px;';
    return btn;
  }

  // ---- 6. Decision ko backend ko REPORT karo (yeh hi asli consent proof hai) ----
  function handleDecision(action, policyVersion, noticeText, bannerEl) {
    writeStoredConsent(action, policyVersion);
    if (bannerEl && bannerEl.parentNode) {
      bannerEl.parentNode.removeChild(bannerEl);
    }
    // Captured from the banner that was ACTUALLY on screen when the
    // visitor clicked — this is the evidence-integrity fix: the
    // notice/version reported is exactly what this visitor saw, not
    // whatever the widget's live config happens to say by the time the
    // network request reaches the server.
    reportConsentEvent(action, policyVersion, noticeText);
    // ACCEPT = every offered category granted; REJECT = only NECESSARY
    // (activateGrantedCategories always activates NECESSARY on its own).
    activateGrantedCategories(action === 'ACCEPT' ? widgetCategories : []);
    if (action === 'ACCEPT' || action === 'REJECT') {
      renderPreferencesLink(null, policyVersion);
    }
  }

  function reportConsentEvent(action, policyVersion, noticeText) {
    fetch(apiOrigin + '/api/public/widget/' + widgetId + '/consent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        visitorId: visitorId,
        action: action,
        pageUrl: window.location.href,
        // Send what the visitor ACTUALLY saw/decided against, captured
        // at click-time on the client — not left for the server to
        // infer by re-reading the widget's current (possibly since-
        // changed) config. Without this, a company bumping
        // policyVersion between this visitor's page load and their
        // click would get their decision mis-recorded against the NEW
        // version, even though they never saw it. The server still
        // validates this against its own records rather than trusting
        // it blindly — see widget.controller.js logConsent().
        policyVersion: policyVersion,
        noticeTextSnapshot: noticeText,
      }),
    }).catch(function (err) {
      // Agar log fail bhi ho jaye, visitor ka experience block nahi karna —
      // bas console mein warning de dete hain
      console.warn('[SuRaksha Widget] Could not log consent event:', err.message);
    });
  }

  // ---- 7. Ek chhota, unobtrusive "Manage cookie preferences" link
  //         chhod dete hain taaki visitor kabhi bhi apna consent
  //         WITHDRAW kar sake — DPDPA ke under withdrawal, consent
  //         dene jitna hi aasan hona chahiye, na ki chhupa hua ho. ----
  function renderPreferencesLink(themeColor, policyVersion) {
    if (document.getElementById('suraksha-consent-manage-link')) return;
    var link = document.createElement('button');
    link.id = 'suraksha-consent-manage-link';
    link.textContent = 'Manage cookie preferences';
    link.style.cssText =
      'position:fixed;bottom:8px;left:8px;z-index:999999;background:' + (themeColor || '#1F2937') + ';' +
      'color:#fff;border:none;border-radius:6px;padding:6px 12px;font-size:11px;cursor:pointer;' +
      'font-family:-apple-system,Segoe UI,Roboto,sans-serif;opacity:0.85;';
    link.onclick = function () {
      writeStoredConsent('WITHDRAW', policyVersion);
      reportConsentEvent('WITHDRAW', policyVersion);
      link.parentNode.removeChild(link);
      fetch(apiOrigin + '/api/public/widget/' + widgetId)
        .then(function (res) { return res.json(); })
        .then(function (config) { renderBanner(config.bannerText, config.themeColor, config.policyVersion); });
    };
    document.body.appendChild(link);
  }
})();
