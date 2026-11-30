import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "preact/hooks";
import type { Posto, Punto } from "../tipi";

const TILES = (import.meta.env.VITE_TILES_URL as string | undefined) || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ITALIA: L.LatLngTuple = [42.5, 12.5];

/** Mappa dei posti: un pallino del colore della categoria, tocco → scheda. */
export function Mappa({ posti, qui, onApri }: { posti: Posto[]; qui?: Punto; onApri: (id: string) => void }) {
  const contenitore = useRef<HTMLDivElement>(null);
  const mappa = useRef<L.Map>();
  const livello = useRef<L.LayerGroup>();

  useEffect(() => {
    if (!contenitore.current) return;
    const m = L.map(contenitore.current, { zoomControl: false, attributionControl: true }).setView(ITALIA, 5);
    L.tileLayer(TILES, { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(m);
    L.control.zoom({ position: "bottomright" }).addTo(m);
    mappa.current = m;
    livello.current = L.layerGroup().addTo(m);
    return () => m.remove();
  }, []);

  useEffect(() => {
    const m = mappa.current;
    const g = livello.current;
    if (!m || !g) return;
    g.clearLayers();
    const punti: L.LatLngTuple[] = [];
    for (const p of posti) {
      if (p.lat === undefined || p.lng === undefined) continue;
      punti.push([p.lat, p.lng]);
      const icona = L.divIcon({ className: "pin", html: `<span data-cat="${p.categoria}"${p.stato === "desiderato" ? " data-desiderato" : ""}></span>`, iconSize: [22, 22], iconAnchor: [11, 11] });
      L.marker([p.lat, p.lng], { icon: icona, title: p.nome, keyboard: true })
        .on("click", () => onApri(p.id))
        .bindTooltip(p.nome, { direction: "top", offset: [0, -10] })
        .addTo(g);
    }
    if (qui) {
      L.circleMarker([qui.lat, qui.lng], { radius: 7, color: "#fff", weight: 3, fillColor: "#1D2730", fillOpacity: 1 }).addTo(g);
      punti.push([qui.lat, qui.lng]);
    }
    if (punti.length === 1) m.setView(punti[0]!, 15);
    else if (punti.length > 1) m.fitBounds(L.latLngBounds(punti), { padding: [40, 40], maxZoom: 16 });
  }, [posti, qui, onApri]);

  return <div class="mappa" ref={contenitore} role="application" aria-label="Mappa dei posti" />;
}
