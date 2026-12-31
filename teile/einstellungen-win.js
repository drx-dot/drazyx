// ───── Nur Windows ─────
pref("browser.startup.preXulSkeletonUI", false); // malt sonst beim Start kurz ein Firefox-Fenster vor
pref("browser.privateWindowSeparation.enabled", false);
pref("browser.shell.customIcon.enabled", false);
pref("browser.shell.setDefaultBrowserUserChoice", false);
pref("browser.shell.setDefaultPDFHandler", false);
pref("browser.shell.setDefaultGuidanceNotifications", false);
pref("browser.taskbarTabs.enabled", false);
pref("browser.startup.windowsLaunchOnLogin.defaultEnabled", false);
pref("default-browser-agent.enabled", false);
pref("app.backgroundNotifications.helper.enabled", false);
pref("widget.windows.mica", false);
pref("widget.windows.mica.popups", 0);
pref("media.eme.enabled", false); // Netflix und Co.: Das DRM-Modul kommt von Google, deshalb erst, wenn du es erlaubst (wie unter Linux)
pref("geo.provider.ms-windows-location", false); // Standort nicht über Microsoft abfragen
pref("network.http.windows-sso.enabled", false);
pref("network.file.disable_unc_paths", true); // Webseiten können Windows sonst dazu bringen, sich bei fremden Rechnern anzumelden
pref("browser.taskbar.lists.frequent.enabled", false); // Rechtsklick auf das Symbol unten zeigt keine besuchten Seiten
