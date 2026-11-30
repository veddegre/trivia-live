"use client";

import { useEffect, useState } from "react";
import { ImageCropModal } from "@/components/ImageCropModal";
import { PlayerPhonePreview } from "@/components/PlayerPhonePreview";
import {
  SCORE_BASE_DEFAULT,
  SCORE_TIME_BONUS_DEFAULT,
  START_SPEED_DEFAULT,
  START_ZOOM_DEFAULT,
  GAME_TYPE_LABEL,
  gameTypeUsesAudio,
  gameTypeUsesImage,
  gameTypeUsesRevealText,
  isGameType,
  type GameType,
} from "@/lib/types";
import {
  QUESTION_BONUS_LABEL,
  type QuestionBonus,
} from "@/lib/scoring";
import { ROUND_TITLE_MAX } from "@/lib/rounds";
import { mediaPublicUrl } from "@/lib/zoom";

export type DraftQuestion = {
  gameType: GameType;
  prompt: string;
  options: string[];
  correctIndex: number;
  timeLimitSec: number;
  basePoints: number;
  timeBonus: number;
  bonus: "NONE" | "DOUBLE" | "LIGHTNING";
  imageKey: string | null;
  startZoom: number;
  audioKey: string | null;
  startSpeed: number;
  revealText: string;
  roundTitle: string;
  typed: boolean;
  closest: boolean;
  wager: boolean;
};

export function emptyQuestion(gameType: GameType = "TRIVIA"): DraftQuestion {
  return {
    gameType,
    prompt:
      gameType === "IMAGE_ZOOM" || gameType === "SILHOUETTE"
        ? "What is this?"
        : gameType === "PICTURE_FINISH"
          ? "Who is this?"
          : gameType === "AUDIO_SPEED"
            ? "Name that tune"
            : gameType === "MIX_REVEAL"
              ? "Name that song"
              : gameType === "AUDIO_REVERSE"
                ? "What's playing backwards?"
                : gameType === "UNSCRAMBLE"
                  ? "Unscramble this"
                  : gameType === "FINISH_LINE"
                    ? "Name that line"
                    : "",
    options: ["", "", "", ""],
    correctIndex: 0,
    timeLimitSec:
      gameType === "MIX_REVEAL"
        ? 60
        : gameTypeUsesImage(gameType) ||
            gameTypeUsesAudio(gameType) ||
            gameTypeUsesRevealText(gameType)
          ? 45
          : 30,
    basePoints: SCORE_BASE_DEFAULT,
    timeBonus: SCORE_TIME_BONUS_DEFAULT,
    bonus: "NONE",
    imageKey: null,
    startZoom: START_ZOOM_DEFAULT,
    audioKey: null,
    startSpeed: START_SPEED_DEFAULT,
    revealText: "",
    roundTitle: "",
    typed: false,
    closest: false,
    wager: false,
  };
}

type Props = {
  question: DraftQuestion;
  index: number;
  gameType?: GameType;
  canRemove: boolean;
  onChange: (next: DraftQuestion) => void;
  onRemove: () => void;
  /** Optional late-join control shown on the first question (game-level setting) */
  allowLateJoin?: boolean;
  onAllowLateJoinChange?: (next: boolean) => void;
  allowAnswerChange?: boolean;
  onAllowAnswerChangeChange?: (next: boolean) => void;
  teamMode?: boolean;
  onTeamModeChange?: (next: boolean) => void;
  previousRoundTitle?: string;
  /** Hide round-name field (bank editor — the bank title is the category). */
  hideRound?: boolean;
  /** Bank editor keeps multiple choice. */
  showTyped?: boolean;
  /** Bank editor stays trivia. */
  showType?: boolean;
};

export function QuestionEditor({
  question: q,
  index: qi,
  gameType: fallbackType = "TRIVIA",
  canRemove,
  onChange,
  onRemove,
  allowLateJoin,
  onAllowLateJoinChange,
  allowAnswerChange,
  onAllowAnswerChangeChange,
  teamMode,
  onTeamModeChange,
  previousRoundTitle = "",
  hideRound = false,
  showTyped = true,
  showType = true,
}: Props) {
  const gameType = q.gameType ?? fallbackType;
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [showPlayerPreview, setShowPlayerPreview] = useState(false);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropObjectUrl, setCropObjectUrl] = useState<string | null>(null);
  const isZoom = gameType === "IMAGE_ZOOM";
  const isPictureFinish = gameType === "PICTURE_FINISH";
  const isSilhouette = gameType === "SILHOUETTE";
  const isImage = isZoom || isPictureFinish || isSilhouette;
  const isAudio = gameTypeUsesAudio(gameType);
  const isReverse = gameType === "AUDIO_REVERSE";
  const isMixAudio = gameType === "MIX_REVEAL";
  const isUnscramble = gameType === "UNSCRAMBLE";
  const isFinishLine = gameType === "FINISH_LINE";
  const isRevealText = gameTypeUsesRevealText(gameType);
  const previewUrl = mediaPublicUrl(q.imageKey);
  const audioUrl = mediaPublicUrl(q.audioKey);

  useEffect(() => {
    return () => {
      if (cropObjectUrl) URL.revokeObjectURL(cropObjectUrl);
    };
  }, [cropObjectUrl]);

  function closeCrop() {
    if (cropObjectUrl) {
      URL.revokeObjectURL(cropObjectUrl);
      setCropObjectUrl(null);
    }
    setCropSrc(null);
  }

  function onPickFile(file: File | undefined) {
    if (!file) return;
    setUploadError("");
    if (cropObjectUrl) URL.revokeObjectURL(cropObjectUrl);
    const url = URL.createObjectURL(file);
    setCropObjectUrl(url);
    setCropSrc(url);
  }

  function onAdjustCrop() {
    if (!previewUrl) return;
    setUploadError("");
    if (cropObjectUrl) {
      URL.revokeObjectURL(cropObjectUrl);
      setCropObjectUrl(null);
    }
    setCropSrc(previewUrl);
  }

  async function uploadCropped(blob: Blob) {
    setUploading(true);
    setUploadError("");
    try {
      const body = new FormData();
      body.append("file", blob, "crop.jpg");
      const res = await fetch("/api/uploads", { method: "POST", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || typeof data.key !== "string") {
        const message =
          typeof data.error === "string" ? data.error : "Upload failed";
        setUploadError(message);
        throw new Error(message);
      }
      onChange({ ...q, imageKey: data.key });
      closeCrop();
    } catch (e) {
      setUploadError(
        e instanceof Error && e.message ? e.message : "Upload failed"
      );
      throw e;
    } finally {
      setUploading(false);
    }
  }

  async function uploadAudio(file: File | undefined) {
    if (!file) return;
    setUploadError("");
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("kind", "audio");
      const res = await fetch("/api/uploads", { method: "POST", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || typeof data.key !== "string") {
        setUploadError(
          typeof data.error === "string" ? data.error : "Upload failed"
        );
        return;
      }
      onChange({ ...q, audioKey: data.key });
    } catch {
      setUploadError("Upload failed");
    } finally {
      setUploading(false);
    }
  }

  function setOption(oi: number, value: string) {
    const options = [...q.options];
    options[oi] = value;
    onChange({ ...q, options });
  }

  function addOption() {
    if (q.options.length >= 6) return;
    onChange({ ...q, options: [...q.options, ""] });
  }

  function removeOption(oi: number) {
    if (q.options.length <= (q.typed ? 1 : 2)) return;
    const options = q.options.filter((_, i) => i !== oi);
    const correctIndex =
      q.correctIndex >= options.length
        ? options.length - 1
        : q.correctIndex > oi
          ? q.correctIndex - 1
          : q.correctIndex === oi
            ? 0
            : q.correctIndex;
    onChange({ ...q, options, correctIndex });
  }

  function makeTrueFalse() {
    onChange({
      ...q,
      options: ["True", "False"],
      correctIndex: Math.min(q.correctIndex, 1),
    });
  }

  function switchType(next: GameType) {
    if (next === gameType) return;
    const fresh = emptyQuestion(gameType);
    const dirty =
      (q.prompt.trim() && q.prompt.trim() !== fresh.prompt) ||
      !!q.imageKey ||
      !!q.audioKey ||
      !!q.revealText.trim() ||
      q.options.some((o) => o.trim());
    if (
      dirty &&
      !confirm(
        "Switching this question's type clears its prompt, choices, and media. Continue?"
      )
    ) {
      return;
    }
    onChange({
      ...emptyQuestion(next),
      roundTitle: q.roundTitle,
      basePoints: q.basePoints,
      timeBonus: q.timeBonus,
      bonus: q.bonus,
      timeLimitSec: q.timeLimitSec,
    });
  }

  return (
    <div
      className="rounded-2xl border border-line bg-panel p-5 md:p-6"
    >
      {qi > 0 && !hideRound && q.roundTitle.trim() ? (
        <div className="mb-4 border-b border-line pb-3 text-xs font-bold uppercase tracking-[0.16em] text-amber">
          New round
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <div className="text-xs font-bold uppercase tracking-[0.16em] text-amber">
          Question {qi + 1}
        </div>
        <div className="flex flex-wrap gap-4">
          <button
            type="button"
            className="text-sm font-semibold text-amber"
            onClick={() => setShowPlayerPreview(true)}
          >
            Preview as player
          </button>
          {!isImage && !isAudio && (
            <button
              type="button"
              className="text-sm font-semibold text-amber"
              onClick={makeTrueFalse}
            >
              True / False
            </button>
          )}
          {canRemove && (
            <button
              type="button"
              className="text-sm font-semibold text-amber"
              onClick={onRemove}
            >
              Remove question
            </button>
          )}
        </div>
      </div>

      {showType && (
        <label className="mt-4 block space-y-2">
          <span className="text-xs font-bold uppercase tracking-[0.16em] text-muted">
            Question type
          </span>
          <select
            className="field"
            value={gameType}
            onChange={(e) => {
              if (isGameType(e.target.value)) switchType(e.target.value);
            }}
          >
            {(Object.keys(GAME_TYPE_LABEL) as GameType[]).map((id) => (
              <option key={id} value={id}>
                {GAME_TYPE_LABEL[id]}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="mt-5 grid gap-6 lg:grid-cols-[1.4fr_0.9fr]">
        <div className="space-y-4">
          {!hideRound && (
          <label className="block space-y-2">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-amber">
              Round name
            </span>
            <input
              className="field"
              maxLength={ROUND_TITLE_MAX}
              value={q.roundTitle}
              placeholder={
                previousRoundTitle
                  ? `Same as previous (${previousRoundTitle})`
                  : "Optional — e.g. Movies"
              }
              onChange={(e) =>
                onChange({ ...q, roundTitle: e.target.value })
              }
            />
            <span className="text-xs text-muted">
              Leave blank to stay in the previous round. Type a name to start a
              new section.
            </span>
          </label>
          )}
          {isImage && (
            <div className="space-y-2">
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-amber">
                Image
              </span>
              <p className="text-xs text-muted">
                Square crop with a centered subject works best
                {isSilhouette
                  ? " for Silhouette. A plain background makes a cleaner shape."
                  : isPictureFinish
                    ? " for Picture Finish."
                    : " for Image Zoom."}
              </p>
              {previewUrl ? (
                <div className="overflow-hidden rounded-xl border border-line bg-ink-2/50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt="Question preview"
                    className="mx-auto aspect-square max-h-56 w-full max-w-56 object-cover"
                  />
                </div>
              ) : (
                <label className="flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-line bg-ink-2/50">
                  <div className="px-4 py-10 text-center text-sm text-muted">
                    {uploading
                      ? "Uploading…"
                      : "Click to upload a JPEG, PNG, WebP, or GIF (5 MB max)"}
                  </div>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="sr-only"
                    disabled={uploading}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      onPickFile(file);
                    }}
                  />
                </label>
              )}
              <div className="flex flex-wrap gap-4">
                {previewUrl && (
                  <>
                    <button
                      type="button"
                      className="text-sm font-semibold text-amber"
                      disabled={uploading}
                      onClick={onAdjustCrop}
                    >
                      Adjust crop
                    </button>
                    <label className="cursor-pointer text-sm font-semibold text-amber">
                      Replace image
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        className="sr-only"
                        disabled={uploading}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          onPickFile(file);
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      className="text-sm font-semibold text-amber"
                      onClick={() => onChange({ ...q, imageKey: null })}
                    >
                      Remove image
                    </button>
                  </>
                )}
              </div>
              {uploadError && <p className="text-sm text-bad">{uploadError}</p>}
            </div>
          )}

          {cropSrc && (
            <ImageCropModal
              src={cropSrc}
              onCancel={closeCrop}
              onConfirm={uploadCropped}
            />
          )}

          {isAudio && (
            <div className="space-y-2">
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-amber">
                Audio clip
              </span>
              <p className="text-xs text-muted">
                {isMixAudio
                  ? "Upload the mixed build (MP3 or M4A works best) — about 50–70 seconds, sparse at the start, full by the end. Play it at normal speed; the arrangement is the puzzle."
                  : isReverse
                    ? "Upload a short clip (MP3, M4A, WAV — about 12–20 seconds). It plays backwards on the host speakers until reveal, then you can replay it forwards."
                    : "Upload a short snippet you chopped in Audacity (MP3, M4A, WAV — about 12–20 seconds). It starts fast and eases to normal speed."}{" "}
                Only use audio you have the right to host: your own recordings,
                public domain, or a license that allows this use. A venue
                playlist license is not enough, and a short clip is not
                automatically fair use.
              </p>
              {audioUrl ? (
                <div className="rounded-xl border border-line bg-ink-2/50 p-4">
                  <audio controls src={audioUrl} className="w-full" />
                </div>
              ) : (
                <label className="flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-line bg-ink-2/50">
                  <div className="px-4 py-10 text-center text-sm text-muted">
                    {uploading
                      ? "Uploading…"
                      : "Click to upload MP3, M4A, WAV, OGG, or AAC (10 MB max)"}
                  </div>
                  <input
                    type="file"
                    accept="audio/mpeg,audio/mp4,audio/wav,audio/ogg,audio/aac,audio/x-m4a,.mp3,.m4a,.wav,.ogg,.aac"
                    className="sr-only"
                    disabled={uploading}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      void uploadAudio(file);
                    }}
                  />
                </label>
              )}
              <div className="flex flex-wrap gap-4">
                {audioUrl && (
                  <>
                    <label className="cursor-pointer text-sm font-semibold text-amber">
                      Replace clip
                      <input
                        type="file"
                        accept="audio/mpeg,audio/mp4,audio/wav,audio/ogg,audio/aac,audio/x-m4a,.mp3,.m4a,.wav,.ogg,.aac"
                        className="sr-only"
                        disabled={uploading}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          void uploadAudio(file);
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      className="text-sm font-semibold text-amber"
                      onClick={() => onChange({ ...q, audioKey: null })}
                    >
                      Remove clip
                    </button>
                  </>
                )}
              </div>
              {uploadError && <p className="text-sm text-bad">{uploadError}</p>}
            </div>
          )}

          {isRevealText && (
            <label className="block space-y-2">
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-amber">
                {isUnscramble ? "Phrase" : "Line"}
              </span>
              <textarea
                className="field min-h-[72px] resize-y"
                maxLength={300}
                placeholder={
                  isUnscramble
                    ? "The phrase to unscramble"
                    : "The lyric or quote that fills in word by word"
                }
                value={q.revealText}
                onChange={(e) => onChange({ ...q, revealText: e.target.value })}
              />
              <p className="text-xs text-muted">
                {isUnscramble
                  ? "Shown scrambled on the host screen. Letters lock into place as the timer runs."
                  : "The first word shows right away. The rest appear as the timer runs. Phones never see this text."}
              </p>
            </label>
          )}

          <label className="block space-y-2">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-amber">
              {isImage
                ? "Prompt (shown with the image)"
                : isAudio
                  ? "Prompt (shown with the song)"
                  : isRevealText
                    ? "Prompt (shown with the puzzle)"
                    : "Question prompt"}
            </span>
            <textarea
              className="field min-h-[96px] resize-y"
              placeholder={
                isPictureFinish
                  ? "Who is this?"
                  : isZoom || isSilhouette
                    ? "What is this?"
                    : isMixAudio
                      ? "Name that song"
                      : isReverse
                        ? "What's playing backwards?"
                        : isUnscramble
                          ? "Unscramble this"
                          : isFinishLine
                            ? "Name that line"
                            : isAudio
                              ? "Name that tune"
                              : "Enter your question…"
              }
              value={q.prompt}
              onChange={(e) => onChange({ ...q, prompt: e.target.value })}
            />
          </label>

          {showTyped && (
            <div className="space-y-3">
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-[var(--amber)]"
                  checked={q.closest}
                  onChange={(e) => {
                    if (e.target.checked) {
                      onChange({
                        ...q,
                        closest: true,
                        typed: false,
                        wager: false,
                        options: [q.options[q.correctIndex]?.trim() || ""],
                        correctIndex: 0,
                      });
                      return;
                    }
                    onChange({
                      ...q,
                      closest: false,
                      options: ["", "", "", ""],
                      correctIndex: 0,
                    });
                  }}
                />
                <span>
                  <span className="block text-sm font-semibold text-amber">
                    Closest number
                  </span>
                  <span className="text-xs text-muted">
                    Players type a number. When time is up, the closest guesses get the points. Ties all win.
                  </span>
                </span>
              </label>
              {!q.closest && (
                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 accent-[var(--amber)]"
                    checked={q.typed}
                    onChange={(e) =>
                      onChange({
                        ...q,
                        typed: e.target.checked,
                        closest: false,
                      })
                    }
                  />
                  <span>
                    <span className="block text-sm font-semibold text-amber">
                      Typed answer
                    </span>
                    <span className="text-xs text-muted">
                      Players type it. Small typos still count, and a leading The, A, or An is ignored. The marked line is the one shown when you reveal. Extra lines are other accepted answers.
                    </span>
                  </span>
                </label>
              )}
              {!q.closest && (
                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 accent-[var(--amber)]"
                    checked={q.wager}
                    onChange={(e) => onChange({ ...q, wager: e.target.checked })}
                  />
                  <span>
                    <span className="block text-sm font-semibold text-amber">
                      Wager
                    </span>
                    <span className="text-xs text-muted">
                      Players bet up to the score they have now. A right answer adds the bet. A wrong answer subtracts it. Speed bonus does not apply.
                    </span>
                  </span>
                </label>
              )}
            </div>
          )}

          {q.closest ? (
            <label className="block space-y-2">
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-amber">
                Correct number
              </span>
              <input
                className="field"
                inputMode="decimal"
                placeholder="100"
                value={q.options[0] ?? ""}
                onChange={(e) =>
                  onChange({ ...q, options: [e.target.value], correctIndex: 0 })
                }
              />
            </label>
          ) : (
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.16em] text-amber">
              {q.typed ? "Accepted answers" : "Options"}
            </div>
            <div className="mt-2 space-y-2">
              {q.options.map((opt, oi) => (
                <label key={oi} className="flex items-center gap-3">
                  <input
                    type="radio"
                    name={`correct-${qi}`}
                    checked={q.correctIndex === oi}
                    onChange={() => onChange({ ...q, correctIndex: oi })}
                    className="h-4 w-4 accent-[var(--amber)]"
                  />
                  <input
                    className="field"
                    placeholder={
                      q.typed
                        ? oi === q.correctIndex
                          ? "Shown on reveal"
                          : "Also accepted"
                        : oi === q.correctIndex
                          ? `Option ${oi + 1} (correct answer)`
                          : `Option ${oi + 1}`
                    }
                    value={opt}
                    onChange={(e) => setOption(oi, e.target.value)}
                  />
                  {q.options.length > (q.typed ? 1 : 2) && (
                    <button
                      type="button"
                      className="shrink-0 text-xs text-muted"
                      onClick={() => removeOption(oi)}
                      aria-label={`Remove option ${oi + 1}`}
                    >
                      ✕
                    </button>
                  )}
                </label>
              ))}
            </div>
            {q.options.length < 6 && (
              <button
                type="button"
                className="mt-2 text-sm font-semibold text-amber"
                onClick={addOption}
              >
                {q.typed ? "+ Add another accepted answer" : "+ Add option"}
              </button>
            )}
          </div>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.16em] text-amber">
              Timer
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {[...(isMixAudio
                ? [50, 60, 75]
                : isImage || isAudio || isRevealText
                  ? [15, 30, 45, 60]
                  : [15, 30, 60])].map((sec) => {
                const on = q.timeLimitSec === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    className="rounded-full px-3 py-1.5 text-sm font-bold"
                    style={
                      on
                        ? { background: "var(--amber)", color: "#1a1200" }
                        : {
                            background: "transparent",
                            color: "var(--amber)",
                            border: "1px solid color-mix(in srgb, var(--amber) 45%, var(--line))",
                          }
                    }
                    onClick={() => onChange({ ...q, timeLimitSec: sec })}
                  >
                    {sec}s
                  </button>
                );
              })}
              <input
                type="number"
                min={5}
                max={300}
                className="field w-20"
                value={q.timeLimitSec}
                onChange={(e) =>
                  onChange({ ...q, timeLimitSec: Number(e.target.value) || 30 })
                }
              />
            </div>
          </div>

          <div>
            <div className="text-xs font-bold uppercase tracking-[0.16em] text-amber">
              Scoring flag
            </div>
            <p className="mt-1 text-xs text-muted">
              Double points or lightning (no speed bonus). Standard uses the
              numbers below.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(["NONE", "DOUBLE", "LIGHTNING"] as QuestionBonus[]).map((flag) => {
                const on = (q.bonus || "NONE") === flag;
                return (
                  <button
                    key={flag}
                    type="button"
                    className="rounded-full px-3 py-1.5 text-sm font-bold"
                    style={
                      on
                        ? { background: "var(--amber)", color: "#1a1200" }
                        : {
                            background: "transparent",
                            color: "var(--amber)",
                            border:
                              "1px solid color-mix(in srgb, var(--amber) 45%, var(--line))",
                          }
                    }
                    onClick={() => onChange({ ...q, bonus: flag })}
                  >
                    {QUESTION_BONUS_LABEL[flag]}
                  </button>
                );
              })}
            </div>
          </div>
          {q.bonus === "LIGHTNING" ? (
            <p className="text-xs text-muted">
              Lightning ignores the speed bonus — a correct answer scores base
              points only.
            </p>
          ) : q.bonus === "DOUBLE" ? (
            <p className="text-xs text-muted">
              Final points (base + speed) are doubled.
            </p>
          ) : null}

          <label className="block space-y-2">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-amber">
              Base points
            </span>
            <input
              type="number"
              min={0}
              max={10000}
              className="field"
              value={q.basePoints}
              onChange={(e) =>
                onChange({ ...q, basePoints: Number(e.target.value) || 0 })
              }
            />
          </label>

          {isReverse && (
            <p className="text-xs text-muted">
              The clip loops backwards until you reveal the answer. Replay on
              the results screen plays it forwards, once.
            </p>
          )}

          {isAudio && !isReverse && !isMixAudio && (
            <div>
              <div className="text-xs font-bold uppercase tracking-[0.16em] text-amber">
                Starting speed
              </div>
              <p className="mt-1 text-xs text-muted">
                How fast the clip starts. It eases down to normal speed as the
                timer runs.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {[
                  { label: "Easy 1.5×", value: 1.5 },
                  { label: "Fast 2×", value: 2 },
                  { label: "Extreme 2.5×", value: 2.5 },
                ].map((opt) => {
                  const on = q.startSpeed === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className="rounded-full px-3 py-1.5 text-sm font-bold"
                      style={
                        on
                          ? { background: "var(--amber)", color: "#1a1200" }
                          : {
                              background: "transparent",
                              color: "var(--amber)",
                              border:
                                "1px solid color-mix(in srgb, var(--amber) 45%, var(--line))",
                            }
                      }
                      onClick={() => onChange({ ...q, startSpeed: opt.value })}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {isSilhouette && (
            <div>
              <div className="text-xs font-bold uppercase tracking-[0.16em] text-amber">
                Starting shape
              </div>
              <p className="mt-1 text-xs text-muted">
                How long the photo stays a solid silhouette before the color
                comes back.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {[
                  { label: "Soft", value: 6 },
                  { label: "Heavy", value: 10 },
                  { label: "Extreme", value: 16 },
                ].map((opt) => {
                  const on = q.startZoom === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className="rounded-full px-3 py-1.5 text-sm font-bold"
                      style={
                        on
                          ? { background: "var(--amber)", color: "#1a1200" }
                          : {
                              background: "transparent",
                              color: "var(--amber)",
                              border:
                                "1px solid color-mix(in srgb, var(--amber) 45%, var(--line))",
                            }
                      }
                      onClick={() => onChange({ ...q, startZoom: opt.value })}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {isPictureFinish && (
            <div>
              <div className="text-xs font-bold uppercase tracking-[0.16em] text-amber">
                Starting mosaic
              </div>
              <p className="mt-1 text-xs text-muted">
                How chunky the photo is when the timer starts. It eases to
                sharp as time runs down.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {[
                  { label: "Soft", value: 6 },
                  { label: "Heavy", value: 10 },
                  { label: "Extreme", value: 16 },
                ].map((opt) => {
                  const on = q.startZoom === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className="rounded-full px-3 py-1.5 text-sm font-bold"
                      style={
                        on
                          ? { background: "var(--amber)", color: "#1a1200" }
                          : {
                              background: "transparent",
                              color: "var(--amber)",
                              border:
                                "1px solid color-mix(in srgb, var(--amber) 45%, var(--line))",
                            }
                      }
                      onClick={() => onChange({ ...q, startZoom: opt.value })}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {isZoom && (
            <div>
              <div className="text-xs font-bold uppercase tracking-[0.16em] text-amber">
                Starting zoom
              </div>
              <p className="mt-1 text-xs text-muted">
                How tight the crop is when the timer starts. It zooms out
                steadily as time runs down.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {[
                  { label: "Close", value: 6 },
                  { label: "Tight", value: 10 },
                  { label: "Extreme", value: 16 },
                ].map((opt) => {
                  const on = q.startZoom === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className="rounded-full px-3 py-1.5 text-sm font-bold"
                      style={
                        on
                          ? { background: "var(--amber)", color: "#1a1200" }
                          : {
                              background: "transparent",
                              color: "var(--amber)",
                              border:
                                "1px solid color-mix(in srgb, var(--amber) 45%, var(--line))",
                            }
                      }
                      onClick={() => onChange({ ...q, startZoom: opt.value })}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label className="block space-y-2">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-amber">
              Speed bonus (max points)
            </span>
            <input
              type="number"
              min={0}
              max={10000}
              className="field"
              value={q.timeBonus}
              onChange={(e) =>
                onChange({ ...q, timeBonus: Number(e.target.value) || 0 })
              }
            />
            {q.bonus === "LIGHTNING" ? (
              <span className="block text-xs text-muted">
                Not used on lightning questions.
              </span>
            ) : null}
          </label>

          {qi === 0 && onAllowLateJoinChange && (
            <label className="flex items-start gap-3 pt-1">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-[var(--amber)]"
                checked={!!allowLateJoin}
                onChange={(e) => onAllowLateJoinChange(e.target.checked)}
              />
              <span>
                <span className="block text-sm font-semibold text-amber">
                  Allow late joins
                </span>
                <span className="text-xs text-muted">
                  Players can join after the game has started.
                </span>
              </span>
            </label>
          )}

          {qi === 0 && onTeamModeChange && (
            <label className="flex items-start gap-3 pt-1">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-[var(--amber)]"
                checked={!!teamMode}
                onChange={(e) => onTeamModeChange(e.target.checked)}
              />
              <span>
                <span className="block text-sm font-semibold text-amber">
                  Team night
                </span>
                <span className="text-xs text-muted">
                  Players join a team. The team shares one answer and one score.
                </span>
              </span>
            </label>
          )}

          {qi === 0 && onAllowAnswerChangeChange && (
            <label className="flex items-start gap-3 pt-1">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-[var(--amber)]"
                checked={!!allowAnswerChange}
                onChange={(e) => onAllowAnswerChangeChange(e.target.checked)}
              />
              <span>
                <span className="block text-sm font-semibold text-amber">
                  Allow changing answers
                </span>
                <span className="text-xs text-muted">
                  Players can switch their pick until time is up. Speed bonus
                  is scored from the last tap, not the first.
                </span>
              </span>
            </label>
          )}
        </div>
      </div>
      {showPlayerPreview && (
        <PlayerPhonePreview
          prompt={q.prompt}
          options={q.options}
          timeLimitSec={q.timeLimitSec}
          gameType={gameType}
          typed={q.typed}
          closest={q.closest}
          wager={q.wager}
          roundLabel={
            (q.roundTitle.trim() || previousRoundTitle) || undefined
          }
          questionLabel={`Question ${qi + 1}`}
          bonus={q.bonus}
          onClose={() => setShowPlayerPreview(false)}
        />
      )}
    </div>
  );
}
