"use client";

import { useEffect, useRef, useState } from "react";
import { youtubeId, type TrainingVideo } from "@/lib/training";
import { useT } from "@/app/I18n";

/**
 * A training video that has to be WATCHED (her ask, 30 Nov: "the questions
 * will only show up if the video is watched completely"). It plays normally,
 * but jumping ahead of the furthest point reached puts it back there, the
 * speed stays at 1×, and it only counts once it has played to the end.
 *
 * Two kinds: a video file (an MP4 in storage) through the phone's own player,
 * or a YouTube video through YouTube's player, watched over the same way.
 * The database also refuses answers handed in sooner than the videos' running
 * time, so a page trick alone doesn't get past it.
 */
export function GatedVideo({ video, done, onDone }: { video: TrainingVideo; done: boolean; onDone: () => void }) {
  const { t } = useT();
  const [warn, setWarn] = useState(false);
  const flash = () => { setWarn(true); setTimeout(() => setWarn(false), 2500); };
  return (
    <div className={`fld-trvideo${done ? " done" : ""}`}>
      {video.kind === "youtube"
        ? <YouTubeGate url={video.url} onDone={onDone} onSkip={flash} />
        : <FileGate url={video.url} onDone={onDone} onSkip={flash} />}
      {warn && <p className="fld-alert fld-trvideo-msg">{t.trNoSkip}</p>}
      {done && <p className="fld-ok fld-trvideo-msg">{t.trWatched}</p>}
    </div>
  );
}

function FileGate({ url, onDone, onSkip }: { url: string; onDone: () => void; onSkip: () => void }) {
  const max = useRef(0);
  const { t } = useT();
  const [failed, setFailed] = useState(false);
  return (
    <>
      <video
        className="fld-trvideo-el" src={url} controls playsInline preload="metadata"
        controlsList="nodownload noplaybackrate" disablePictureInPicture
        onTimeUpdate={(e) => { const v = e.currentTarget; if (!v.seeking && v.currentTime <= max.current + 1.5) max.current = Math.max(max.current, v.currentTime); }}
        onSeeking={(e) => { const v = e.currentTarget; if (v.currentTime > max.current + 1) { v.currentTime = max.current; onSkip(); } }}
        onRateChange={(e) => { if (e.currentTarget.playbackRate !== 1) e.currentTarget.playbackRate = 1; }}
        onEnded={(e) => { const v = e.currentTarget; if (max.current >= (v.duration || 0) - 2) onDone(); else { v.currentTime = max.current; onSkip(); } }}
        onError={() => setFailed(true)}
      />
      {failed && <p className="fld-alert">{t.trVideoFailed}</p>}
    </>
  );
}

// YouTube's player script, loaded once for the page.
let ytReady: Promise<any> | null = null;
function loadYouTube(): Promise<any> {
  if (ytReady) return ytReady;
  ytReady = new Promise((resolve) => {
    const w = window as any;
    if (w.YT?.Player) return resolve(w.YT);
    const prev = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => { prev?.(); resolve(w.YT); };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(s);
  });
  return ytReady;
}

function YouTubeGate({ url, onDone, onSkip }: { url: string; onDone: () => void; onSkip: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const { t } = useT();
  const [failed, setFailed] = useState(false);
  const id = youtubeId(url);
  useEffect(() => {
    if (!id) { setFailed(true); return; }
    let player: any; let timer: ReturnType<typeof setInterval> | null = null; let dead = false; let max = 0;
    loadYouTube().then((YT) => {
      if (dead || !host.current) return;
      const el = document.createElement("div");
      host.current.appendChild(el);
      player = new YT.Player(el, {
        videoId: id, host: "https://www.youtube-nocookie.com", width: "100%", height: "100%",
        playerVars: { rel: 0, playsinline: 1, modestbranding: 1, disablekb: 1, fs: 1 },
        events: {
          onError: () => setFailed(true),
          onPlaybackRateChange: () => { if (player.getPlaybackRate() !== 1) player.setPlaybackRate(1); },
          onStateChange: (e: any) => {
            if (e.data === YT.PlayerState.ENDED) {
              if (max >= (player.getDuration() || 0) - 3) onDone();
              else { player.seekTo(max, true); onSkip(); }
            }
          },
        },
      });
      timer = setInterval(() => {
        if (!player?.getCurrentTime) return;
        const now = player.getCurrentTime();
        if (now > max + 2.5) { player.seekTo(max, true); onSkip(); }
        else max = Math.max(max, now);
      }, 500);
    }).catch(() => setFailed(true));
    return () => { dead = true; if (timer) clearInterval(timer); try { player?.destroy(); } catch {} };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return (
    <>
      <div className="fld-trvideo-yt" ref={host} />
      {failed && <p className="fld-alert">{t.trVideoFailed}</p>}
    </>
  );
}
