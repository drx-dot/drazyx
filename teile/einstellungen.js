// Drazyx @VERSION@: Voreinstellungen.
// Das hier sind nur Startwerte. Was du in den Einstellungen änderst, gewinnt immer.

// ───── Sprache und Aussehen ─────
pref("intl.locale.requested", "de");
pref("browser.theme.native-theme", false);
pref("ui.systemUsesDarkTheme", 1);
pref("browser.theme.dark-private-windows", false); // kein Lila, Drazyx hat dafür „Licht aus“
pref("browser.tabs.inTitlebar", 1);
pref("browser.aboutaddons.novaThemesPickerEnabled", false);
pref("browser.toolbars.share-button.enabled", false);
pref("browser.toolbars.bookmarks.visibility", "never");
pref("browser.fireButton.enabled", true);
pref("browser.toolbarbuttons.introduced.sidebar-button", true);
pref("identity.fxaccounts.enabled", false);
pref("drx.version", "@VERSION@");
pref("drx.licht", "#dfeeff");
pref("drx.bild.taeglich", false);
pref("drx.schrift", "drx");
pref("drx.leuchten", true);
pref("drx.licht.seite", true); // das Licht nimmt die Farbe der Webseite an
pref("drx.ladelicht", true); // und läuft mit, während sie lädt
pref("drx.randlos", false);
pref("drx.tabs.breit", 225);
pref("drx.leiste.breit", 780);
pref("drx.leiste.links", false);
pref("drx.eingerichtet", 0);
pref("sidebar.verticalTabs.dragToPinPromo.dismissed", true);
pref("pdfjs.featuresNotificationImpressionLimit", -1); // Reklame für PDF-Funktionen

// ───── Start ohne Begrüßungen, Werbung und Tipps ─────
pref("browser.aboutwelcome.enabled", false);
pref("browser.preonboarding.enabled", false);
pref("termsofuse.bypassNotification", true);
pref("startup.homepage_welcome_url", "");
pref("browser.startup.homepage_override.mstone", "ignore");
pref("browser.startup.homepage.abouthome_cache.enabled", false);
pref("browser.shell.checkDefaultBrowser", false);
pref("browser.promo.pin.enabled", false);
pref("browser.promo.relay.enabled", false);
pref("browser.vpn_promo.enabled", false);
pref("browser.contentblocking.report.hide_vpn_banner", true);
pref("browser.contentblocking.report.lockwise.enabled", false);
pref("browser.contentblocking.report.monitor.enabled", false);
pref("browser.contentblocking.report.show_mobile_app", false);
pref("browser.contentblocking.cfr-milestone.enabled", false);
pref("browser.newtabpage.activity-stream.asrouter.providers.cfr", '{"id":"cfr","enabled":false}');
pref("browser.newtabpage.activity-stream.asrouter.providers.message-groups", '{"id":"message-groups","enabled":false}');
pref("browser.newtabpage.activity-stream.asrouter.providers.messaging-experiments", '{"id":"messaging-experiments","enabled":false}');
pref("browser.newtabpage.activity-stream.asrouter.providers.onboarding", '{"id":"onboarding","enabled":false}');
pref("browser.newtabpage.activity-stream.asrouter.userprefs.cfr.addons", false);
pref("browser.newtabpage.activity-stream.asrouter.userprefs.cfr.features", false);
pref("browser.newtabpage.activity-stream.showSponsored", false);
pref("browser.newtabpage.activity-stream.showSponsoredTopSites", false);
pref("browser.topsites.contile.enabled", false);
pref("browser.topsites.useRemoteSetting", false);
pref("extensions.htmlaboutaddons.recommendations.enabled", false);
pref("browser.discovery.enabled", false);
pref("signon.firefoxRelay.feature", "disabled");
pref("browser.profiles.enabled", false);
pref("browser.backup.enabled", false);
pref("browser.preferences.experimental.hidden", true);
pref("browser.preferences.aiControls", false);
pref("extensions.getAddons.showPane", false);
pref("browser.tabs.firefox-view.importHistory.dismissed", true);
pref("pdfjs.featuresNotificationDismissed", true);
pref("pdfjs.enableNewBadge", false);
pref("media.webspeech.synth.dont_notify_on_error", true);

// ───── Nichts nach Hause schicken ─────
pref("datareporting.policy.dataSubmissionEnabled", false);
pref("datareporting.policy.dataSubmissionPolicyBypassNotification", true);
pref("datareporting.healthreport.uploadEnabled", false);
pref("datareporting.usage.uploadEnabled", false);
pref("toolkit.telemetry.unified", false);
pref("toolkit.telemetry.server", "data:,");
pref("toolkit.telemetry.archive.enabled", false);
pref("toolkit.telemetry.newProfilePing.enabled", false);
pref("toolkit.telemetry.shutdownPingSender.enabled", false);
pref("toolkit.telemetry.firstShutdownPing.enabled", false);
pref("toolkit.telemetry.updatePing.enabled", false);
pref("toolkit.telemetry.bhrPing.enabled", false);
pref("toolkit.telemetry.user_characteristics_ping.opt-out", true);
pref("toolkit.telemetry.dap.leader.url", "");
pref("toolkit.telemetry.dap.helper.url", "");
pref("telemetry.fog.test.localhost_port", -1);
pref("app.normandy.enabled", false);
pref("app.normandy.api_url", "");
pref("app.shield.optoutstudies.enabled", false);
pref("nimbus.rollouts.enabled", false);
pref("browser.newtabpage.activity-stream.telemetry", false);
pref("browser.newtabpage.activity-stream.telemetry.privatePing.enabled", false);
pref("browser.search.serpEventTelemetryCategorization.enabled", false);
pref("browser.region.update.enabled", false);
pref("browser.region.network.url", "");
pref("browser.crashReports.unsubmittedCheck.enabled", false);
pref("browser.crashReports.onDemand", false);
pref("browser.tabs.crashReporting.sendReport", false);
pref("breakpad.reportURL", "");
pref("identity.fxaccounts.telemetry.clientAssociationPing.enabled", false);
pref("identity.fxaccounts.telemetry.clientInfoPing.enabled", false);
pref("privacy.trackingprotection.emailtracking.data_collection.enabled", false);
pref("captchadetection.actor.enabled", false);
pref("network.http.akamai_waf_telemetry.enabled", false);
pref("extensions.getAddons.cache.enabled", false);
pref("dom.push.connection.enabled", false);
pref("network.captive-portal-service.enabled", false);
pref("network.connectivity-service.enabled", false);

// ───── Kein KI-Kram. Übersetzen bleibt an, das läuft komplett auf deinem PC ─────
pref("browser.ai.control.default", "blocked");
pref("browser.ai.control.translations", "available");
pref("browser.ml.chat.enabled", false);
pref("browser.ml.chat.menu", false);
pref("browser.ml.chat.page", false);
pref("browser.ml.chat.sidebar", false);
pref("browser.ml.chat.shortcuts", false);
pref("browser.ml.linkPreview.enabled", false);
pref("browser.smartwindow.enabled", false);
pref("browser.tabs.groups.smart.enabled", false);
pref("browser.tabs.groups.smart.userEnabled", false);
pref("browser.search.visualSearch.featureGate", false);
pref("sidebar.main.tools", "history,bookmarks");

// ───── Schutz beim Surfen ─────
// Der strenge Trackingschutz wird beim ersten Start in Drx.sys.mjs eingeschaltet.
pref("dom.security.https_only_mode", true);
pref("privacy.globalprivacycontrol.enabled", true);
pref("network.http.referer.XOriginTrimmingPolicy", 2);
pref("media.peerconnection.ice.default_address_only", true);
pref("media.peerconnection.ice.proxy_only_if_behind_proxy", true);
pref("geo.provider.network.url", "https://api.beacondb.net/v1/geolocate");
// Der strenge Trackingschutz bringt Ausnahmen für Seiten mit, die sonst kaputt sind. Bei einem Profil, das von Anfang an
// auf streng steht, schaltet Firefox sie aus Versehen aus. (Alte Profile repariert Drx.sys.mjs.)
pref("privacy.trackingprotection.allow_list.hasMigratedCategoryPrefs", true);
pref("privacy.trackingprotection.allow_list.baseline.enabled", true);
pref("privacy.antitracking.isolateContentScriptResources", true);
pref("privacy.userContext.newTabContainerOnLeftClick.enabled", false);
pref("permissions.isolateBy.userContext", true); // was eine Seite im Wegwerf-Tab darf, verschwindet mit ihm
pref("privacy.sanitize.clearOnShutdown.hasMigratedToNewPrefs3", true); // sonst verstellt Firefox beim ersten Einschalten die Auswahl
pref("privacy.clearOnShutdown_v2.formdata", true);
pref("privacy.spoof_english", 1); // sonst fragt Firefox bei verwischtem Fingerabdruck, ob Webseiten auf Englisch kommen sollen
// Webseiten von Mozilla haben in Drazyx keine Sonderrechte
pref("browser.uitour.enabled", false);
pref("permissions.manager.defaultsUrl", "");
// Programme auf dem Rechner dürfen Drazyx nicht heimlich Erweiterungen unterschieben
pref("extensions.enabledScopes", 5);
pref("extensions.postDownloadThirdPartyPrompt", false);
pref("dom.disable_window_move_resize", true);
pref("browser.tabs.searchclipboardfor.middleclick", false); // Mausrad-Klick auf „Neuer Tab“ schickt sonst die Zwischenablage an die Suche
pref("browser.download.start_downloads_in_tmp_dir", true); // was man nur öffnet, landet nicht für immer im Download-Ordner
pref("browser.privatebrowsing.forceMediaMemoryCache", true);
pref("network.proxy.socks_remote_dns", true);
pref("network.auth.subresource-http-auth-allow", 1);
pref("security.csp.reporting.enabled", false);
pref("security.ssl.treat_unsafe_negotiation_as_broken", true);
pref("browser.xul.error_pages.expert_bad_cert", true);
// Finger weg von signon.formlessCapture.enabled: Ist es aus, bemerkt Firefox gar keine Anmeldung mehr und speichert keine Passwörter
pref("signon.relatedRealms.enabled", true); // Seiten vom selben Anbieter teilen sich Konten: Steam und steamcommunity.com, Twitter und x.com. Die Liste liegt bei
pref("pdfjs.enableScripting", false);
// Phishing-Schutz bleibt an. Er lädt eine Liste von Google und vergleicht auf deinem PC.
// Nur bei einem Treffer fragt er nach, mit einem Stück Prüfsumme statt der Adresse.
// Die Abfrage, bei der Downloads an Google gemeldet werden, ist aus.
pref("browser.safebrowsing.realTime.enabled", false);
pref("browser.safebrowsing.downloads.remote.enabled", false);
pref("browser.safebrowsing.downloads.remote.url", "");

// Dazu eine eigene Wache vor nachgemachten Seiten (DrxWache.sys.mjs). Ihre Liste holt Drazyx einmal am Tag am Stück.
pref("drx.wache", true);
pref("drx.wache.passwort", true);
pref("drx.wache.bekannt", "");
pref("drx.wache.quelle", "https://api.fishfish.gg/v1/domains?category=phishing");
pref("drx.falle", true); // eine Seite legt heimlich einen Befehl in die Zwischenablage
pref("drx.lader", true); // bei heruntergeladenen Programmen nachfragen
pref("drx.lader.bekannt", "");

// Firefox fragt bei Google nach dem Kopierschutz-Baustein (Netflix, Spotify), auch wenn der
// aus ist. Drazyx holt ihn erst, wenn eine Seite ihn braucht und du ihn einschaltest.
pref("media.gmp-widevinecdm.allow-chromium-update", false);

// Nichts im Voraus laden, was du gar nicht angeklickt hast. Sobald du die Maustaste auf einem Link drückst, darf Drazyx aber schon
// die Verbindung aufbauen: Bis du loslässt, ist sie fertig, und die Seite ist rund ein Fünftel schneller da. Vorschläge der Seite,
// zu welchen fremden Servern man schon mal Kontakt aufnehmen könnte (oft sind das Tracker), bleiben ungehört.
pref("network.prefetch-next", false);
pref("network.dns.disablePrefetch", true);
pref("network.http.speculative-parallel-limit", 20);
pref("network.preconnect", false);
pref("network.early-hints.preconnect.enabled", false);
pref("browser.urlbar.speculativeConnect.enabled", false);
pref("browser.places.speculativeConnect.enabled", false);

// Verschlüsseltes DNS über Quad9 (gemeinnützig, Schweiz). Firefox prüft vorher selbst, ob
// das Heimnetz einen eigenen Filter hat, zum Beispiel AdGuard Home, und lässt den dann ran.
pref("doh-rollout.enabled", true);
pref("doh-rollout.home-region", "DE");
pref("doh-rollout.provider-list", '[{"id":"quad9","uri":"https://dns.quad9.net/dns-query","UIName":"Quad9","autoDefault":true}]');
pref("network.trr.default_provider_uri", "https://dns.quad9.net/dns-query"); // sonst fragt Firefox beim Start kurz Cloudflare
// Geräte im Heimnetz fragt Drazyx weiter beim Router ab. „fritz.box“ gibt es auch im Internet,
// ohne die Ausnahme könntest du statt bei deinem Router dort landen.
pref("network.trr.excluded-domains", "fritz.box,home.arpa,internal,intern,lan,home");
pref("doh-rollout.trrRace.enabled", false);
pref("doh-rollout.trr-selection.enabled", false);
pref("doh-rollout.provider-steering.enabled", false);

// ───── Suchen: nichts verschicken, bevor du Enter drückst ─────
pref("browser.search.suggest.enabled", false);
pref("browser.urlbar.suggest.searches", false);
pref("browser.urlbar.trending.featureGate", false);
pref("browser.urlbar.quicksuggest.enabled", false);
pref("browser.urlbar.quicksuggest.online.enabled", false);
pref("browser.urlbar.suggest.quicksuggest.all", false);
pref("browser.urlbar.suggest.quicksuggest.sponsored", false);
pref("browser.urlbar.suggest.quicksuggest.nonsponsored", false);
pref("browser.urlbar.suggest.topsites", false);
pref("browser.urlbar.merino.endpointURL", "");
pref("browser.urlbar.suggest.weather", false);
pref("browser.search.update", false);

// ───── Tempo ─────
pref("browser.sessionstore.interval", 60000);
pref("browser.tabs.unloadOnLowMemory", true);
pref("dom.ipc.processPrelaunch.fission.number", 1); // Prozesse auf Vorrat, sonst liegen drei herum. Wie viele sich eine Webseite nimmt, regelt Drx.sys.mjs
pref("dom.timeout.background_budget_regeneration_rate", 400); // Skripte in Tabs im Hintergrund dürfen ein Viertel Prozent rechnen statt ein ganzes
pref("network.http.max-persistent-connections-per-server", 10); // hilft bei Seiten ohne HTTP/2, zum Beispiel im Heimnetz
pref("network.http.pacing.requests.enabled", false); // sonst gehen höchstens 80 Anfragen pro Sekunde raus. Seiten mit vielen Bildern sind so bis zu 14 % früher fertig
pref("drx.ruhe.nach", 30); // Minuten, bis Tabs im Hintergrund schlafen
pref("drx.ruhe.wach", "");
pref("browser.tabs.fadeOutUnloadedTabs", true); // schlafende Tabs sind etwas blasser
pref("drx.video.schonen", true); // YouTube ohne AV1, wenn die Grafikkarte es nicht selbst kann
pref("drx.spiel", false);
pref("drx.spiel.auto", true);
pref("drx.spiel.knopf", false);
pref("drx.tresor.pause", 15); // Minuten Pause, bis Drazyx die Passwörter sperrt
