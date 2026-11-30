"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  src: string;
  revealed?: boolean;
  openedAt?: string | null;
  pausedAt?: string | null;
  /** Called when the host taps Play (before audio starts). Should arm the round clock. */
  onPlayRequest?: () => void | Promise<void>;
  className?: string;
};

export function MixRevealAudio({
  src,
  revealed = false,
  openedAt,
  pausedAt = null,
  onPlayRequest,
  className = "",
}: Props) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    audio.playbackRate = 1;
    setPlaying(false);
    setError("");
  }, [src]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || revealed) return;
    if (pausedAt) {
      audio.pause();
      return;
    }
    if (playing && openedAt) {
      audio.playbackRate = 1;
      void audio.play().catch(() => {
        setError("Could not play — check the host volume / browser autoplay");
        setPlaying(false);
      });
    }
  }, [pausedAt, revealed, playing, openedAt]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  async function handlePlay() {
    const audio = audioRef.current;
    if (!audio) return;
    setError("");
    try {
      if (onPlayRequest) await onPlayRequest();
      audio.playbackRate = 1;
      await audio.play();
      setPlaying(true);
    } catch {
      setError("Could not play — check the host volume / browser autoplay");
      setPlaying(false);
    }
  }

  async function handleReplay() {
    const audio = audioRef.current;
    if (!audio) return;
    setError("");
    try {
      audio.playbackRate = 1;
      audio.currentTime = 0;
      await audio.play();
      setPlaying(true);
    } catch {
      setError("Could not play");
      setPlaying(false);
    }
  }

  return (
    <div
      className={`flex flex-col items-center justify-center rounded-2xl border border-line bg-ink-2/70 px-6 py-8 ${className}`}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="auto"
        onEnded={() => setPlaying(false)}
      />
      <div className="text-xs font-bold uppercase tracking-[0.18em] text-amber">
        {revealed ? "Full mix" : playing ? "Building…" : "Mix Reveal"}
      </div>
      <p className="mt-2 text-center text-sm text-muted">
        {revealed
          ? "Replay the mix from the top"
          : pausedAt
            ? "Paused"
            : playing
              ? "Listening…"
              : onPlayRequest
                ? "Tap play to start the mix and the timer"
                : openedAt
                  ? "Tap play to listen on this screen"
                  : "Waiting for the host to play"}
      </p>
      <button
        type="button"
        className="btn mt-5 px-10 uppercase tracking-wide"
        disabled={!!pausedAt || (!revealed && !openedAt && !onPlayRequest)}
        onClick={() => void (revealed ? handleReplay() : handlePlay())}
      >
        {revealed
          ? "Replay"
          : pausedAt
            ? "Paused"
            : playing
              ? "Playing…"
              : "Play mix"}
      </button>
      {error && <p className="mt-3 text-sm text-bad">{error}</p>}
    </div>
  );
}
