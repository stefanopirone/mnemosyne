import type { Categoria, Punto } from "../tipi.js";

/** Tipi di Google Places (primaryType) → categoria del Cassetto. */
export function categoriaDaTipoGoogle(tipo: string | undefined): Categoria {
  if (!tipo) return "altro";
  if (/ski|amusement|theme_park|water_park/.test(tipo)) return "da_fare";
  if (/lodging|hotel|motel|hostel|bed_and_breakfast|guest_house|campground|camping|farmstay|inn$|cottage|guest_room|resort|chalet/.test(tipo)) {
    return "dormire";
  }
  if (/restaurant|cafe|coffee|^bar$|_bar$|bakery|ice_cream|pizza|pub|food|meal|dessert|confectioner|winery|wine|brewery|deli|bistro|diner|tea_house|juice|chocolate|pastry|steak_house|trattoria/.test(tipo)) {
    return "cibo";
  }
  if (/tourist|attraction|museum|park|beach|gallery|zoo|aquarium|landmark|monument|church|castle|hiking|spa|night_club|theater|theatre|marina|viewpoint|historical|cultural|garden|winery_tour|stadium|concert|bowling|plaza|observation/.test(tipo)) {
    return "da_fare";
  }
  return "altro";
}

/** Da un tipo scritto a parole ("Ristorante giapponese", "B&B", "Museo") o dal nome del posto. */
export function categoriaDaTesto(testo: string | undefined): Categoria | undefined {
  if (!testo) return undefined;
  if (/\b(hotel|albergo|b&b|bed and breakfast|ostello|hostel|agriturismo|residence|locanda|affittacamere|resort|camping|campeggio|rifugio)\b/i.test(testo)) return "dormire";
  if (/\b(ristorante|pizzeria|trattoria|osteria|hostaria|bar|caff[eè]|pub|bistrot|enoteca|gelateria|pasticceria|panetteria|forno|braceria|sushi|steakhouse|birreria|izakaya|ramen|kebab|paninoteca|piadineria|cantina)\b/i.test(testo)) return "cibo";
  if (/\b(museo|parco|galleria|teatro|spiaggia|castello|chiesa|basilica|terme|zoo|acquario)\b/i.test(testo)) return "da_fare";
  return undefined;
}

/** Tag di OpenStreetMap → categoria del Cassetto. */
export function categoriaDaTagOsm(tag: Record<string, string | undefined>): Categoria {
  const amenity = tag.amenity ?? "";
  const tourism = tag.tourism ?? "";
  const shop = tag.shop ?? "";
  if (/^(restaurant|cafe|bar|pub|fast_food|ice_cream|biergarten|food_court)$/.test(amenity)) return "cibo";
  if (/^(bakery|pastry|confectionery|wine|deli|ice_cream|chocolate)$/.test(shop)) return "cibo";
  if (/^(hotel|guest_house|hostel|motel|apartment|chalet|camp_site|alpine_hut|caravan_site)$/.test(tourism)) return "dormire";
  if (/^(attraction|museum|gallery|viewpoint|zoo|theme_park|aquarium|artwork)$/.test(tourism)) return "da_fare";
  if (tag.leisure || tag.historic) return "da_fare";
  return "altro";
}

const ETICHETTE_OSM: Record<string, string> = {
  restaurant: "Ristorante", cafe: "Bar", bar: "Bar", pub: "Pub", fast_food: "Fast food", ice_cream: "Gelateria",
  biergarten: "Birreria", food_court: "Area ristoro", bakery: "Forno", pastry: "Pasticceria", confectionery: "Dolciumi",
  wine: "Enoteca", deli: "Gastronomia", hotel: "Hotel", guest_house: "B&B", hostel: "Ostello", motel: "Motel",
  apartment: "Appartamento", chalet: "Chalet", camp_site: "Campeggio", alpine_hut: "Rifugio", attraction: "Attrazione",
  museum: "Museo", gallery: "Galleria", viewpoint: "Punto panoramico", zoo: "Zoo", theme_park: "Parco divertimenti",
  aquarium: "Acquario",
};

/** Cucine di OpenStreetMap: aggettivi [maschile, femminile] da accordare con il tipo di locale. */
const CUCINE_AGGETTIVI: Record<string, [string, string]> = {
  italian: ["italiano", "italiana"], regional: ["tipico", "tipica"], japanese: ["giapponese", "giapponese"], chinese: ["cinese", "cinese"],
  indian: ["indiano", "indiana"], thai: ["thailandese", "thailandese"], korean: ["coreano", "coreana"], vietnamese: ["vietnamita", "vietnamita"],
  mexican: ["messicano", "messicana"], greek: ["greco", "greca"], spanish: ["spagnolo", "spagnola"], french: ["francese", "francese"],
  turkish: ["turco", "turca"], lebanese: ["libanese", "libanese"], american: ["americano", "americana"], peruvian: ["peruviano", "peruviana"],
  ethiopian: ["etiope", "etiope"], moroccan: ["marocchino", "marocchina"], middle_eastern: ["mediorientale", "mediorientale"],
  asian: ["asiatico", "asiatica"], mediterranean: ["mediterraneo", "mediterranea"], international: ["internazionale", "internazionale"],
  vegan: ["vegano", "vegana"], vegetarian: ["vegetariano", "vegetariana"], georgian: ["georgiano", "georgiana"], brazilian: ["brasiliano", "brasiliana"],
  argentinian: ["argentino", "argentina"], german: ["tedesco", "tedesca"], hawaiian: ["hawaiano", "hawaiana"], roman: ["romano", "romana"],
};
/** Cucine che sono piatti: si accodano ("Ristorante giapponese, sushi, ramen"). */
const CUCINE_PIATTI: Record<string, string> = {
  pizza: "pizza", sushi: "sushi", ramen: "ramen", seafood: "pesce", fish: "pesce", burger: "hamburger", kebab: "kebab", steak_house: "carne",
  grill: "griglia", barbecue: "barbecue", sandwich: "panini", pasta: "pasta", noodle: "noodle", piadina: "piadina", crepe: "crêpe",
  tapas: "tapas", chicken: "pollo", fish_and_chips: "fish and chips", poke: "poke", dim_sum: "dim sum", bagel: "bagel", donut: "ciambelle",
  cake: "torte", coffee_shop: "caffetteria", tea: "tè", bubble_tea: "bubble tea", gelato: "gelato", ice_cream: "gelato", arrosticini: "arrosticini",
};

/** "Ristorante", e con il tag cuisine "Ristorante giapponese, sushi". */
export function etichettaOsm(tag: Record<string, string | undefined>): string | undefined {
  const t = tag.amenity ?? tag.shop ?? tag.tourism;
  let base = t ? ETICHETTE_OSM[t] : undefined;
  if (!base) return undefined;
  const cucine = (tag.cuisine ?? "").toLowerCase().split(/[;,]/).map((c) => c.trim()).filter(Boolean);
  let piatti = [...new Set(cucine.map((c) => CUCINE_PIATTI[c]).filter((x): x is string => Boolean(x)))];
  if (base === "Ristorante" && piatti[0] === "pizza") {
    base = "Pizzeria";
    piatti = piatti.slice(1);
  }
  const femminile = /a$/.test(base);
  const aggettivo = cucine.map((c) => CUCINE_AGGETTIVI[c]).find(Boolean)?.[femminile ? 1 : 0];
  return [aggettivo ? `${base} ${aggettivo}` : base, ...piatti.slice(0, 2)].join(", ");
}

/** Telefono e sito dai tag di OpenStreetMap (phone, website o contact:*). */
export function contattiOsm(tag: Record<string, string | undefined>): { telefono?: string; sito?: string } {
  const telefono = (tag.phone ?? tag["contact:phone"])?.split(";")[0]?.trim();
  let sito = (tag.website ?? tag["contact:website"])?.split(";")[0]?.trim();
  if (sito && !/^https?:\/\//i.test(sito)) sito = `https://${sito}`;
  return { ...(telefono ? { telefono } : {}), ...(sito ? { sito } : {}) };
}

/** Distanza in metri (formula dell'emisenoverso: precisa a pochi metri a queste scale). */
export function distanzaM(a: Punto, b: Punto): number {
  const R = 6_371_000;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}
