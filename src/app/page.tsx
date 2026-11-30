"use client";

import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import { useBrandOrFallback } from "@/components/BrandProvider";

export default function HomePage() {
  const brand = useBrandOrFallback();

  return (
    <main
      className="relative flex min-h-screen flex-col overflow-x-hidden bg-ink text-chalk"
    >
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-7 md:px-10">
        <BrandMark href="/" size="md" />
        <nav className="flex items-center gap-6 md:gap-8">
          <a
            href="#how-to-play"
            className="text-[11px] font-semibold uppercase tracking-[0.18em] text-chalk hover:opacity-80"
          >
            How to play
          </a>
          <a
            href="#features"
            className="text-[11px] font-semibold uppercase tracking-[0.18em] text-chalk hover:opacity-80"
          >
            Features
          </a>
        </nav>
      </header>

      <section className="relative z-10 flex min-h-[calc(100vh-5.5rem)] flex-col items-center justify-center px-6 pb-36 pt-6 text-center">
        <h1 className="sr-only">{brand.displayName || "Trivia Live"}</h1>
        <div className="anim-rise flex justify-center">
          <BrandMark href={null} size="hero" />
        </div>

        <p className="mt-10 text-lg font-medium leading-relaxed text-chalk md:text-xl">
          {brand.tagline?.trim() ? (
            brand.tagline
          ) : (
            <>
              Live multiplayer trivia.
              <br />
              Real people. Real time.{" "}
              <span className="text-amber">Real fun.</span>
            </>
          )}
        </p>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/join"
            className="inline-flex items-center justify-center rounded-md px-7 py-3 text-sm font-bold uppercase tracking-[0.12em] transition hover:opacity-90"
            style={{
              background: "linear-gradient(180deg, var(--amber-hot), var(--amber))",
              color: "#1a1200",
            }}
          >
            Join a game
          </Link>
          <Link
            href="/admin"
            className="inline-flex items-center justify-center rounded-md border border-line px-7 py-3 text-sm font-bold uppercase tracking-[0.12em] text-chalk transition hover:border-amber"
          >
            Admin
          </Link>
        </div>
      </section>

      {/* Stage + spotlight */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-[58vh] z-0 h-[42vh] min-h-[220px]"
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 55% 70% at 50% 100%, color-mix(in srgb, var(--amber) 35%, transparent) 0%, color-mix(in srgb, var(--amber) 10%, transparent) 35%, transparent 70%)",
          }}
        />
        <svg
          className="absolute bottom-0 left-1/2 h-full w-[140%] max-w-none -translate-x-1/2 opacity-70"
          viewBox="0 0 1200 400"
          preserveAspectRatio="xMidYMax meet"
          fill="none"
        >
          <ellipse cx="600" cy="380" rx="520" ry="28" stroke="color-mix(in srgb, var(--amber) 40%, transparent)" strokeWidth="2" />
          <ellipse cx="600" cy="340" rx="420" ry="40" stroke="color-mix(in srgb, var(--amber) 25%, transparent)" strokeWidth="1.5" />
          <ellipse cx="600" cy="290" rx="300" ry="50" stroke="color-mix(in srgb, var(--amber) 16%, transparent)" strokeWidth="1.5" />
        </svg>
      </div>

      <section id="how-to-play" className="relative z-10 mx-auto w-full max-w-4xl px-6 py-20 md:px-10">
        <h2 className="text-center text-2xl font-bold md:text-3xl">How to play</h2>
        <ol className="mt-10 space-y-8">
          {[
            [
              "Create a game",
              "In Admin, each question is Trivia, Image Zoom, Picture Finish, Silhouette, Guess the Song, Backwards Song, Mix Reveal, Unscramble, or Finish the Line. A night can mix them. Add timers and scoring, or drop in a trivia bank as a named round.",
            ],
            [
              "Open the lobby",
              "Put the host screen on a big display. Players scan the QR or type the join code, then pick a name. Open /watch on a second TV if you want the board without controls.",
            ],
            [
              "Play live",
              "Everyone answers on their phones. Fastest correct answers earn more points. Photos and audio play on the host screen and any watch TVs — phones stay the answer pad.",
            ],
            [
              "Crown a winner",
              "Reveal, standings between rounds, streak callouts, then the podium. Ties share first. Hosts can remove a player for the rest of the night if needed.",
            ],
          ].map(([title, body], i) => (
            <li key={title} className="flex gap-5">
              <span className="display shrink-0 text-3xl font-extrabold text-amber">
                {i + 1}.
              </span>
              <div>
                <h3 className="text-lg font-bold">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  {body}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section id="features" className="relative z-10 mx-auto w-full max-w-5xl px-6 pb-24 md:px-10">
        <h2 className="text-center text-2xl font-bold md:text-3xl">Built for game night</h2>
        <div className="mt-10 grid gap-8 sm:grid-cols-3">
          {[
            [
              "Classic trivia",
              "Multiple choice or True/False. Per-question timers, double-points or lightning flags, and speed scoring. Reusable question banks drop in as a named round.",
            ],
            [
              "Image Zoom",
              "A photo starts cropped in tight on the host screen and opens as the clock runs down.",
            ],
            [
              "Picture Finish",
              "A photo starts as a mosaic on the host screen and sharpens as the clock runs down.",
            ],
            [
              "Guess the Song",
              "A short clip starts sped up on the room speakers and eases to normal speed.",
            ],
            [
              "Backwards Song",
              "A short clip plays backwards on the room speakers. Reveal replays it forwards.",
            ],
            [
              "Mix Reveal",
              "A mix starts with a few instruments on the room speakers and fills in at normal speed.",
            ],
            [
              "Silhouette",
              "A photo starts as a solid shape on the host screen and fills in with color.",
            ],
            [
              "Unscramble",
              "A phrase starts jumbled on the host screen and locks into place as the clock runs down.",
            ],
            [
              "Finish the Line",
              "A lyric or quote appears word by word on the host screen.",
            ],
            [
              "Host on any screen",
              "Lobby QR, live roster, and big-screen boards. A second TV can watch without controls. Export a pack or send a copy to another host.",
            ],
            [
              "Phones as buzzers",
              "Players join with a code and name — no app install. Large-type buttons with colorblind-safe letter chips. Names are filtered for the projector.",
            ],
            [
              "Pace the room",
              "Reveal, between-question standings, named round mini-podiums, then the next question. Streaks of 3+ get a shout-out.",
            ],
          ].map(([title, body]) => (
            <div key={title} className="text-center">
              <div className="text-amber" aria-hidden>
                ★
              </div>
              <h3 className="mt-3 font-bold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                {body}
              </p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
