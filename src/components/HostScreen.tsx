"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import { BrandProvider } from "@/components/BrandProvider";
import { CountdownTimer } from "@/components/CountdownTimer";
import { JoinQr } from "@/components/JoinQr";
import { MixRevealAudio } from "@/components/MixRevealAudio";
import { ReverseRevealAudio } from "@/components/ReverseRevealAudio";
import { SpeedRevealAudio } from "@/components/SpeedRevealAudio";
import { ZoomRevealImage } from "@/components/ZoomRevealImage";
import { PictureFinishImage } from "@/components/PictureFinishImage";
import { SilhouetteImage } from "@/components/SilhouetteImage";
import { TextReveal } from "@/components/TextReveal";
import { useClockOffset } from "@/hooks/useClockOffset";
import { useQuestionCountdown } from "@/hooks/useQuestionCountdown";
import { betweenHeadline } from "@/lib/between-copy";
import type { BrandConfig } from "@/lib/branding";
import { clearHostToken, readHostToken, storeHostToken } from "@/lib/host-token";
import { getSocket } from "@/lib/socket-client";
import { joinWinnerNames, questionBonusLabel } from "@/lib/scoring";
import type { GamePublicState, GameType, LeaderboardEntry } from "@/lib/types";
import { GAME_TYPE_LABEL } from "@/lib/types";

const medal = {
  0: {
    bar: "bg-gradient-to-b from-[#ffe08a] via-[#f0a820] to-[#c8860a]",
    ring: "border-[#f0a820] shadow-[0_0_24px_rgba(240,168,32,0.45)]",
    text: "text-amber",
    chip: "bg-amber text-ink",
  },
  1: {
    bar: "bg-gradient-to-b from-[#e8eef6] via-[#a8b4c4] to-[#6d7a8c]",
    ring: "border-[#c5cdd8] shadow-[0_0_18px_rgba(197,205,216,0.35)]",
    text: "text-silver",
    chip: "bg-silver text-ink",
  },
  2: {
    bar: "bg-gradient-to-b from-[#e0a07a] via-[#c47a4a] to-[#8f5533]",
    ring: "border-[#c47a4a] shadow-[0_0_18px_rgba(196,122,74,0.35)]",
    text: "text-bronze",
    chip: "bg-bronze text-ink",
  },
} as const;

function BonusChip({ bonus }: { bonus?: string | null }) {
  const label = questionBonusLabel(
    bonus === "DOUBLE" || bonus === "LIGHTNING" ? bonus : null
  );
  if (!label) return null;
  return (
    <span className="rounded-full border border-amber/50 bg-amber/15 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-amber">
      {label}
    </span>
  );
}

function HotStreakNote({
  streak,
  className = "mt-4",
}: {
  streak: { name: string; count: number } | null;
  className?: string;
}) {
  if (!streak) return null;
  return (
    <p
      className={`${className} text-sm font-bold uppercase tracking-[0.14em] text-amber`}
    >
      {streak.name} is on a {streak.count}-in-a-row streak
    </p>
  );
}

function Podium({ podium }: { podium: LeaderboardEntry[] }) {
  const order = [
    { placeIndex: 1, height: "h-36 md:h-44" },
    { placeIndex: 0, height: "h-48 md:h-60" },
    { placeIndex: 2, height: "h-28 md:h-36" },
  ] as const;

  return (
    <div className="mx-auto grid w-full max-w-xl grid-cols-3 items-end gap-3 md:gap-5">
      {order.map(({ placeIndex, height }) => {
        const row = podium[placeIndex];
        const place = placeIndex + 1;
        const style = medal[placeIndex];
        const initial = row?.name?.trim()?.charAt(0)?.toUpperCase() || "";
        return (
          <div key={place} className="flex min-w-0 flex-col items-center">
            <div
              className={`flex h-14 w-14 items-center justify-center rounded-full border-2 bg-ink-2 text-xl font-extrabold md:h-16 md:w-16 md:text-2xl ${style.ring} ${style.text}`}
            >
              {initial || "·"}
            </div>
            <div className="mt-3 w-full truncate text-center display text-lg text-chalk md:text-2xl">
              {row?.name || "—"}
            </div>
            <div className={`mt-1 text-sm font-semibold tabular-nums md:text-base ${style.text}`}>
              {row ? row.totalScore.toLocaleString() : ""}
            </div>
            <div
              className={`relative mt-4 flex w-full items-end justify-center rounded-t-2xl ${style.bar} ${height}`}
              style={{
                boxShadow:
                  "inset 0 2px 0 rgba(255,255,255,0.25), 0 12px 28px rgba(0,0,0,0.35)",
              }}
            >
              <span className="display pb-4 text-5xl text-ink md:text-6xl">{place}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function StandingsList({
  rows,
  showDeltas,
  title = "In the lead",
  onRemove,
}: {
  rows: LeaderboardEntry[];
  showDeltas?: boolean;
  title?: string;
  onRemove?: (row: LeaderboardEntry) => void;
}) {
  return (
    <>
      <div className="flex items-center gap-2">
        <span className="text-amber" aria-hidden>
          ★
        </span>
        <h2 className="display text-xl uppercase tracking-[0.12em] text-amber md:text-2xl">
          {title}
        </h2>
      </div>
      <ol className="mt-5 space-y-2">
        {rows.length === 0 && <li className="text-muted">No scores yet</li>}
        {rows.map((row, i) => {
          const style = i < 3 ? medal[i as 0 | 1 | 2] : null;
          return (
            <li
              key={row.playerId}
              className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 ${
                i === 0
                  ? "border-amber/50 bg-amber/10"
                  : "border-line bg-ink-2/40"
              }`}
            >
              <span className="flex min-w-0 items-center gap-3">
                <span
                  className={`display w-6 shrink-0 text-xl ${
                    style ? style.text : "text-muted"
                  }`}
                >
                  {i + 1}
                </span>
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 bg-ink text-sm font-bold ${
                    style ? style.ring.split(" ")[0] + " " + style.text : "border-line text-chalk"
                  }`}
                >
                  {row.name.charAt(0).toUpperCase()}
                </span>
                <span className="truncate font-semibold uppercase tracking-wide text-chalk">
                  {row.name}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="flex flex-col items-end leading-tight">
                  <span
                    className={`font-bold tabular-nums ${i === 0 ? "text-amber" : "text-chalk"}`}
                  >
                    {row.totalScore.toLocaleString()}
                  </span>
                  {showDeltas && row.lastPoints != null && (
                    <span className="text-xs font-semibold text-amber">
                      +{row.lastPoints}
                    </span>
                  )}
                </span>
                {onRemove && (
                  <button
                    type="button"
                    className="text-xs font-semibold text-muted hover:text-bad"
                    onClick={() => onRemove(row)}
                    aria-label={`Remove ${row.name}`}
                  >
                    Remove
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function HostQuestionImage({
  gameType,
  src,
  startZoom,
  openedAt,
  timeLimitSec,
  revealed,
  clockOffsetMs,
  pausedAt,
  className,
}: {
  gameType: GameType;
  src: string;
  startZoom?: number;
  openedAt?: string | null;
  timeLimitSec?: number | null;
  revealed?: boolean;
  clockOffsetMs?: number;
  pausedAt?: string | null;
  className?: string;
}) {
  if (gameType === "SILHOUETTE") {
    return (
      <SilhouetteImage
        src={src}
        startZoom={startZoom}
        openedAt={openedAt}
        timeLimitSec={timeLimitSec}
        revealed={revealed}
        clockOffsetMs={clockOffsetMs}
        pausedAt={pausedAt}
        className={className}
        alt=""
      />
    );
  }
  if (gameType === "PICTURE_FINISH") {
    return (
      <PictureFinishImage
        src={src}
        startZoom={startZoom}
        openedAt={openedAt}
        timeLimitSec={timeLimitSec}
        revealed={revealed}
        clockOffsetMs={clockOffsetMs}
        pausedAt={pausedAt}
        className={className}
        alt=""
      />
    );
  }
  return (
    <ZoomRevealImage
      src={src}
      startZoom={startZoom}
      openedAt={openedAt}
      timeLimitSec={timeLimitSec}
      revealed={revealed}
      clockOffsetMs={clockOffsetMs}
      pausedAt={pausedAt}
      className={className}
      alt=""
    />
  );
}

function ControlsLink({ code, token }: { code: string; token: string }) {
  if (!token) return null;
  return (
    <a
      href={`/remote/${encodeURIComponent(code)}?token=${encodeURIComponent(token)}`}
      target="_blank"
      rel="noreferrer"
      className="text-xs font-bold uppercase tracking-[0.16em] text-muted hover:text-amber"
    >
      Phone controls
    </a>
  );
}

function HostButton({
  children,
  onClick,
  tone = "primary",
}: {
  children: string;
  onClick: () => void;
  tone?: "primary" | "ghost";
}) {
  return (
    <button
      type="button"
      className={`btn uppercase tracking-wide ${tone === "primary" ? "btn-primary" : "btn-ghost"}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function HostNightControls({
  state,
  code,
  token,
  onAction,
}: {
  state: GamePublicState;
  code: string;
  token: string;
  onAction: (event: string, payload?: unknown) => void;
}) {
  const phase = state.phase;
  const clockRunning = phase === "question" && !!state.questionOpenedAt;
  const last = state.questionIndex + 1 >= state.questionTotal;
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      {state.status === "DRAFT" && (
        <HostButton onClick={() => onAction("host:start")}>Open lobby</HostButton>
      )}
      {(phase === "lobby" || phase === "between") && state.status !== "DRAFT" && (
        <HostButton onClick={() => onAction("host:openQuestion")}>
          {`Start question ${state.questionIndex + 1}`}
        </HostButton>
      )}
      {phase === "question" && (
        <HostButton onClick={() => onAction("host:lock")}>Lock now</HostButton>
      )}
      {clockRunning && (
        <>
          <HostButton
            tone="ghost"
            onClick={() =>
              onAction(state.questionPausedAt ? "host:resume" : "host:pause")
            }
          >
            {state.questionPausedAt ? "Resume" : "Pause"}
          </HostButton>
          <HostButton tone="ghost" onClick={() => onAction("host:extend")}>
            Add 10 seconds
          </HostButton>
        </>
      )}
      {phase === "reveal" && (
        <HostButton onClick={() => onAction("host:next")}>
          {last ? "Show winner" : "Continue"}
        </HostButton>
      )}
      {phase === "finished" && (
        <HostButton
          onClick={() => {
            if (
              confirm(
                "Play again? This clears players and scores, keeps the questions, and issues a new join code."
              )
            ) {
              onAction("host:reset");
            }
          }}
        >
          Play again
        </HostButton>
      )}
      <ControlsLink code={code} token={token} />
    </div>
  );
}

export function HostScreen({
  code,
  variant,
}: {
  code: string;
  variant: "host" | "watch";
}) {
  const isHost = variant === "host";
  const router = useRouter();
  const search = useSearchParams();
  const [hostToken] = useState(() => {
    if (!isHost) return "";
    const fromQuery = search.get("token")?.trim() || "";
    if (fromQuery) {
      storeHostToken(code, fromQuery);
      return fromQuery;
    }
    return readHostToken(code);
  });
  const [state, setState] = useState<GamePublicState | null>(null);
  const [brand, setBrand] = useState<BrandConfig | null>(null);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);
  const [qrUrl, setQrUrl] = useState("");
  const [manualJoinUrl, setManualJoinUrl] = useState("");
  const [watchUrl, setWatchUrl] = useState("");
  const [puzzleFrame, setPuzzleFrame] = useState<{
    questionId: string;
    text: string;
  } | null>(null);

  const liveCode = (state?.code || code).toUpperCase();

  useEffect(() => {
    // Drop ?token= from the address bar so it isn’t leaked via Referer / history / screenshots
    if (isHost && search.get("token")) {
      router.replace(`/host/${encodeURIComponent(code)}`, { scroll: false });
    }
  }, [code, isHost, router, search]);

  useEffect(() => {
    const base = (
      process.env.NEXT_PUBLIC_PUBLIC_URL || window.location.origin
    ).replace(/\/$/, "");
    setQrUrl(`${base}/join?code=${encodeURIComponent(liveCode)}`);
    setManualJoinUrl(`${base}/join`);
    setWatchUrl(`${base}/watch/${encodeURIComponent(liveCode)}`);
  }, [liveCode]);

  const clockOffsetMs = useClockOffset(state?.serverNow);
  const remaining = useQuestionCountdown(
    state?.questionOpenedAt,
    state?.timeLimitSec,
    state?.phase === "question",
    clockOffsetMs,
    state?.questionPausedAt,
    state?.questionExtraMs ?? 0
  );

  useEffect(() => {
    if (state?.brand) setBrand(state.brand);
  }, [state?.brand]);

  useEffect(() => {
    if (isHost && !hostToken) {
      setError("Missing host token. Open this page from Admin.");
      return;
    }
    const socket = getSocket();

    const onConnect = () => {
      setConnected(true);
      if (isHost) {
        socket.emit(
          "host:join",
          { code, hostToken },
          (res: { ok?: boolean; message?: string; state?: GamePublicState }) => {
            if (!res?.ok) {
              setError(res?.message || "Could not join as host");
              setState(null);
            } else {
              setError("");
              if (res.state) setState(res.state);
            }
          }
        );
        return;
      }
      socket.emit(
        "watch:join",
        { code },
        (res: { ok?: boolean; message?: string; state?: GamePublicState }) => {
          if (!res?.ok) {
            setError(res?.message || "Could not join as spectator");
            setState(null);
          } else {
            setError("");
            if (res.state) setState(res.state);
          }
        }
      );
    };

    const onReset = (payload: { code: string; hostToken?: string }) => {
      setError("");
      if (isHost && payload.hostToken && payload.code) {
        clearHostToken(code);
        storeHostToken(payload.code, payload.hostToken);
        router.replace(`/host/${encodeURIComponent(payload.code)}`);
        return;
      }
      if (payload.code) {
        if (isHost) {
          setError(
            "This game was reset. Open Host screen again from Admin to continue."
          );
          return;
        }
        router.replace(`/watch/${encodeURIComponent(payload.code)}`);
      }
    };

    const onState = (next: GamePublicState) => {
      setState(next);
      setPuzzleFrame(null);
    };
    const onFrame = (frame: { questionId: string; text: string }) => {
      if (!isHost) setPuzzleFrame(frame);
    };

    socket.on("connect", onConnect);
    socket.on("game:state", onState);
    socket.on("puzzle:frame", onFrame);
    socket.on("game:reset", onReset);
    socket.on("error", (p: { message: string }) => setError(p.message));
    if (socket.connected) onConnect();
    else socket.connect();

    return () => {
      socket.off("connect", onConnect);
      socket.off("game:state", onState);
      socket.off("puzzle:frame", onFrame);
      socket.off("game:reset", onReset);
    };
  }, [code, hostToken, isHost, router]);

  const top = useMemo(() => state?.leaderboard.slice(0, 10) || [], [state]);
  const roundTop = useMemo(
    () => state?.endedRound?.leaderboard.slice(0, 10) || [],
    [state]
  );
  const podium = useMemo(() => state?.leaderboard.slice(0, 3) || [], [state]);
  const roster = useMemo(() => state?.roster || [], [state]);

  const correctPct = useMemo(() => {
    if (!state) return 0;
    const denom = state.teamMode ? state.teamCount : state.playerCount;
    if (!denom) return 0;
    const n = state.leaderboard.filter((r) => (r.lastPoints ?? 0) > 0).length;
    return Math.round((100 * n) / denom);
  }, [state]);

  function hostEmit(event: string, payload?: unknown) {
    const socket = getSocket();
    const done = (res: { ok?: boolean; message?: string }) => {
      if (res && res.ok === false) setError(res.message || "Action failed");
      else setError("");
    };
    if (payload === undefined) socket.emit(event, done);
    else socket.emit(event, payload, done);
  }

  function startClock(): Promise<void> {
    const socket = getSocket();
    return new Promise((resolve, reject) => {
      socket.emit(
        "host:startClock",
        (res: {
          ok?: boolean;
          message?: string;
          openedAt?: string;
        }) => {
          if (res && res.ok === false) {
            const message = res.message || "Could not start timer";
            setError(message);
            reject(new Error(message));
            return;
          }
          if (res?.openedAt) {
            setState((prev) =>
              prev
                ? {
                    ...prev,
                    questionOpenedAt: res.openedAt!,
                  }
                : prev
            );
          }
          resolve();
        }
      );
    });
  }

  if (!state) {
    return (
      <BrandProvider brand={brand}>
        <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-5 py-6">
          <BrandMark href={null} badgeLast size="lg" />
          {error ? (
            <p className="mt-6 rounded-xl border border-bad/40 bg-bad/10 px-4 py-3 text-sm text-bad">
              {error}
            </p>
          ) : (
            <p className="mt-10 text-muted">Waiting for connection…</p>
          )}
        </main>
      </BrandProvider>
    );
  }

  // ── QUESTION (big-screen layout) ──
  if (state.phase === "question" && state.question) {
    const hasImage = !!state.question.imageUrl;
    const hasAudio = !!state.question.audioUrl;
    const hasText = !!state.question.revealText;
    const snapshot = !isHost && !!state.question.revealSnapshot;
    const puzzleText =
      snapshot && puzzleFrame?.questionId === state.question.id
        ? puzzleFrame.text
        : state.question.revealText!;
    const hasMedia = hasImage || hasAudio || hasText;
    const timerSec =
      remaining ??
      (hasAudio && !state.questionOpenedAt ? state.timeLimitSec : remaining);
    return (
      <BrandProvider brand={brand}>
        <main className="mx-auto flex h-dvh w-full max-w-5xl flex-col overflow-hidden px-5 py-4 md:py-6">
          <header className="flex shrink-0 items-start justify-between gap-4">
            <BrandMark href={null} badgeLast size="lg" />
            <div className="text-right">
              <div className="text-xs font-bold uppercase tracking-[0.18em] text-chalk">
                Join code
              </div>
              <div className="display text-2xl tracking-[0.14em] text-amber md:text-3xl">
                {liveCode}
              </div>
            </div>
          </header>

          <div
            className={`mt-3 grid shrink-0 items-center gap-3 border-y border-line/60 md:grid-cols-3 ${
              hasMedia ? "py-2 md:py-2.5" : "py-3 md:py-4"
            }`}
          >
            <div className="flex flex-wrap items-center justify-center gap-2 text-sm md:justify-start">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber text-sm font-extrabold text-ink">
                ?
              </span>
              <span className="font-semibold text-chalk">
                {state.round
                  ? `${state.round.title} · ${state.round.questionInRound + 1}/${state.round.questionsInRound}`
                  : `Question ${state.questionIndex + 1} / ${state.questionTotal}`}
              </span>
              <BonusChip bonus={state.question.bonus} />
            </div>
            <CountdownTimer
              remainingSec={timerSec}
              totalSec={
                state.timeLimitSec == null
                  ? null
                  : state.timeLimitSec + Math.round(state.questionExtraMs / 1000)
              }
              paused={!!state.questionPausedAt}
              size={hasMedia ? "md" : "lg"}
            />
            <div className="flex items-center justify-center gap-2 text-sm md:justify-end">
              <span className="text-amber" aria-hidden>
                ●●
              </span>
              <span className="font-semibold text-chalk">
                {state.teamMode
                  ? `${state.answerCount} / ${state.teamCount} teams`
                  : `${state.answerCount} / ${state.playerCount} answered`}
              </span>
            </div>
          </div>

          <div
            className={`flex min-h-0 flex-1 flex-col ${
              hasMedia ? "justify-center" : ""
            }`}
          >
            <h2
              className={`display mx-auto max-w-4xl shrink-0 text-center leading-tight ${
                hasMedia
                  ? "text-xl md:text-3xl"
                  : "mt-4 text-2xl md:mt-6 md:text-4xl"
              }`}
            >
              {state.question.prompt}
            </h2>

            {hasText && (
              <TextReveal
                text={puzzleText}
                mode={state.gameType === "FINISH_LINE" ? "line" : "unscramble"}
                seed={state.question.id}
                openedAt={state.questionOpenedAt}
                timeLimitSec={state.timeLimitSec}
                clockOffsetMs={clockOffsetMs}
                pausedAt={state.questionPausedAt}
                literal={snapshot}
                className="mx-auto mt-4 max-w-4xl"
              />
            )}

            {hasImage && (
              <HostQuestionImage
                gameType={state.gameType}
                src={state.question.imageUrl!}
                startZoom={state.question.startZoom}
                openedAt={state.questionOpenedAt}
                timeLimitSec={state.timeLimitSec}
                clockOffsetMs={clockOffsetMs}
                pausedAt={state.questionPausedAt}
                className="mx-auto mt-3 aspect-square w-full max-w-[min(42vh,22rem)] shrink-0 rounded-2xl border border-line"
              />
            )}

            {hasAudio && state.gameType === "AUDIO_REVERSE" && (
              <ReverseRevealAudio
                src={state.question.audioUrl!}
                openedAt={state.questionOpenedAt}
                pausedAt={state.questionPausedAt}
                onPlayRequest={isHost ? startClock : undefined}
                className="mx-auto mt-4 w-full max-w-xl shrink-0"
              />
            )}

            {hasAudio && state.gameType === "MIX_REVEAL" && (
              <MixRevealAudio
                src={state.question.audioUrl!}
                openedAt={state.questionOpenedAt}
                pausedAt={state.questionPausedAt}
                onPlayRequest={isHost ? startClock : undefined}
                className="mx-auto mt-4 w-full max-w-xl shrink-0"
              />
            )}

            {hasAudio && state.gameType === "AUDIO_SPEED" && (
              <SpeedRevealAudio
                src={state.question.audioUrl!}
                startSpeed={state.question.startSpeed}
                openedAt={state.questionOpenedAt}
                timeLimitSec={state.timeLimitSec}
                clockOffsetMs={clockOffsetMs}
                pausedAt={state.questionPausedAt}
                onPlayRequest={isHost ? startClock : undefined}
                className="mx-auto mt-4 w-full max-w-xl shrink-0"
              />
            )}

            {(state.question.typed || state.question.closest || state.question.wager) && (
              <p className="mt-6 text-center text-lg font-semibold text-muted">
                {state.question.closest
                  ? "Enter a number on your phone. Closest wins."
                  : state.question.wager && state.question.typed
                    ? "Type an answer and wager points on your phone"
                    : state.question.wager
                      ? "Wager points on your phone"
                      : "Type your answer on your phone"}
              </p>
            )}
            {!state.question.typed && !state.question.closest && (
            <ol
              className={`mx-auto grid w-full max-w-4xl shrink-0 gap-3 md:grid-cols-2 ${
                hasMedia ? "mt-4" : "mt-8"
              }`}
            >
              {state.question.options.map((opt, i) => (
                <li
                  key={i}
                  className={`flex items-center gap-4 rounded-2xl border border-line bg-ink-2/70 px-5 ${
                    hasMedia
                      ? "py-3 text-lg md:text-xl"
                      : "py-5 text-xl md:text-2xl"
                  }`}
                >
                  <span className="choice-letter choice-letter-lg">
                    {String.fromCharCode(65 + i)}
                  </span>
                  <span className="font-semibold">{opt}</span>
                </li>
              ))}
            </ol>
            )}
          </div>

          {isHost && (
            <div className="flex shrink-0 justify-center py-3 md:py-4">
              <HostNightControls
                state={state}
                code={liveCode}
                token={hostToken}
                onAction={hostEmit}
              />
            </div>
          )}
        </main>
      </BrandProvider>
    );
  }

  // ── REVEAL (big-screen layout) ──
  if (state.phase === "reveal" && state.question) {
    const hasImage = !!state.question.imageUrl;
    const hasAudio = !!state.question.audioUrl;
    const hasText = !!state.question.revealText;
    return (
      <BrandProvider brand={brand}>
        <main className="mx-auto flex h-dvh w-full max-w-6xl flex-col overflow-hidden px-5 py-4 md:py-5">
          <header className="flex shrink-0 items-center justify-between gap-4">
            <BrandMark href={null} badgeLast size="lg" />
            <div className="text-center">
              <div className="text-amber">★★★</div>
              <h1 className="display text-3xl uppercase tracking-wide text-amber md:text-4xl">
                Results revealed!
              </h1>
            </div>
            <div className="w-28" />
          </header>

          <div className="mt-4 grid min-h-0 flex-1 gap-4 overflow-hidden lg:grid-cols-[1.35fr_1fr]">
            <section className="panel flex min-h-0 flex-col overflow-hidden rounded-2xl p-4 md:p-6">
              <div className="flex flex-wrap shrink-0 items-center gap-2 text-amber">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber text-xs font-extrabold text-ink">
                  ?
                </span>
                <span className="text-sm font-bold uppercase tracking-[0.16em]">
                  {state.round
                    ? `${state.round.title} · ${state.round.questionInRound + 1}/${state.round.questionsInRound}`
                    : `Question ${state.questionIndex + 1}`}
                </span>
                <BonusChip bonus={state.question.bonus} />
              </div>
              <h2 className="mt-3 shrink-0 text-lg font-semibold md:text-xl">
                {state.question.prompt}
              </h2>
              {hasText && (
                <TextReveal
                  text={state.question.revealText!}
                  mode={state.gameType === "FINISH_LINE" ? "line" : "unscramble"}
                  seed={state.question.id}
                  revealed
                  className="mt-3 max-w-3xl"
                />
              )}
              {hasImage && (
                <HostQuestionImage
                  gameType={state.gameType}
                  src={state.question.imageUrl!}
                  startZoom={state.question.startZoom}
                  revealed
                  className="mx-auto mt-3 aspect-square w-full max-w-[min(36vh,18rem)] shrink-0 rounded-xl border border-line"
                />
              )}
              {hasAudio && state.gameType === "AUDIO_REVERSE" && (
                <ReverseRevealAudio
                  src={state.question.audioUrl!}
                  revealed
                  className="mt-3 w-full shrink-0"
                />
              )}
              {hasAudio && state.gameType === "MIX_REVEAL" && (
                <MixRevealAudio
                  src={state.question.audioUrl!}
                  revealed
                  className="mt-3 w-full shrink-0"
                />
              )}
              {hasAudio && state.gameType === "AUDIO_SPEED" && (
                <SpeedRevealAudio
                  src={state.question.audioUrl!}
                  startSpeed={state.question.startSpeed}
                  revealed
                  className="mt-3 w-full shrink-0"
                />
              )}
              {state.question.typed || state.question.closest ? (
                <p className="display mt-4 text-center text-4xl text-chalk md:text-5xl">
                  {state.question.options[state.question.correctIndex ?? 0] ?? "—"}
                </p>
              ) : (
              <ol
                className={`mt-4 space-y-2 ${
                  hasImage || hasAudio || hasText
                    ? "shrink-0"
                    : "min-h-0 flex-1 overflow-y-auto"
                }`}
              >
                {state.question.options.map((opt, i) => {
                  const correct = state.question?.correctIndex === i;
                  const counts = state.question?.choiceCounts;
                  const count = counts?.[i] ?? 0;
                  const picked = counts?.reduce((sum, n) => sum + n, 0) ?? 0;
                  const share = picked > 0 ? Math.round((100 * count) / picked) : 0;
                  return (
                    <li
                      key={i}
                      className={`rounded-xl border px-4 py-2.5 ${
                        correct
                          ? "border-good bg-good/10"
                          : "border-line bg-ink-2/40"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${
                            correct
                              ? "bg-good text-ink"
                              : "border border-line text-muted"
                          }`}
                        >
                          {correct ? "✓" : String.fromCharCode(65 + i)}
                        </span>
                        <span className="flex-1 font-semibold">{opt}</span>
                        {counts && (
                          <span className="text-sm font-bold tabular-nums text-chalk">
                            {count}
                          </span>
                        )}
                        {correct && (
                          <span className="text-sm font-bold uppercase tracking-wide text-good">
                            Correct
                          </span>
                        )}
                      </div>
                      {counts && (
                        <div className="mt-2 ml-11 h-2 overflow-hidden rounded-full bg-ink">
                          <div
                            className={`h-full rounded-full ${correct ? "bg-good" : "bg-amber/80"}`}
                            style={{ width: `${share}%` }}
                          />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
              )}
              <p className="mt-3 shrink-0 text-sm font-semibold text-good">
                {correctPct}% of {state.teamMode ? "teams" : "players"} answered correctly
              </p>
            </section>

            <aside className="panel min-h-0 overflow-y-auto rounded-2xl p-4 md:p-6">
              <StandingsList
                rows={top}
                showDeltas
                title="In the lead"
                onRemove={undefined}
              />
              <p className="mt-4 text-xs font-bold uppercase tracking-[0.14em] text-amber">
                Points earned this round
              </p>
              <HotStreakNote streak={state.hotStreak} />
            </aside>
          </div>

          {isHost && (
            <div className="flex shrink-0 justify-center py-4">
              <HostNightControls
                state={state}
                code={liveCode}
                token={hostToken}
                onAction={hostEmit}
              />
            </div>
          )}
        </main>
      </BrandProvider>
    );
  }

  // ── BETWEEN (big-screen layout) ──
  if (state.phase === "between") {
    return (
      <BrandProvider brand={brand}>
        <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-5 py-6">
          <header className="flex flex-wrap items-start justify-between gap-4">
            <BrandMark href={null} badgeLast size="lg" />
            <div className="text-right">
              <div className="text-sm font-bold uppercase tracking-[0.16em] text-amber">
                {state.endedRound
                  ? state.endedRound.title
                  : state.round
                    ? state.round.title
                    : `Question ${state.questionIndex} of ${state.questionTotal}`}
              </div>
              <div className="mt-2 flex justify-end gap-1.5">
                {Array.from({ length: state.questionTotal }).map((_, i) => (
                  <span
                    key={i}
                    className={`h-2 w-2 rounded-full ${
                      i < state.questionIndex ? "bg-amber" : "bg-line"
                    }`}
                  />
                ))}
              </div>
            </div>
          </header>

          <div className="mt-8 grid flex-1 items-center gap-8 lg:grid-cols-[1.2fr_1fr]">
            <section className="flex flex-col items-center text-center">
              <h1 className="display text-5xl uppercase tracking-wide md:text-7xl">
                {betweenHeadline(
                  state.questionIndex,
                  state.questionTotal,
                  state.endedRound?.title
                )}
              </h1>
              <div className="mt-4 flex items-center gap-3 text-amber">
                <div className="h-px w-16 bg-amber" />
                <span>★</span>
                <div className="h-px w-16 bg-amber" />
              </div>
              <p className="mt-5 text-sm font-bold uppercase tracking-[0.2em] text-amber">
                Up next:
              </p>
              <p className="display mt-2 text-3xl md:text-4xl">
                {state.round
                  ? `${state.round.title} · question ${state.round.questionInRound + 1}`
                  : `Question ${state.questionIndex + 1} of ${state.questionTotal}`}
              </p>

              {state.leader && (
                <div className="mt-10 w-full max-w-md rounded-2xl border-2 border-amber/60 bg-amber/10 px-6 py-5 shadow-[0_0_40px_rgba(240,168,32,0.15)]">
                  <div className="flex items-center gap-4">
                    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-amber text-2xl text-ink">
                      ★
                    </span>
                    <div className="text-left">
                      <div className="display text-2xl uppercase tracking-wide">
                        {state.leader.name}
                      </div>
                      <div className="display text-3xl text-amber">
                        {state.leader.totalScore.toLocaleString()}{" "}
                        <span className="text-base">pts</span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.16em] text-muted">
                    <div className="h-px flex-1 bg-line" />
                    Current leader
                    <div className="h-px flex-1 bg-line" />
                  </div>
                </div>
              )}
              <HotStreakNote streak={state.hotStreak} className="mt-6" />

              {isHost && (
                <div className="mt-10">
                  <HostNightControls
                    state={state}
                    code={liveCode}
                    token={hostToken}
                    onAction={hostEmit}
                  />
                </div>
              )}
            </section>

            <aside className="panel rounded-2xl p-6">
              {state.endedRound ? (
                <>
                  <StandingsList
                    rows={roundTop}
                    title={`${state.endedRound.title} leaders`}
                    onRemove={undefined}
                  />
                  <p className="mt-6 text-[0.65rem] font-bold uppercase tracking-[0.14em] text-muted">
                    Points from this round only
                  </p>
                </>
              ) : (
                <>
                  <StandingsList
                    rows={top}
                    title="Leaderboard"
                    onRemove={undefined}
                  />
                  <p className="mt-6 text-[0.65rem] font-bold uppercase tracking-[0.14em] text-muted">
                    Points update after each question
                  </p>
                </>
              )}
            </aside>
          </div>
        </main>
      </BrandProvider>
    );
  }

  // ── FINISHED ──
  if (state.phase === "finished") {
    return (
      <BrandProvider brand={brand}>
        <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-5 py-6">
          <header className="flex items-center justify-between gap-4">
            <BrandMark href={null} badgeLast size="lg" />
            <span className="rounded-lg border border-line px-3 py-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
              {isHost ? "Host controls" : "Watching"}
            </span>
          </header>

          <div className="mt-6 flex flex-1 flex-col">
            <div className="text-center">
              <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-amber/50 bg-amber/15 text-amber">
                ★
              </div>
              <h1 className="display text-4xl uppercase tracking-wide md:text-6xl">
                {state.tiedWinners ? "It's a tie!" : "Game finished!"}
              </h1>
              {state.tiedWinners ? (
                <p className="mt-2 text-lg text-muted">
                  {joinWinnerNames(state.tiedWinners.map((w) => w.name))} share
                  first with{" "}
                  {state.tiedWinners[0].totalScore.toLocaleString()} pts
                </p>
              ) : (
                <p className="mt-2 text-lg text-muted">Great game, everyone!</p>
              )}
              <HotStreakNote streak={state.hotStreak} className="mt-3" />
              <p className="mt-2 text-sm text-muted">
                Night recap is saved in Admin → Past winners
              </p>
            </div>

            <div className="mt-8 grid flex-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
              <section className="panel flex flex-col justify-end rounded-2xl px-4 pb-0 pt-10 md:px-8">
                {podium.length === 0 ? (
                  <p className="pb-16 text-center text-muted">No players</p>
                ) : (
                  <Podium podium={podium} />
                )}
              </section>
              <aside className="panel rounded-2xl p-6">
                <StandingsList rows={top} title="Final standings" />
              </aside>
            </div>

            {isHost && (
              <div className="mt-8 flex flex-col items-center gap-3 pb-4">
                <HostNightControls
                  state={state}
                  code={liveCode}
                  token={hostToken}
                  onAction={hostEmit}
                />
                <Link
                  href="/admin?tab=games"
                  className="text-sm font-semibold uppercase tracking-[0.14em] text-muted transition hover:text-chalk"
                >
                  New game →
                </Link>
              </div>
            )}
          </div>
        </main>
      </BrandProvider>
    );
  }

  // ── LOBBY / DRAFT (big-screen layout) ──
  const amber = "var(--amber)";
  const line = "var(--line)";

  return (
    <BrandProvider brand={brand}>
      <main
        className="flex min-h-screen flex-col bg-ink text-chalk"
      >
        {error && (
          <p className="mx-8 mt-4 rounded-xl border border-bad/40 bg-bad/10 px-4 py-3 text-sm text-bad md:mx-12">
            {error}
          </p>
        )}

        <div className="mx-auto grid min-h-0 w-full max-w-[1500px] flex-1 grid-cols-1 px-6 py-6 md:px-10 md:py-8 lg:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)]">
          {/* LEFT column: title + QR / join */}
          <section
            className="flex min-h-0 flex-col lg:border-r lg:pr-10"
            style={{ borderColor: line }}
          >
            {/* —— ★ Title ★ ——  (stars sit next to the title, not mid-line) */}
            <div className="flex items-center justify-center gap-3 md:gap-4">
              <span
                className="h-px w-14 shrink-0 md:w-24"
                style={{ background: amber }}
                aria-hidden
              />
              <span className="text-sm leading-none md:text-base" style={{ color: amber }} aria-hidden>
                ★
              </span>
              <h1 className="display shrink-0 text-center text-[clamp(2.1rem,4.2vw,3.25rem)] font-extrabold tracking-tight text-chalk">
                {state.title}
              </h1>
              <span className="text-sm leading-none md:text-base" style={{ color: amber }} aria-hidden>
                ★
              </span>
              <span
                className="h-px w-14 shrink-0 md:w-24"
                style={{ background: amber }}
                aria-hidden
              />
            </div>
            {!state.mixedTypes && state.gameType !== "TRIVIA" && (
              <p
                className="mt-3 text-center text-xs font-bold uppercase tracking-[0.2em] md:text-sm"
                style={{ color: amber }}
              >
                {GAME_TYPE_LABEL[state.gameType]}
              </p>
            )}
            {state.rounds && state.rounds.length > 0 && (
              <p className="mt-3 text-center text-xs font-bold uppercase tracking-[0.18em] text-muted md:text-sm">
                {state.rounds.map((r) => r.title).join(" · ")}
              </p>
            )}

            <div className="flex min-h-0 flex-1 items-center py-8">
              <div className="flex w-full flex-col items-center gap-8 sm:flex-row sm:items-center sm:gap-10 lg:gap-12">
                <div className="shrink-0 overflow-hidden rounded-[6px] bg-white p-[14px]">
                  {qrUrl ? (
                    <JoinQr url={qrUrl} size={320} className="!rounded-none !p-0" />
                  ) : (
                    <div className="h-[320px] w-[320px] bg-white" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div
                    className="condensed text-[15px] font-bold uppercase tracking-[0.32em]"
                    style={{ color: amber }}
                  >
                    Join code
                  </div>
                  <div
                    className="condensed mt-0.5 font-bold uppercase leading-[0.9] tracking-[0.02em]"
                    style={{
                      color: amber,
                      fontSize: "clamp(4.5rem, 11vw, 7.75rem)",
                      textShadow: `0 0 40px ${amber}33`,
                    }}
                  >
                    {liveCode}
                  </div>
                  {!connected && (
                    <p className="mt-2 text-sm text-muted">
                      Connecting…
                    </p>
                  )}

                  {/* Active amber rule + caret between code and join URL */}
                  <div className="relative mt-8" aria-hidden>
                    <div
                      className="h-[3px] w-full rounded-full"
                      style={{
                        background: amber,
                        boxShadow: `0 0 14px ${amber}55`,
                      }}
                    />
                    <svg
                      viewBox="0 0 20 12"
                      className="absolute left-1/2 top-[1px] h-3 w-5 -translate-x-1/2"
                      fill={amber}
                    >
                      <path d="M0 0h20L10 12z" />
                    </svg>
                  </div>

                  <div className="pt-7">
                    <div className="condensed flex items-center gap-2.5 text-[15px] font-bold uppercase tracking-[0.24em] text-chalk">
                      <svg
                        viewBox="0 0 24 24"
                        className="h-5 w-5 shrink-0"
                        style={{ color: amber }}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.25"
                        aria-hidden
                      >
                        <circle cx="12" cy="12" r="9" />
                        <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
                      </svg>
                      Players join at
                    </div>
                    <p
                      className="mt-2.5 whitespace-nowrap font-mono text-[clamp(1.05rem,1.9vw,1.55rem)] font-semibold tracking-tight"
                      style={{ color: amber }}
                    >
                      {manualJoinUrl || "…/join"}
                    </p>
                    {state.allowLateJoin === false && (
                      <p className="mt-1 text-xs text-muted">
                        Late joins off
                      </p>
                    )}
                    {state.allowAnswerChange && (
                      <p className="mt-1 text-xs text-muted">
                        Players can change answers (speed from last tap)
                      </p>
                    )}
                    {isHost && watchUrl && (
                      <div className="pt-6">
                        <div className="condensed flex items-center gap-2.5 text-[15px] font-bold uppercase tracking-[0.24em] text-chalk">
                          Second TV
                        </div>
                        <p
                          className="mt-2.5 break-all font-mono text-[clamp(0.95rem,1.6vw,1.25rem)] font-semibold tracking-tight"
                          style={{ color: amber }}
                        >
                          {watchUrl}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* RIGHT column: status aligned with title */}
          <aside className="flex min-h-0 flex-col pt-8 lg:pl-10 lg:pt-0">
            <div className="flex items-center gap-3 lg:min-h-[2.85rem]">
              <span
                className="h-3 w-3 rounded-full"
                style={{
                  background: state.status === "DRAFT" ? "var(--muted)" : "#0f9f6e",
                }}
              />
              <span
                className="condensed text-[14px] font-semibold uppercase tracking-[0.2em]"
                style={{
                  color: state.status === "DRAFT" ? "var(--muted)" : "#0f9f6e",
                }}
              >
                {state.status === "DRAFT" ? "Draft" : "Lobby open"}
              </span>
            </div>

            <div className="mt-7 border-t pt-6" style={{ borderColor: line }}>
              <div className="condensed text-[15px] font-bold uppercase tracking-[0.22em] text-chalk">
                Players ready
              </div>
              <div className="condensed mt-1 text-[clamp(5.5rem,11vw,8rem)] font-bold leading-none tabular-nums text-chalk">
                {state.playerCount}
              </div>
            </div>

            <div
              className="mt-7 flex min-h-0 flex-1 flex-col border-t pt-5"
              style={{ borderColor: line }}
            >
              <div className="condensed text-[12px] font-semibold uppercase tracking-[0.22em] text-muted">
                Players
              </div>
              <ul className="mt-4 max-h-[42vh] space-y-3 overflow-y-auto">
                {roster.length === 0 && (
                  <li className="text-[15px] italic text-muted">
                    Waiting for players…
                  </li>
                )}
                {roster.map((row) => (
                  <li
                    key={row.playerId}
                    className="flex items-center gap-3 rounded-xl border border-line bg-panel px-4 py-3"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-5 w-5 shrink-0"
                      style={{ color: amber }}
                      fill="currentColor"
                      aria-hidden
                    >
                      <path d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm0 2c-4.4 0-8 2.2-8 5v1h16v-1c0-2.8-3.6-5-8-5Z" />
                    </svg>
                    <span className="min-w-0 flex-1 truncate text-base font-semibold text-chalk">
                      {row.name}
                      {row.teamName ? (
                        <span className="font-medium text-muted"> · {row.teamName}</span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {isHost ? (
              <div className="mt-auto flex flex-col items-start gap-3 pt-8">
                <HostNightControls
                  state={state}
                  code={liveCode}
                  token={hostToken}
                  onAction={hostEmit}
                />
              </div>
            ) : (
              <p className="mt-auto pt-8 text-xs font-bold uppercase tracking-[0.16em] text-muted">
                Watching — the host runs the game
              </p>
            )}
          </aside>
        </div>
      </main>
    </BrandProvider>
  );
}
