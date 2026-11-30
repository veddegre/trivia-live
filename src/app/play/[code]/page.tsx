"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import { BrandProvider } from "@/components/BrandProvider";
import { CountdownTimer } from "@/components/CountdownTimer";
import { useClockOffset } from "@/hooks/useClockOffset";
import { useQuestionCountdown } from "@/hooks/useQuestionCountdown";
import type { BrandConfig } from "@/lib/branding";
import { getSocket } from "@/lib/socket-client";
import { joinWinnerNames, questionBonusLabel } from "@/lib/scoring";
import { answerLetterInk } from "@/lib/answer-ink";
import type { GamePublicState, PlayerView } from "@/lib/types";
import {
  gameTypeUsesAudio,
  gameTypeUsesImage,
  gameTypeUsesRevealText,
} from "@/lib/types";
import { assertDisplayName } from "@/lib/display-name";
import { DISPLAY_NAME_KEY } from "@/lib/types";

const storageKey = (code: string) => `trivia-player:${code}`;

function WagerBox({
  score,
  value,
  disabled,
  sent,
  onChange,
}: {
  score: number;
  value: string;
  disabled: boolean;
  sent?: number | null;
  onChange: (next: string) => void;
}) {
  const cap = Math.max(0, score);
  return (
    <label className="mt-6 block space-y-2">
      <span className="text-xs font-bold uppercase tracking-[0.16em] text-amber">
        Wager · up to {cap}
      </span>
      {sent != null && (
        <span className="block text-sm text-muted">Sent wager: {sent}</span>
      )}
      <input
        className="w-full rounded-2xl border border-line bg-panel px-4 py-4 text-[19px] font-semibold text-chalk outline-none"
        inputMode="numeric"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, "").slice(0, 7))}
      />
      <span className="block text-xs text-muted">
        A right answer adds this. A wrong answer subtracts it.
      </span>
    </label>
  );
}

function ordinal(n: number) {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

function PlayInner({ code }: { code: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const presetName = search.get("name") || "";
  const [name, setName] = useState(presetName);
  const [teamName, setTeamName] = useState("");
  const [typedDraft, setTypedDraft] = useState("");
  const [wagerDraft, setWagerDraft] = useState("0");
  const [teamNight, setTeamNight] = useState(false);
  const [lookupDone, setLookupDone] = useState(false);
  const [player, setPlayer] = useState<PlayerView | null>(null);
  const [state, setState] = useState<GamePublicState | null>(null);
  const [brand, setBrand] = useState<BrandConfig | null>(null);
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [gameMissing, setGameMissing] = useState(false);
  const autoJoinAttempted = useRef(false);

  const clockOffsetMs = useClockOffset(state?.serverNow);
  const remaining = useQuestionCountdown(
    state?.questionOpenedAt,
    state?.timeLimitSec,
    state?.phase === "question",
    clockOffsetMs,
    state?.questionPausedAt,
    state?.questionExtraMs ?? 0
  );

  const timeUp = remaining === 0;
  const paused = !!state?.questionPausedAt;
  const canChange = !!state?.allowAnswerChange;
  const locked =
    (!canChange && !!player?.hasAnswered) ||
    timeUp ||
    paused ||
    state?.phase !== "question" ||
    submitting;

  useEffect(() => {
    setTypedDraft("");
    setWagerDraft("0");
  }, [state?.question?.id]);

  useEffect(() => {
    if (presetName) return;
    try {
      const saved = localStorage.getItem(DISPLAY_NAME_KEY);
      if (saved) setName(saved);
    } catch {
      /* ignore */
    }
  }, [presetName]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`/api/games/by-code/${encodeURIComponent(code)}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          if (!cancelled) {
            setGameMissing(true);
            setError(
              "Game not found — that join code isn’t active. Scan the current QR on the host screen."
            );
          }
          return;
        }
        const data = await res.json();
        if (cancelled) return;
        setGameMissing(false);
        if (data.brand) setBrand(data.brand as BrandConfig);
        setTeamNight(data.game?.teamMode === true);
        if (
          data.game?.allowLateJoin === false &&
          data.game?.status !== "LOBBY" &&
          data.game?.status !== "DRAFT"
        ) {
          setError("This game isn’t accepting late joins.");
        }
      } catch {
        /* ignore */
      } finally {
        if (!cancelled) setLookupDone(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code]);

  useEffect(() => {
    if (state?.brand) setBrand(state.brand);
  }, [state?.brand]);

  useEffect(() => {
    const raw = localStorage.getItem(storageKey(code));
    if (!raw) return;
    try {
      const saved = JSON.parse(raw) as { token: string };
      const socket = getSocket();
      const reconnect = () => {
        socket.emit(
          "player:reconnect",
          { code, token: saved.token },
          (res: {
            ok?: boolean;
            player?: PlayerView;
            state?: GamePublicState;
          }) => {
            if (!res?.ok) {
              localStorage.removeItem(storageKey(code));
              return;
            }
            if (res.player) setPlayer(res.player);
            if (res.state) setState(res.state);
          }
        );
      };
      const onReset = (payload: { code?: string }) => {
        localStorage.removeItem(storageKey(code));
        setPlayer(null);
        setError("");
        setSubmitting(false);
        if (payload.code && payload.code !== code) router.replace("/join");
      };
      const onKicked = (payload?: { message?: string }) => {
        localStorage.removeItem(storageKey(code));
        setPlayer(null);
        setError(
          payload?.message ||
            "The host removed you from the game. You can’t rejoin with that name tonight."
        );
        setSubmitting(false);
        router.replace("/join");
      };
      socket.on("connect", reconnect);
      socket.on("game:state", setState);
      socket.on("game:reset", onReset);
      socket.on("player:state", setPlayer);
      socket.on("player:kicked", onKicked);
      if (socket.connected) reconnect();
      else socket.connect();
      return () => {
        socket.off("connect", reconnect);
        socket.off("game:state", setState);
        socket.off("game:reset", onReset);
        socket.off("player:state", setPlayer);
        socket.off("player:kicked", onKicked);
      };
    } catch {
      localStorage.removeItem(storageKey(code));
    }
  }, [code, router]);

  useEffect(() => {
    if (!player?.playerId) return;
    const socket = getSocket();
    let lastQuestionId: string | null = null;
    const onState = (s: GamePublicState) => {
      setState(s);
      const qid = s.question?.id ?? null;
      if (
        s.phase === "question" &&
        qid &&
        lastQuestionId !== null &&
        qid !== lastQuestionId
      ) {
        setSubmitting(false);
        setError("");
        setPlayer((prev) =>
          prev
            ? {
                ...prev,
                hasAnswered: false,
                selectedChoice: null,
                answerText: null,
                answerWager: null,
                lastResult: null,
              }
            : prev
        );
      }
      if (qid) lastQuestionId = qid;
    };
    const onPlayer = (p: PlayerView) => {
      setPlayer(p);
      setSubmitting(false);
    };
    const onErr = (p: { message: string }) => setError(p.message);
    const onReset = (payload: { code?: string }) => {
      localStorage.removeItem(storageKey(code));
      setPlayer(null);
      setError("");
      setSubmitting(false);
      if (payload.code && payload.code !== code) router.replace("/join");
    };
    const onKicked = (payload?: { message?: string }) => {
      localStorage.removeItem(storageKey(code));
      setPlayer(null);
      setError(
        payload?.message ||
          "The host removed you from the game. You can’t rejoin with that name tonight."
      );
      setSubmitting(false);
      router.replace("/join");
    };
    socket.on("game:state", onState);
    socket.on("player:state", onPlayer);
    socket.on("game:reset", onReset);
    socket.on("error", onErr);
    socket.on("player:kicked", onKicked);
    return () => {
      socket.off("game:state", onState);
      socket.off("player:state", onPlayer);
      socket.off("game:reset", onReset);
      socket.off("error", onErr);
      socket.off("player:kicked", onKicked);
    };
  }, [player?.playerId, code, router]);

  function standingKey(view: PlayerView, boardTeamMode: boolean) {
    return boardTeamMode && view.teamId ? view.teamId : view.playerId;
  }

  function doPlayerJoin(displayName: string, teamLabel?: string) {
    let trimmed: string;
    let trimmedTeam = "";
    try {
      trimmed = assertDisplayName(displayName);
      if (teamNight) trimmedTeam = assertDisplayName(teamLabel || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Pick another display name.");
      return;
    }
    if (gameMissing) return;
    setJoining(true);
    setError("");
    try {
      localStorage.setItem(DISPLAY_NAME_KEY, trimmed);
    } catch {
      /* ignore */
    }
    const socket = getSocket();
    const emitJoin = () => {
      socket.emit(
        "player:join",
        { code: code.toUpperCase(), name: trimmed, teamName: trimmedTeam || undefined },
        (res: {
          ok?: boolean;
          message?: string;
          player?: PlayerView;
          state?: GamePublicState;
        }) => {
          setJoining(false);
          if (!res?.ok) {
            setError(res?.message || "Could not join");
            return;
          }
          if (res.player) {
            setPlayer(res.player);
            localStorage.setItem(
              storageKey(code),
              JSON.stringify({
                token: res.player.token,
                playerId: res.player.playerId,
              })
            );
          }
          if (res.state) setState(res.state);
        }
      );
    };
    if (socket.connected) emitJoin();
    else {
      socket.once("connect", emitJoin);
      socket.connect();
    }
  }

  function join(e: FormEvent) {
    e.preventDefault();
    doPlayerJoin(name, teamName);
  }

  useEffect(() => {
    autoJoinAttempted.current = false;
  }, [code]);

  useEffect(() => {
    if (
      !lookupDone ||
      player ||
      gameMissing ||
      teamNight ||
      !presetName.trim() ||
      autoJoinAttempted.current
    ) {
      return;
    }
    if (typeof window !== "undefined" && localStorage.getItem(storageKey(code))) return;
    autoJoinAttempted.current = true;
    doPlayerJoin(presetName);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookupDone, player, gameMissing, teamNight, presetName, code]);

  function wagerPayload(): { ok: true; wager?: number } | { ok: false } {
    if (!state?.question?.wager) return { ok: true };
    const raw = wagerDraft.trim();
    if (!/^\d+$/.test(raw)) {
      setError("Enter a whole number of points to wager");
      return { ok: false };
    }
    return { ok: true, wager: Number(raw) };
  }

  function answer(choiceIndex: number) {
    const bet = wagerPayload();
    if (!bet.ok) return;
    sendAnswer(
      { choiceIndex, wager: bet.wager },
      { selectedChoice: choiceIndex }
    );
  }

  function submitTyped(event: FormEvent) {
    event.preventDefault();
    const text = typedDraft.replace(/\s+/g, " ").trim();
    if (!text) return;
    const bet = wagerPayload();
    if (!bet.ok) return;
    if (
      player?.answerText === text &&
      (bet.wager == null || player.answerWager === bet.wager)
    ) {
      return;
    }
    sendAnswer(
      { text, wager: bet.wager },
      { answerText: text, selectedChoice: null }
    );
  }

  function sendAnswer(
    payload: { choiceIndex?: number; text?: string; wager?: number },
    optimistic: { selectedChoice: number | null; answerText?: string }
  ) {
    if (!player || timeUp || state?.phase !== "question" || submitting) return;
    if (player.hasAnswered && !canChange) return;
    const previousChoice = player.selectedChoice;
    const previousAnswered = player.hasAnswered;
    const previousText = player.answerText;
    const previousWager = player.answerWager;
    setSubmitting(true);
    setError("");
    setPlayer((prev) =>
      prev
        ? {
            ...prev,
            hasAnswered: true,
            selectedChoice: optimistic.selectedChoice,
            answerText: optimistic.answerText ?? prev.answerText,
            answerWager: payload.wager ?? prev.answerWager,
          }
        : prev
    );
    const socket = getSocket();
    socket.emit(
      "player:answer",
      payload,
      (res: { ok?: boolean; message?: string }) => {
        setSubmitting(false);
        if (res && res.ok === false) {
          setError(res.message || "Answer failed");
          setPlayer((prev) =>
            prev
              ? {
                  ...prev,
                  hasAnswered: previousAnswered,
                  selectedChoice: previousChoice,
                  answerText: previousText,
                  answerWager: previousWager,
                }
              : prev
          );
        }
      }
    );
  }

  const rank = useMemo(() => {
    if (!player || !state) return null;
    const idx = state.leaderboard.findIndex(
      (r) => r.playerId === standingKey(player, state.teamMode)
    );
    return idx >= 0 ? idx + 1 : null;
  }, [player, state]);

  const roundPoints = useMemo(() => {
    if (!player || !state) return null;
    const row = state.leaderboard.find(
      (r) => r.playerId === standingKey(player, state.teamMode)
    );
    return row?.lastPoints ?? player.lastResult?.points ?? null;
  }, [player, state]);

  const endedRoundStanding = useMemo(() => {
    if (!player || !state?.endedRound) return null;
    const i = state.endedRound.leaderboard.findIndex(
      (r) => r.playerId === standingKey(player, state.teamMode)
    );
    return {
      rank: i >= 0 ? i + 1 : null,
      pts: i >= 0 ? state.endedRound.leaderboard[i].totalScore : 0,
    };
  }, [player, state]);

  const leadGap = useMemo(() => {
    if (!player || !state?.leader || rank === 1) return null;
    return state.leader.totalScore - player.totalScore;
  }, [player, state, rank]);

  const shell = {
    background: "var(--ink)",
    color: "var(--chalk)",
  } as const;
  const amber = "var(--amber)";

  if (!player) {
    return (
      <BrandProvider brand={brand}>
        <main
          className="relative mx-auto flex min-h-screen w-full max-w-md flex-col px-6 pb-10 pt-12"
          style={shell}
        >
          <div className="flex justify-center">
            <BrandMark href={null} size="lg" />
          </div>
          <h1 className="display mt-10 text-center text-[2.5rem] leading-none">
            Join {code}
          </h1>
          {gameMissing ? (
            <div className="mt-8 space-y-4">
              <p className="text-center text-sm text-bad">{error}</p>
              <button
                className="w-full rounded-xl py-4 text-base font-extrabold uppercase tracking-[0.12em]"
                style={{
                  background: "linear-gradient(180deg, var(--amber-hot), var(--amber))",
                  color: "#1a1200",
                }}
                onClick={() => router.push("/join")}
              >
                Back to join
              </button>
            </div>
          ) : (
            <form onSubmit={join} className="mt-8 space-y-5">
              <label className="block space-y-2">
                <span
                  className="block text-[11px] font-bold uppercase tracking-[0.2em]"
                  style={{ color: amber }}
                >
                  Display name
                </span>
                <input
                  className="w-full rounded-xl border border-line bg-panel px-4 py-3.5 text-[17px] font-semibold text-chalk outline-none"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={24}
                  placeholder="Your name"
                  required
                  autoFocus
                />
                <span className="block text-xs text-muted">
                  Letters, numbers, and spaces — keep it friendly for the room.
                </span>
              </label>
              {teamNight && (
                <label className="block space-y-2">
                  <span
                    className="block text-[11px] font-bold uppercase tracking-[0.2em]"
                    style={{ color: amber }}
                  >
                    Team name
                  </span>
                  <input
                    className="w-full rounded-xl border border-line bg-panel px-4 py-3.5 text-[17px] font-semibold text-chalk outline-none"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    maxLength={24}
                    placeholder="Your team"
                    required
                  />
                  <span className="block text-xs text-muted">
                    Use the same team name as the rest of your table. You share one answer and one score.
                  </span>
                </label>
              )}
              {error && <p className="text-sm text-bad">{error}</p>}
              <button
                className="w-full rounded-xl py-4 text-base font-extrabold uppercase tracking-[0.12em] disabled:opacity-50"
                style={{
                  background: "linear-gradient(180deg, var(--amber-hot), var(--amber))",
                  color: "#1a1200",
                }}
                disabled={joining || !!gameMissing}
              >
                {joining ? "Joining…" : "Join game"}
              </button>
            </form>
          )}
        </main>
      </BrandProvider>
    );
  }

  const initial = player.name.charAt(0).toUpperCase();

  return (
    <BrandProvider brand={brand}>
      <main
        className="mx-auto flex min-h-screen w-full max-w-lg flex-col px-5 py-6"
        style={shell}
      >
        <header className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 text-lg font-extrabold"
              style={{ borderColor: amber, color: amber, background: "var(--panel)" }}
            >
              {initial}
            </span>
            <div className="min-w-0">
              <div className="truncate font-semibold text-chalk">{player.name}</div>
              {player.teamName && (
                <div className="truncate text-xs text-muted">{player.teamName}</div>
              )}
              <div className="mt-0.5 flex items-center gap-1.5 text-sm font-bold" style={{ color: amber }}>
                <span aria-hidden>★</span>
                <span>{player.totalScore.toLocaleString()}</span>
                {rank ? <span className="text-muted">· #{rank}</span> : null}
              </div>
            </div>
          </div>
          <div
            className="shrink-0 rounded-xl border px-3 py-1.5 text-center"
            style={{ borderColor: "color-mix(in srgb, var(--amber) 55%, var(--line))" }}
          >
            <div
              className="text-[0.6rem] font-bold uppercase tracking-[0.16em]"
              style={{ color: amber }}
            >
              Code
            </div>
            <div
              className="text-sm font-bold tracking-[0.12em]"
              style={{ color: amber }}
            >
              {code}
            </div>
          </div>
        </header>

        {error && <p className="mt-3 text-sm text-bad">{error}</p>}

        <section className="mt-6 flex-1">
          {(!state || state.phase === "lobby") && (
            <div
              className="rounded-2xl border px-5 py-14 text-center"
              style={{ borderColor: "var(--line)", background: "var(--panel)" }}
            >
              <h2 className="display text-3xl">You’re in</h2>
              <p className="mt-2 text-muted">
                Waiting for the host to start…
              </p>
              <div className="display mt-8 text-6xl" style={{ color: amber }}>
                {state?.playerCount ?? "—"}
              </div>
              <div className="text-muted">players</div>
            </div>
          )}

          {state?.phase === "question" && state.question && (
            <div>
              <p className="text-center text-sm text-muted">
                {state.round
                  ? `${state.round.title} · ${state.round.questionInRound + 1}/${state.round.questionsInRound}`
                  : `Question ${state.questionIndex + 1}/${state.questionTotal}`}
              </p>
              {questionBonusLabel(state.question.bonus) ? (
                <p className="mt-2 text-center text-[11px] font-extrabold uppercase tracking-[0.16em] text-amber">
                  {questionBonusLabel(state.question.bonus)}
                </p>
              ) : null}
              <div className="mt-4">
                <CountdownTimer
                  remainingSec={remaining}
                  totalSec={
                    state.timeLimitSec == null
                      ? null
                      : state.timeLimitSec + Math.round(state.questionExtraMs / 1000)
                  }
                  paused={paused}
                  size="md"
                />
              </div>
              {paused && (
                <p className="mt-3 text-center text-sm text-muted">
                  Paused. Answers open again when the host resumes.
                </p>
              )}
              <h2 className="display mt-6 text-center text-[1.65rem] leading-snug text-chalk md:text-2xl">
                {state.question.prompt}
              </h2>
              {(gameTypeUsesImage(state.gameType) ||
                gameTypeUsesRevealText(state.gameType)) && (
                <p className="mt-2 text-center text-sm text-muted">
                  Watch the host screen
                </p>
              )}
              {gameTypeUsesAudio(state.gameType) && (
                <p className="mt-2 text-center text-sm text-muted">
                  {state.questionOpenedAt
                    ? state.gameType === "AUDIO_REVERSE"
                      ? "Listen on the host speakers — the clip is backwards"
                      : "Listen on the host speakers"
                    : state.gameType === "AUDIO_REVERSE"
                      ? "Wait for the host to play the clip backwards"
                      : state.gameType === "MIX_REVEAL"
                        ? "Wait for the host to play the mix"
                        : "Wait for the host to play the snippet"}
                </p>
              )}
              {state.question.wager && !state.question.typed && !state.question.closest && (
                <WagerBox
                  score={player.totalScore}
                  value={wagerDraft}
                  disabled={locked || (gameTypeUsesAudio(state.gameType) && !state.questionOpenedAt)}
                  sent={player.answerWager}
                  onChange={setWagerDraft}
                />
              )}
              {state.question.typed || state.question.closest ? (
                <form onSubmit={submitTyped} className="mt-7 space-y-3">
                  {player.answerText && (
                    <p className="text-center text-sm text-muted">
                      Sent: {player.answerText}
                      {state.question.wager && player.answerWager != null
                        ? ` · wager ${player.answerWager}`
                        : ""}
                    </p>
                  )}
                  {state.question.wager && (
                    <WagerBox
                      score={player.totalScore}
                      value={wagerDraft}
                      disabled={locked || (gameTypeUsesAudio(state.gameType) && !state.questionOpenedAt)}
                      onChange={setWagerDraft}
                    />
                  )}
                  <input
                    className="w-full rounded-2xl border border-line bg-panel px-4 py-4 text-[19px] font-semibold text-chalk outline-none"
                    value={typedDraft}
                    onChange={(e) => setTypedDraft(e.target.value)}
                    maxLength={80}
                    inputMode={state.question.closest ? "decimal" : "text"}
                    placeholder={state.question.closest ? "Enter a number" : "Type your answer"}
                    disabled={
                      locked ||
                      (gameTypeUsesAudio(state.gameType) && !state.questionOpenedAt)
                    }
                    autoComplete="off"
                    enterKeyHint="send"
                  />
                  <button
                    className="w-full rounded-2xl py-4 text-sm font-extrabold uppercase tracking-[0.12em] disabled:opacity-50"
                    style={{
                      background: "linear-gradient(180deg, var(--amber-hot), var(--amber))",
                      color: "#1a1200",
                    }}
                    disabled={
                      locked ||
                      !typedDraft.trim() ||
                      (gameTypeUsesAudio(state.gameType) && !state.questionOpenedAt)
                    }
                  >
                    {player.hasAnswered && canChange ? "Update answer" : "Submit answer"}
                  </button>
                </form>
              ) : (
              <div className="mt-7 grid gap-3">
                {state.question.options.map((opt, i) => {
                  const question = state.question;
                  const selected = player.selectedChoice === i;
                  const letter = String.fromCharCode(65 + i);
                  const waitingForMusic =
                    gameTypeUsesAudio(state.gameType) && !state.questionOpenedAt;
                  const held = !!state.questionPausedAt;
                  const sameWager =
                    !question?.wager ||
                    player.answerWager === Number(wagerDraft);
                  return (
                    <button
                      key={i}
                      className="flex min-h-[3.5rem] w-full items-center gap-3.5 rounded-2xl border px-4 py-4 text-left text-[19px] font-semibold leading-snug transition disabled:opacity-80"
                      style={
                        selected
                          ? {
                              borderColor: "var(--chalk)",
                              background: "var(--chalk)",
                              color: "var(--ink)",
                            }
                          : {
                              borderColor: "var(--line)",
                              background: "var(--panel)",
                              color: "var(--chalk)",
                            }
                      }
                      disabled={
                        locked ||
                        waitingForMusic ||
                        held ||
                        (player.selectedChoice === i && sameWager)
                      }
                      onClick={() => answer(i)}
                    >
                      <span
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base font-extrabold"
                        style={{
                          background: answerLetterInk(i).bg,
                          color: answerLetterInk(i).fg,
                        }}
                      >
                        {letter}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
              )}
              {player.hasAnswered &&
                canChange &&
                !timeUp &&
                !state.question.typed &&
                !state.question.closest && (
                <p className="mt-8 text-center text-sm text-muted">
                  {state.question.bonus === "LIGHTNING"
                    ? "Tap another option to change. Lightning scores base points only."
                    : "Tap another option to change. Speed bonus is scored from this tap, not your first."}
                </p>
              )}
              {player.hasAnswered && (!canChange || timeUp) && (
                <div className="mt-8 text-center" style={{ color: amber }}>
                  <div className="text-lg" aria-hidden>
                    🔒
                  </div>
                  <p className="mt-1 text-sm font-semibold">
                    Answer locked in — wait for the reveal.
                  </p>
                </div>
              )}
              {!player.hasAnswered && timeUp && (
                <p className="mt-8 text-center text-sm text-bad">
                  Time’s up — no answer recorded.
                </p>
              )}
            </div>
          )}

          {state?.phase === "reveal" && state.question && (
            <div className="space-y-5">
              <h2 className="display text-center text-2xl text-chalk">Results</h2>
              <div className="text-center">
                {player.lastResult?.isCorrect ? (
                  <>
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-good text-3xl font-bold text-ink">
                      ✓
                    </div>
                    <p className="mt-3 text-2xl font-bold text-good">Correct!</p>
                    <p className="display text-3xl text-good">
                      +{player.lastResult.points} pts
                    </p>
                  </>
                ) : (
                  <>
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-bad/80 text-3xl font-bold text-ink">
                      ✕
                    </div>
                    <p className="mt-3 text-2xl font-bold text-bad">
                      {player.hasAnswered ? "Incorrect" : "No answer"}
                    </p>
                    <p className="text-muted">+0 pts</p>
                  </>
                )}
              </div>

              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">
                  Correct answer
                </div>
                <div
                  className="mt-2 rounded-xl border border-line bg-panel px-4 py-3.5 font-semibold text-chalk"
                >
                  {state.question.options[state.question.correctIndex ?? -1] ?? "—"}
                </div>
              </div>

              <div
                className="rounded-2xl border px-5 py-5 text-center"
                style={{
                  borderColor: "color-mix(in srgb, var(--amber) 55%, var(--line))",
                  background: "var(--panel)",
                  boxShadow: "0 0 28px color-mix(in srgb, var(--amber) 12%, transparent)",
                }}
              >
                <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">
                  You
                </div>
                <p className="display mt-1 text-5xl" style={{ color: amber }}>
                  {rank ? ordinal(rank) : "—"}
                </p>
                <p className="mt-2 text-sm text-chalk">
                  {player.totalScore.toLocaleString()} pts total
                  {roundPoints != null && roundPoints > 0 ? (
                    <span className="text-good">
                      {" "}
                      · +{roundPoints} this round
                    </span>
                  ) : null}
                </p>
              </div>

              {state.leader && rank !== 1 && (
                <div
                  className="rounded-xl border border-line bg-panel px-4 py-3 text-sm text-chalk"
                >
                  <span style={{ color: amber }}>★</span> You’re in{" "}
                  {rank ? ordinal(rank) : "—"} place
                  {leadGap != null && leadGap > 0 ? (
                    <span className="text-muted">
                      {" "}
                      — leader ahead by {leadGap.toLocaleString()} pts
                    </span>
                  ) : null}
                </div>
              )}
              {state.hotStreak && (
                <p className="text-center text-sm font-bold uppercase tracking-[0.14em] text-amber">
                  {state.hotStreak.name} is on a {state.hotStreak.count}-in-a-row
                  streak
                </p>
              )}
            </div>
          )}

          {state?.phase === "between" && (
            <div
              className="rounded-2xl border border-line bg-panel px-5 py-12 text-center"
            >
              <div
                className="text-[11px] font-bold uppercase tracking-[0.18em]"
                style={{ color: amber }}
              >
                {state.endedRound
                  ? `End of ${state.endedRound.title}`
                  : "Between questions"}
              </div>
              <h2 className="display mt-3 text-3xl text-chalk">
                You’re {rank ? ordinal(rank) : "in"}
              </h2>
              <p className="mt-2 text-chalk">
                {player.totalScore.toLocaleString()} pts
                {roundPoints != null && roundPoints > 0
                  ? ` · +${roundPoints} last question`
                  : ""}
              </p>
              {state.endedRound && endedRoundStanding && (
                <p className="mt-3 text-sm text-muted">
                  {endedRoundStanding.rank
                    ? `${ordinal(endedRoundStanding.rank)} this round · ${endedRoundStanding.pts.toLocaleString()} pts`
                    : `${endedRoundStanding.pts.toLocaleString()} pts this round`}
                </p>
              )}
              <p className="mt-6 text-muted">
                {state.round
                  ? `Up next: ${state.round.title}`
                  : `Up next: question ${state.questionIndex + 1} of ${state.questionTotal}`}
              </p>
              {state.hotStreak && (
                <p className="mt-4 text-sm font-bold uppercase tracking-[0.14em] text-amber">
                  {state.hotStreak.name} is on a {state.hotStreak.count}-in-a-row
                  streak
                </p>
              )}
            </div>
          )}

          {state?.phase === "finished" && (
            <div className="space-y-5 py-4 text-center">
              <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">
                Game over
              </div>
              <h2 className="display text-4xl" style={{ color: amber }}>
                {state.tiedWinners
                  ? joinWinnerNames(state.tiedWinners.map((w) => w.name))
                  : state.winner?.name || "—"}
              </h2>
              <p className="text-muted">
                {state.tiedWinners
                  ? `share first with ${state.tiedWinners[0].totalScore.toLocaleString()} pts`
                  : `wins with ${(state.winner?.totalScore ?? 0).toLocaleString()} pts`}
              </p>
              {state.hotStreak && (
                <p className="text-sm font-bold uppercase tracking-[0.14em] text-amber">
                  {state.hotStreak.name} is on a {state.hotStreak.count}-in-a-row
                  streak
                </p>
              )}
              <div
                className="rounded-2xl border px-5 py-5 text-left"
                style={{
                  borderColor: "color-mix(in srgb, var(--amber) 55%, var(--line))",
                  background: "var(--panel)",
                }}
              >
                <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">
                  You finished
                </div>
                <p className="display mt-1 text-4xl" style={{ color: amber }}>
                  {rank ? ordinal(rank) : "—"}
                </p>
                <p className="mt-1 text-chalk">
                  {player.totalScore.toLocaleString()} pts
                </p>
              </div>
              <ol className="space-y-2 text-left">
                {state.leaderboard.slice(0, 5).map((row, i) => (
                  <li
                    key={row.playerId}
                    className="flex justify-between rounded-xl border px-3 py-2.5 text-sm"
                    style={
                      row.playerId === standingKey(player, state.teamMode)
                        ? {
                            borderColor: "color-mix(in srgb, var(--amber) 50%, var(--line))",
                            background: "color-mix(in srgb, var(--amber) 10%, var(--panel))",
                          }
                        : { borderColor: "var(--line)", background: "var(--panel)" }
                    }
                  >
                    <span className="text-chalk">
                      <span className="mr-2" style={{ color: amber }}>
                        {i + 1}.
                      </span>
                      {row.name}
                    </span>
                    <span className="tabular-nums text-chalk">
                      {row.totalScore.toLocaleString()}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      </main>
    </BrandProvider>
  );
}

export default function PlayPage({ params }: { params: Promise<{ code: string }> }) {
  const [code, setCode] = useState("");
  useEffect(() => {
    void params.then((p) => setCode(p.code.toUpperCase()));
  }, [params]);
  if (!code) return <main className="p-10 text-muted">Loading…</main>;
  return (
    <Suspense fallback={<main className="p-10 text-muted">Loading…</main>}>
      <PlayInner code={code} />
    </Suspense>
  );
}
