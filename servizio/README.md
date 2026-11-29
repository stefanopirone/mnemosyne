# Cassetto — servizio

Tre chiamate, nessuna AI. Restituiscono candidati: l'utente sceglie quello giusto.

```http
POST /vicino  { "lat": 44.4938, "lng": 11.3426, "raggio": 120 }     "Sono qui": posti nel raggio, ordinati per distanza
POST /cerca   { "testo": "Trattoria da Gianni Bologna" }
POST /link    { "url": "https://maps.app.goo.gl/..." }               Maps, ricerca Google, TripAdvisor, Booking, TheFork, sito
GET  /salute
Authorization: Bearer <CASSETTO_TOKEN>
```

Risposta: `{ "candidati": [{ "id", "nome", "indirizzo", "lat", "lng", "categoria", "tipo", "mapsUrl", "distanzaM", "fonte" }], "letto"?: {...}, "note": [] }`

- Con `GOOGLE_PLACES_API_KEY`: Places API (New), Nearby Search e Text Search. Se Google rifiuta la lista dei tipi, si riprova senza filtro. Se fallisce del tutto, si ripiega su OpenStreetMap.
- Senza chiave: Nominatim e Overpass (OpenStreetMap).
- `/link` non apre TripAdvisor, Booking e TheFork (bloccano i programmi): il nome è nell'URL. Apre solo i siti delle strutture, per i dati schema.org.

```bash
npm install
cp .env.example .env
npm test        # 29 test, nessuna chiamata di rete
npm run dev     # http://localhost:8787
npx wrangler deploy
```
