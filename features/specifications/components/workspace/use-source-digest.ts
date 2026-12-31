import { useEffect, useState } from "react";

/** 領域を指定した時点の原本と同じかを確かめるための SHA-256。 */
export function useSourceDigest(source: string | undefined) {
  const [basis, setBasis] = useState<{ source: string; digest: string }>();
  useEffect(() => {
    if (source === undefined) return;
    let active = true;
    void crypto.subtle
      .digest("SHA-256", new TextEncoder().encode(source))
      .then((value) => {
        if (active)
          setBasis({
            source,
            digest: Array.from(new Uint8Array(value), (byte) =>
              byte.toString(16).padStart(2, "0"),
            ).join(""),
          });
      });
    return () => {
      active = false;
    };
  }, [source]);
  return basis?.source === source ? basis?.digest : undefined;
}
