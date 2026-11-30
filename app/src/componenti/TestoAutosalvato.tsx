import { useEffect, useRef, useState } from "preact/hooks";
import { aggiornaPosto } from "../archivio";
import type { Posto } from "../tipi";

const ATTESA_SALVATAGGIO = 600;

interface Props {
  postoId: string;
  campo: "commento" | "nota";
  iniziale: string;
  etichetta: string;
  placeholder: string;
  classe?: string;
  righe?: number;
  onSalvato: (p: Posto) => void;
}

/** Testo che si salva da solo mentre si scrive; non si perde nemmeno uscendo col tasto indietro. */
export function TestoAutosalvato({ postoId, campo, iniziale, etichetta, placeholder, classe, righe = 6, onSalvato }: Props) {
  const [testo, setTesto] = useState(iniziale);
  const [stato, setStato] = useState<"" | "modificato" | "salvato">("");
  const timer = useRef<number>();
  const inSospeso = useRef<string | null>(null);
  const id = `testo-${campo}`;

  const salva = async (t: string) => {
    window.clearTimeout(timer.current);
    inSospeso.current = null;
    onSalvato(await aggiornaPosto(postoId, { [campo]: t }));
    setStato("salvato");
  };

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      if (inSospeso.current !== null) void aggiornaPosto(postoId, { [campo]: inSospeso.current }).then(onSalvato);
    },
    [postoId],
  );

  return (
    <section class={`commento ${classe ?? ""}`}>
      <div class="commento-testa">
        <label for={id}>{etichetta}</label>
        <span class="stato-salvataggio" aria-live="polite">
          {stato === "salvato" ? "Salvato" : ""}
        </span>
      </div>
      <textarea
        id={id}
        class="cartoncino"
        rows={righe}
        value={testo}
        placeholder={placeholder}
        onInput={(e) => {
          const t = e.currentTarget.value;
          setTesto(t);
          setStato("modificato");
          inSospeso.current = t;
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => void salva(t), ATTESA_SALVATAGGIO);
        }}
        onBlur={() => inSospeso.current !== null && void salva(inSospeso.current)}
      />
    </section>
  );
}
