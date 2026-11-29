const DATA = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", year: "numeric" });

/** "2026-11-28" → "28 novembre 2026" */
export function formattaData(iso: string | undefined): string | undefined {
  if (!iso) return undefined;
  const [a, m, g] = iso.slice(0, 10).split("-").map(Number);
  if (!a || !m || !g) return undefined;
  return DATA.format(new Date(a, m - 1, g));
}

export function oggi(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Dall'indirizzo completo tiene la località.
 * "Via dell'Esempio, 12, 40124 Bologna BO, Italia" → "Bologna"
 */
export function localita(indirizzo: string | undefined): string | undefined {
  if (!indirizzo) return undefined;
  const cap = indirizzo.match(/\b\d{5}\s+([^,\d]+?)(?:\s+[A-Z]{2})?\s*(?:,|$)/);
  if (cap?.[1]) return cap[1].trim();
  const parti = indirizzo.split(",").map((s) => s.trim()).filter(Boolean);
  if (parti.length >= 3) return parti[parti.length - 2];
  return parti[parti.length - 1];
}
