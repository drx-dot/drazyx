// Geräte im Heimnetz können kein öffentliches HTTPS-Zertifikat haben. Für sie öffnet Drazyx
// die Seite direkt ohne HTTPS und merkt sich das. Im Internet bleibt die Warnung.
import { Drx } from "chrome://drx/content/Drx.sys.mjs";

export class DrxHeimnetzParent extends JSWindowActorParent {
  receiveMessage() {
    const { browsingContext } = this;
    if (browsingContext != browsingContext.top) return;
    const browser = browsingContext.embedderElement;
    const adresse = browser.currentURI;
    if (!adresse.schemeIs("https") || !Drx.istHeimnetz(adresse.host)) return;

    const ohne = adresse.mutate().setScheme("http").finalize();
    const { originAttributes } = browser.contentPrincipal;
    Services.perms.addFromPrincipal(
      Services.scriptSecurityManager.createContentPrincipal(ohne, originAttributes),
      "https-only-load-insecure",
      Ci.nsIHttpsOnlyModePermission.LOAD_INSECURE_ALLOW
    );
    browser.loadURI(ohne, {
      triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
      loadFlags: Ci.nsIWebNavigation.LOAD_FLAGS_REPLACE_HISTORY,
    });
  }
}
