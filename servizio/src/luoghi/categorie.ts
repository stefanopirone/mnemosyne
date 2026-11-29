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

export function etichettaOsm(tag: Record<string, string | undefined>): string | undefined {
  const t = tag.amenity ?? tag.shop ?? tag.tourism;
  return t ? ETICHETTE_OSM[t] : undefined;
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
