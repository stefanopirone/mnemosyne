const PERCORSI = {
  qui: "M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  piu: "M12 5v14 M5 12h14",
  indietro: "M15 5l-7 7 7 7",
  lista: "M8 6h12 M8 12h12 M8 18h12 M4 6h.01 M4 12h.01 M4 18h.01",
  mappa: "M9 4 3 6.5v13L9 17l6 2.5 6-2.5V4l-6 2.5L9 4Z M9 4v13 M15 6.5v13",
  foto: "M4 8h3l1.5-2h7L17 8h3v11H4V8Z M12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z",
  cerca: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z M20 20l-4-4",
  telefono: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2",
  esterno: "M14 4h6v6 M20 4l-9 9 M18 14v6H4V6h6",
  cestino: "M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13",
  chiudi: "M6 6l12 12 M18 6 6 18",
  avanti: "M9 5l7 7-7 7",
  stella: "M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8L12 3.5Z",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  posate: "M5.5 2v6.5a2.5 2.5 0 0 0 2 2.45V22h2V10.95a2.5 2.5 0 0 0 2-2.45V2H10v6H9V2H8v6H7V2z M18.5 2c-2.5 1-4 4-4 8v3.5H17V22h1.5z",
  letto: "M2 19V6h2v8h7V9h7.5a3.5 3.5 0 0 1 3.5 3.5V19h-2v-2.5H4V19z M7.5 13a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5z",
  cuore: "M12 21s-6.9-4.3-9.2-8.6C1.2 9.4 2.9 5 6.8 5c2.2 0 3.6 1.2 4.4 2.5.2.3.4.3.6 0C12.6 6.2 14 5 16.2 5c3.9 0 5.6 4.4 4 7.4C18.9 16.7 12 21 12 21z",
} as const;

export type NomeIcona = keyof typeof PERCORSI;

export function Icona({ nome, piena = false, soloPieno = false, dim = 20 }: { nome: NomeIcona; piena?: boolean; soloPieno?: boolean; dim?: number }) {
  return (
    <svg
      width={dim}
      height={dim}
      viewBox="0 0 24 24"
      fill={piena || soloPieno ? "currentColor" : "none"}
      stroke={soloPieno ? "none" : "currentColor"}
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d={PERCORSI[nome]} />
    </svg>
  );
}
