import { useEffect, useSyncExternalStore } from "react";
import { decode } from "@/domain/share/codec";
import { usePreview } from "@/stores/preview";

const subscribe = (changed: () => void) => {
  addEventListener("hashchange", changed);
  return () => removeEventListener("hashchange", changed);
};
const current = () => location.hash.slice(1);

/** Takes the link away once something else is open, so that a reload does not bring it back. */
export const leaveLink = () => {
  if (!location.hash) return;
  history.replaceState(null, "", location.pathname + location.search);
  dispatchEvent(new HashChangeEvent("hashchange"));
};

/** Opens what the link holds, as made by the tfpreview command. True while there is something in it. */
export function useLink(): boolean {
  const encoded = useSyncExternalStore(subscribe, current, () => "");
  useEffect(() => {
    if (!encoded) return;
    let left = false;
    decode(encoded).then(
      (shared) => !left && usePreview.getState().show({ ...shared, sample: false }),
      (e: Error) => !left && usePreview.getState().set({ error: e.message, importing: true }),
    );
    return () => {
      left = true;
    };
  }, [encoded]);
  return !!encoded;
}
