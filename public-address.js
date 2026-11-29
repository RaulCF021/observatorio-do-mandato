// Preserva a pesquisa e o fragmento que identifica a ficha compartilhada.
if (location.hostname === "observatorio-do-mandato.stripypansy2.chatgpt.site") {
  const destination = new URL(location.href);
  destination.host = "observatorio.almalab.dev";
  destination.protocol = "https:";
  location.replace(destination.href);
}
