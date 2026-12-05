# Cassetto

I posti che vivete: dove avete mangiato, dormito, cosa avete visto. Con foto, commento e voto, sulla mappa.

**Sul telefono:** https://stefanopirone.github.io/mnemosyne/ → in Chrome (Android) menu ⋮ → "Aggiungi a schermata Home"; su iPhone, in Safari, Condividi → "Aggiungi alla schermata Home".

```
app/        l'app (Preact + Vite). Gira nel browser del telefono; si può impacchettare con Capacitor
servizio/   logica per trovare i posti. Gira dentro l'app (OpenStreetMap) o come servizio con Google Places
.github/    a ogni push su main: test, build e pubblicazione su GitHub Pages
```

## Come si usa

- **Sono qui**: al tavolo, un tocco. L'app prende la posizione, propone i locali nel raggio di qualche decina di metri ordinati per distanza, tu scegli. La data della visita è già oggi.
- **Aggiungi → Nome o link**, per un posto già visitato. Va bene il nome ("Trattoria da Gianni Bologna") oppure un link:
  - Google Maps, con il pin preciso (i link brevi `maps.app.goo.gl` solo passando dal servizio);
  - TripAdvisor, Booking, TheFork: nome (e su TripAdvisor città e tipo) presi dall'URL, senza leggere la pagina;
    se con quel nome il posto sulla mappa non c'è (locale nuovo, o registrato con un altro nome), l'app cerca nella città i locali con parole del nome in comune e propone comunque il posto com'è nel link, senza punto sulla mappa ("Apri in Maps" lo cerca per nome);
  - il sito della struttura, passando dal servizio: nome e indirizzo dai dati strutturati (schema.org) o dal titolo.
- **La scheda**: foto a carosello (anche HEIC, ridotte a ~300 KB l'una), voto, data, il commento su un cartoncino a righe che si salva da solo mentre scrivi.
- **Il menu** (per i posti dove si mangia): una foto, un PDF o un link (anche a un PDF, come quelli dei menu con QR code). Le voci vengono lette e salvate nella scheda, quindi restano anche se il menu online cambia. Accanto a ogni piatto "−", il numero di porzioni (si può anche scrivere) e "+"; in cima compare la "comanda" con le porzioni e la somma dei prezzi, e nell'elenco "Avete preso … ×3". Le voci si correggono a mano.
- **Da provare**: i posti dove volete andare (visti in un post, letti in un articolo, consigliati). Si aggiungono con nome o link; un link che non si legge (un post) resta come fonte. Scheda ridotta: perché ci volete andare, dove l'avete visto, "Ci siamo stati". Toccando "Sono qui" in un posto che era da provare, passa da solo tra quelli vissuti con la data di oggi. Sulla mappa hanno il segnaposto vuoto.
- **Voto** con l'icona del posto: posate dove si mangia, letto dove si dorme, stella per il resto.
- **Cuore** per i preferiti, in basso a destra su ogni scheda della lista: si tocca e si ritocca senza aprire il posto. C'è anche nella scheda, e il filtro "Preferiti" mostra solo quelli.
- **Airbnb e Booking**: per i posti dove siete stati dal link si prendono le date del soggiorno (arrivo e partenza, modificabili nella scheda); per quelli da provare no, perché sono solo le date della ricerca. Booking dà anche il nome; Airbnb non ha API pubbliche e la pagina dal telefono non si legge: l'app ne chiede l'anteprima a [Microlink](https://microlink.io) (il link passa da lì; 50 richieste al giorno senza chiave) e ricava nome dell'annuncio, zona, tipo, stanze e voto. Nome e zona si confermano prima di salvare (o si scrivono, se l'anteprima non arriva); il posto va sulla mappa nella zona, perché l'indirizzo esatto Airbnb lo dà solo a chi prenota.
- **Da Google Maps**: "Condividi" su un luogo e poi Cassetto (se il browser lo mette tra le app di condivisione), oppure copia il testo e incollalo in "Nome o link". Il link breve dal telefono non si apre, ma nome e indirizzo nel testo sì: il posto finisce all'indirizzo, e "Apri in Maps" usa il link di Maps.
- **Tipo e cucina**: dai dati di OpenStreetMap, quando ci sono ("Ristorante giapponese, sushi", "Pizzeria"), insieme a telefono e sito (pulsanti "Chiama" e "Sito"). Nella scheda il tipo si scrive o corregge a mano, accanto alla categoria; entra nella ricerca e nella linguetta della lista.
- **Indirizzo a mano**: nella scheda "Scrivi l'indirizzo" (o "Correggi l'indirizzo"); l'app lo cerca su OpenStreetMap, aggiunge da sola la città se già nota e, se lo trova, mette il posto sulla mappa. Se non lo trova lo salva com'è scritto.
- **Dove sta**: in lista città in evidenza e via accanto; anche gli indirizzi salvati in precedenza da OpenStreetMap vengono ripuliti.
- **Ricerca** in tutto il cassetto, vissuti e da provare insieme, divisi in due gruppi: senza badare ad accenti e maiuscole, tutte le parole devono esserci ("tortellini bologna"), trova nomi, città, commenti, note e piatti del menu. Filtri per categoria e città, ordine per recenti, più vicini o voto; anche sulla mappa.

Tutto è salvato **sul telefono** (IndexedDB): l'app si apre e funziona anche senza campo; servono rete solo "Sono qui", la ricerca e la mappa. Ogni posto ha un id e una data di modifica, quindi è già pronto per sincronizzare i due telefoni in un secondo momento.

## Come trova i posti

- **Senza server (così è pubblicata ora)**: la logica di `servizio/` gira nel browser e interroga OpenStreetMap (Overpass per "Sono qui", Nominatim per i nomi). Gratis, nessuna chiave. Limiti: i link brevi di Maps (`maps.app.goo.gl`) e i siti delle strutture non si possono leggere dal browser; l'app chiede il nome e salva comunque il link nella scheda.
- **Con il servizio**: imposta `VITE_SERVIZIO_URL` e l'app passa da lì. Con `GOOGLE_PLACES_API_KEY` i nomi dei locali sono più completi e i link brevi funzionano.

## Provarla sul computer

```bash
cd app && npm install && npm run dev       # OpenStreetMap diretto, come la versione pubblicata
npm run demo                               # posti inventati, nessuna rete
```

In modalità dimostrativa i posti proposti sono inventati; foto, commenti e archivio sono veri.

## Con i posti veri

```bash
cd servizio && npm install
cp .env.example .env          # GOOGLE_PLACES_API_KEY consigliata; senza, si usa OpenStreetMap
npm test && npm run dev       # http://localhost:8787

cd ../app && VITE_SERVIZIO_URL=/api npm run dev    # l'app usa il servizio locale tramite il proxy /api
```

Senza chiave Google il servizio usa OpenStreetMap (Nominatim per i nomi, Overpass per "Sono qui"): gratuito, ma meno completo sui locali.

## Sul telefono (Capacitor)

```bash
cd servizio && npx wrangler deploy                 # dopo: npx wrangler secret put GOOGLE_PLACES_API_KEY / CASSETTO_TOKEN
cd ../app && cp .env.example .env                  # VITE_SERVIZIO_URL = indirizzo del worker, VITE_CASSETTO_TOKEN = stesso token
npm run build
npx cap add ios && npx cap add android             # una volta sola (iOS richiede un Mac con Xcode)
npx cap sync && npx cap open ios                   # oppure: npx cap open android
```

Permessi da aggiungere dopo `cap add`:

- **iOS** (`ios/App/App/Info.plist`): `NSLocationWhenInUseUsageDescription` ("Per proporti i posti dove sei"), `NSCameraUsageDescription` e `NSPhotoLibraryUsageDescription` ("Per aggiungere foto ai posti").
- **Android** (`android/app/src/main/AndroidManifest.xml`): `ACCESS_FINE_LOCATION` e `ACCESS_COARSE_LOCATION`.

Il tasto indietro di Android funziona già: la navigazione usa la history.

## Note

- **Lettura del menu**: dalle foto con Tesseract (OCR in italiano) direttamente sul telefono; al primo uso scarica circa 6 MB, poi resta in cache e funziona anche offline. Dai PDF (link o file) con pdf.js: testo preso dalle pagine, colonne riconosciute, OCR per le pagine fatte di immagini; le pagine restano salvate come foto del menu. Dai siti: dati schema.org se ci sono, altrimenti le righe con un prezzo. Se un sito o un PDF non si lascia scaricare dal telefono, l'app suggerisce screenshot o download e "Foto o PDF". Le regole di lettura sono in `servizio/src/menu.ts`.
- **Importare le voci**: nella sezione menu, "Importa" accetta un file o testo incollato. Formato consigliato (lo prepara Claude in chat dal PDF o dalle foto del menu):
  ```json
  { "cassetto": "menu", "locale": "Nome del locale", "voci": [
    { "sezione": "Primi", "nome": "Tortellini in brodo", "descrizione": "di cappone", "prezzo": "14" } ] }
  ```
  Va bene anche il solo elenco `[ … ]` o testo semplice. Se il menu ha già delle voci si può sostituirle o aggiungere; le spunte restano sui piatti con lo stesso nome.
- **Prima pubblicazione**: in Settings → Pages del repository, Source = "GitHub Actions". Poi ogni push su main aggiorna l'app.
- **Mappa**: usa le tile di OpenStreetMap, che vanno bene per un uso personale leggero. Se le vedete bloccate dentro l'app, imposta `VITE_TILES_URL` con un fornitore che dà una chiave gratuita.
- **Costi Google**: "Sono qui" e ogni ricerca sono una chiamata a Places. La field mask chiede solo i campi necessari (niente sito web, orari o recensioni), che sono quelli che costano di più.
- **Prossimi passi possibili**: sincronizzazione tra i due telefoni, esportazione di backup, archivio su SQLite e file nativi con i plugin Capacitor (più robusto di IndexedDB quando il telefono è pieno).
