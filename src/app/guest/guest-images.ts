import { useEffect, useState } from "react";

export const ART_FILE = "guest-scene.png";

// Keep PNGs outside the small localStorage quota used by the text of older drafts.
async function imageStore<T>(guestId: string, mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("vibeclassroom_guest_images:" + guestId, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("png");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("png", mode);
      const request = op(tx.objectStore("png"));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error || request.error);
    });
  } finally { db.close(); }
}

export function saveGuestImage(guestId: string, id: string, url: string) {
  return imageStore(guestId, "readwrite", store => store.put(url, id));
}

export function clearGuestImages(guestId: string) {
  return imageStore(guestId, "readwrite", store => store.clear());
}

export function pngDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function useGuestImage(guestId: string, id: string | undefined, temporary?: string) {
  const [result, setResult] = useState({ id: "", url: "", failed: false });
  useEffect(() => {
    if (!id || temporary) return;
    let active = true;
    imageStore(guestId, "readonly", store => store.get(id)).then(value => {
      const url = typeof value === "string" && value.startsWith("data:image/png;base64,") ? value : "";
      if (active) setResult({ id, url, failed: !url });
    }).catch(() => { if (active) setResult({ id, url: "", failed: true }); });
    return () => { active = false; };
  }, [guestId, id, temporary]);
  if (temporary) return { url: temporary, failed: false };
  return id && result.id === id ? result : { url: "", failed: false };
}
