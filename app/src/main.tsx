import "@fontsource-variable/literata";
import { render } from "preact";
import { App } from "./app";
import "./stile.css";

render(<App />, document.getElementById("app")!);

// App installabile e apribile senza campo (solo sul sito pubblicato, non in sviluppo né dentro Capacitor).
const nativa = Boolean((window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());
if (import.meta.env.PROD && !nativa && "serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => void navigator.serviceWorker.register("./sw.js").catch(() => undefined));
}
