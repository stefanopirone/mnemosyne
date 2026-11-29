import { nomeCategoria, type Categoria } from "../tipi";

/** La linguetta colorata degli schedari: dice a colpo d'occhio di che posto si tratta. */
export function Linguetta({ categoria, testo }: { categoria: Categoria; testo?: string }) {
  return (
    <span class="linguetta" data-cat={categoria}>
      {testo ?? nomeCategoria(categoria)}
    </span>
  );
}

export function Stelle({ voto, dim = 14 }: { voto?: number; dim?: number }) {
  if (!voto) return null;
  return (
    <span class="stelle-piccole" aria-label={`${voto} su 5`} style={{ fontSize: `${dim}px` }}>
      {"★".repeat(voto)}
      <span class="spente">{"★".repeat(5 - voto)}</span>
    </span>
  );
}
