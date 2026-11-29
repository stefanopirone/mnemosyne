import { useEffect, useState } from "preact/hooks";
import { leggiFoto } from "../archivio";

/** URL temporaneo per mostrare un Blob, liberato quando il componente sparisce. */
export function useUrlBlob(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return setUrl(undefined);
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

export function useFoto(id: string | undefined, grande = false): string | undefined {
  const [blob, setBlob] = useState<Blob>();
  useEffect(() => {
    let vivo = true;
    if (!id) return setBlob(undefined);
    leggiFoto(id).then((f) => vivo && setBlob(grande ? f?.immagine : f?.miniatura));
    return () => {
      vivo = false;
    };
  }, [id, grande]);
  return useUrlBlob(blob);
}

export function Miniatura({ id, classe, alt = "" }: { id: string | undefined; classe?: string; alt?: string }) {
  const url = useFoto(id);
  if (!id) return null;
  return url ? <img class={classe} src={url} alt={alt} /> : <div class={`${classe ?? ""} vuota`} />;
}
