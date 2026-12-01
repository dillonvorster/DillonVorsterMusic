import { useState } from "react";
export default function Media({ url, af }: { url: string; af: boolean }) {
  const [play, set] = useState(false);
  let src = "";
  try {
    const u = new URL(url);
    if (
      ["www.youtube.com", "youtube.com"].includes(u.hostname) &&
      /^[\w-]{11}$/.test(u.searchParams.get("v") || "")
    )
      src = "https://www.youtube-nocookie.com/embed/" + u.searchParams.get("v");
    if (
      ["iono.fm", "www.iono.fm"].includes(u.hostname) &&
      /^\/e\/\d+\/?$/.test(u.pathname)
    )
      src = "https://iframe.iono.fm/e/" + u.pathname.split("/")[2];
  } catch {}
  if (!src) return null;
  return (
    <div className="player">
      {play ? (
        <iframe
          src={src}
          loading="lazy"
          title={af ? "Mediaspeler" : "Media player"}
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <button onClick={() => set(true)}>
          {af ? "Laai mediaspeler" : "Load media player"}
        </button>
      )}
    </div>
  );
}
