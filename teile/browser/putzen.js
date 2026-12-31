// Läuft kurz in einem Prozess, in den gerade niemand hineinsieht: Speicher freigeben, den er nicht mehr braucht.
Services.obs.notifyObservers(null, "memory-pressure", "heap-minimize");
