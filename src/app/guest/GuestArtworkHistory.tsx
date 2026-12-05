import { useEffect, useRef, useState } from "react";
import { useGuestImage } from "./guest-images";
import type { Artwork } from "./guest-draft";

function Thumbnail({ guestId, art, number, active, disabled, temporary, onSelect }: {
  guestId: string; art: Artwork; number: number; active: boolean; disabled: boolean; temporary?: string; onSelect: (id: string) => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const [nearby, setNearby] = useState(false);
  useEffect(() => {
    if (!button.current || !window.IntersectionObserver) { setNearby(true); return; }
    const observer = new IntersectionObserver(([entry]) => setNearby(entry.isIntersecting), { rootMargin: "100px" });
    observer.observe(button.current);
    return () => observer.disconnect();
  }, []);
  return (
    <button ref={button} type="button" aria-label={`选择画面 ${number}`} aria-pressed={active} title={art.prompt} disabled={disabled}
      onClick={() => onSelect(art.id)} className={`flex-shrink-0 w-20 h-14 rounded-lg border-2 overflow-hidden transition ${active ? "border-purple-500 ring-2 ring-purple-300" : "border-gray-200 hover:border-purple-300"}`}>
      {nearby ? <ThumbnailImage guestId={guestId} id={art.id} number={number} temporary={temporary} /> : <span className="text-xs">{number}</span>}
    </button>
  );
}

function ThumbnailImage({ guestId, id, number, temporary }: { guestId: string; id: string; number: number; temporary?: string }) {
  const { url, failed } = useGuestImage(guestId, id, temporary);
  return url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <span className="text-xs">{failed ? "无法读取" : number}</span>;
}

export default function GuestArtworkHistory({ guestId, artwork, selectedArt, temporaryImages, disabled, onSelect }: {
  guestId: string; artwork: Artwork[]; selectedArt?: string; temporaryImages: Record<string, string>; disabled: boolean; onSelect: (id: string) => void;
}) {
  return <>{artwork.map((art, i) => <Thumbnail key={art.id} guestId={guestId} art={art} number={i + 1} active={art.id === selectedArt}
    temporary={temporaryImages[art.id]} disabled={disabled} onSelect={onSelect} />)}</>;
}
