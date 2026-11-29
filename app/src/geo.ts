import type { Punto } from "./tipi";

export interface Posizione extends Punto {
  /** Raggio di incertezza in metri. */
  accuratezza: number;
}

export class ErrorePosizione extends Error {}

export function posizione(): Promise<Posizione> {
  return new Promise((ok, ko) => {
    if (!navigator.geolocation) return ko(new ErrorePosizione("Questo telefono non dà la posizione."));
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude, accuratezza: p.coords.accuracy }),
      (e) =>
        ko(
          new ErrorePosizione(
            e.code === e.PERMISSION_DENIED
              ? "Serve il permesso di posizione: attivalo nelle impostazioni del telefono."
              : "Non riesco a capire dove sei. Riprova all'aperto o cerca per nome.",
          ),
        ),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 30_000 },
    );
  });
}

export function distanzaM(a: Punto, b: Punto): number {
  const R = 6_371_000;
  const rad = (x: number) => (x * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

export function formattaDistanza(m: number): string {
  if (m < 1000) return `${Math.max(1, Math.round(m / 5) * 5)} m`;
  if (m < 10_000) return `${(m / 1000).toFixed(1).replace(".", ",")} km`;
  return `${Math.round(m / 1000)} km`;
}

/** Raggio di ricerca per "Sono qui": al chiuso il GPS sbaglia di decine di metri. */
export function raggioPer(accuratezza: number): number {
  return Math.round(Math.min(500, Math.max(80, accuratezza * 1.5)));
}
