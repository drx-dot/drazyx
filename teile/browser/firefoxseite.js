/* Einstellungsseite von Firefox (about:preferences): nur zeigen, was es in Drazyx auch gibt.
 * Läuft gleich nach Mozillas preferences.js, bevor die Seite daraus etwas baut. */
{
  const { about, sync, moreFromMozilla } = CONFIG_PANES;
  if (about) about.groupIds = ["updates"];
  if (sync) sync.groupIds = ["defaultBrowserSync", "importBrowserData"];
  if (moreFromMozilla) moreFromMozilla.visible = () => false;
}
