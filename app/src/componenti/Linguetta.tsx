import { nomeCategoria, type Categoria } from "../tipi";
import { Icona, type NomeIcona } from "./Icona";

/** La linguetta colorata degli schedari: dice a colpo d'occhio di che posto si tratta. */
export function Linguetta({ categoria, testo }: { categoria: Categoria; testo?: string }) {
  return (
    <span class="linguetta" data-cat={categoria}>
      {testo ?? nomeCategoria(categoria)}
    </span>
  );
}

/** Il voto ha la forma del posto: posate dove si mangia, letto dove si dorme, stella per il resto (il cuore è dei preferiti). */
export const ICONA_VOTO: Record<Categoria, NomeIcona> = { cibo: "posate", dormire: "letto", da_fare: "stella", altro: "stella" };

export function VotoIcone({ categoria, voto, dim = 16 }: { categoria: Categoria; voto?: number; dim?: number }) {
  if (!voto) return null;
  return (
    <span class="voto-icone" data-cat={categoria} role="img" aria-label={`Voto ${voto} su 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} class={n <= voto ? "piena" : "vuota"}>
          <Icona nome={ICONA_VOTO[categoria]} soloPieno dim={dim} />
        </span>
      ))}
    </span>
  );
}

export function VotoScelta({ categoria, voto, onCambia }: { categoria: Categoria; voto?: number; onCambia: (v: number | undefined) => void }) {
  return (
    <div class="voto-scelta" data-cat={categoria} role="radiogroup" aria-label="Voto">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          role="radio"
          aria-checked={voto === n}
          aria-label={`${n} su 5`}
          class={voto !== undefined && n <= voto ? "piena" : "vuota"}
          onClick={() => onCambia(voto === n ? undefined : n)}
        >
          <Icona nome={ICONA_VOTO[categoria]} soloPieno dim={28} />
        </button>
      ))}
    </div>
  );
}
