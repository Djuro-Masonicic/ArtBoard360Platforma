"use client";
import { useState } from "react";

export function AdminArtistAvatar({ src }: { src?: string | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  return <img alt="" className="h-14 w-14 shrink-0 rounded-full bg-[#eceef3] object-cover" loading="lazy"
    src={src && failed !== src ? src : "/placeholder-artist.svg"} onError={() => setFailed(src ?? null)}/>;
}
