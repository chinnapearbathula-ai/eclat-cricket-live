"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { BallAnimationEvent } from "@/lib/cricket/animations";

interface BroadcastAnimationOverlayProps {
  event: BallAnimationEvent | null;
}

const PARTICLE_ANGLES = Array.from({ length: 18 }, (_, i) => (i * 20 * Math.PI) / 180);

export function BroadcastAnimationOverlay({
  event,
}: BroadcastAnimationOverlayProps) {
  const reducedMotion = useReducedMotion();

  if (!event) return null;

  const isMajor =
    event.kind === "four" || event.kind === "six" || event.kind === "wicket";

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={event.id}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.22 }}
        className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4"
        aria-live="polite"
      >
        {/* Subtle translucent stadium tint keeping scoreboard visible behind */}
        {isMajor && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className={`absolute inset-0 ${
              event.kind === "wicket"
                ? "bg-[radial-gradient(circle_at_center,rgba(225,29,72,0.34)_0%,rgba(5,8,17,0.58)_55%,rgba(5,8,17,0.35)_100%)]"
                : event.kind === "six"
                  ? "bg-[radial-gradient(circle_at_center,rgba(212,175,55,0.38)_0%,rgba(5,8,17,0.55)_58%,rgba(5,8,17,0.3)_100%)]"
                  : "bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.28)_0%,rgba(212,175,55,0.18)_35%,rgba(5,8,17,0.52)_72%)]"
            }`}
          />
        )}

        {/* FOUR CELEBRATION */}
        {event.kind === "four" && (
          <div className="relative flex flex-col items-center justify-center text-center">
            {!reducedMotion && (
              <>
                {/* Glowing boundary pulse ring */}
                <motion.div
                  initial={{ scale: 0.3, opacity: 0.9 }}
                  animate={{ scale: 2.3, opacity: 0 }}
                  transition={{ duration: 1.4, ease: "easeOut" }}
                  className="absolute h-56 w-56 rounded-full border-4 border-emerald-400/70 shadow-[0_0_60px_rgba(16,185,129,0.75)]"
                />
                {/* Flying green & gold particles */}
                {PARTICLE_ANGLES.map((angle, idx) => (
                  <motion.span
                    key={idx}
                    initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
                    animate={{
                      x: Math.cos(angle) * (150 + (idx % 3) * 40),
                      y: Math.sin(angle) * (150 + (idx % 2) * 35),
                      scale: 0,
                      opacity: 0,
                    }}
                    transition={{ duration: 1.3, delay: 0.1, ease: "easeOut" }}
                    className={`absolute h-3 w-3 rounded-full ${
                      idx % 2 === 0
                        ? "bg-emerald-400 shadow-[0_0_12px_#34d399]"
                        : "bg-[#F6DC82] shadow-[0_0_12px_#D4AF37]"
                    }`}
                  />
                ))}
                {/* Cricket ball streaking toward boundary */}
                <motion.div
                  initial={{ x: -240, y: 70, scale: 0.7, opacity: 0 }}
                  animate={{ x: 240, y: -40, scale: 1.1, opacity: [0, 1, 1, 0] }}
                  transition={{ duration: 1.15, ease: "easeOut" }}
                  className="absolute flex items-center"
                >
                  <div className="h-1 w-24 rounded-full bg-gradient-to-r from-transparent via-emerald-400 to-[#F6DC82]" />
                  <div className="h-5 w-5 rounded-full border border-white/60 bg-gradient-to-br from-rose-500 to-rose-800 shadow-[0_0_18px_rgba(244,63,94,0.9)]" />
                </motion.div>
              </>
            )}

            <motion.div
              initial={reducedMotion ? { opacity: 0 } : { scale: 0.25, opacity: 0 }}
              animate={
                reducedMotion
                  ? { opacity: 1 }
                  : { scale: [0.25, 1.15, 0.96, 1], opacity: 1 }
              }
              transition={{ duration: 0.65, ease: "easeOut" }}
              className="relative rounded-3xl border border-emerald-400/50 bg-[#081326]/90 px-10 py-6 backdrop-blur-md shadow-[0_0_70px_rgba(16,185,129,0.45)]"
            >
              <div className="font-mono text-8xl font-black leading-none tracking-tighter text-transparent bg-clip-text bg-gradient-to-b from-[#F6DC82] via-emerald-300 to-emerald-500 drop-shadow-[0_0_30px_rgba(16,185,129,0.7)] sm:text-9xl">
                4
              </div>
              <div className="mt-2 text-3xl font-black tracking-[0.28em] text-[#F6DC82] sm:text-4xl">
                FOUR!
              </div>
              <p className="mt-1 text-xs font-bold uppercase tracking-[0.25em] text-emerald-300">
                {event.sublabel}
              </p>
            </motion.div>
          </div>
        )}

        {/* SIX STADIUM FIREWORKS CELEBRATION */}
        {event.kind === "six" && (
          <div className="relative flex flex-col items-center justify-center text-center">
            {!reducedMotion && (
              <>
                <motion.div
                  initial={{ scale: 0.2, opacity: 1 }}
                  animate={{ scale: 2.8, opacity: 0 }}
                  transition={{ duration: 1.6, ease: "easeOut" }}
                  className="absolute h-64 w-64 rounded-full border-4 border-[#F6DC82] shadow-[0_0_80px_rgba(212,175,55,0.9)]"
                />
                <motion.div
                  initial={{ scale: 0.2, opacity: 0.9 }}
                  animate={{ scale: 2.2, opacity: 0 }}
                  transition={{ duration: 1.4, delay: 0.25, ease: "easeOut" }}
                  className="absolute h-64 w-64 rounded-full border-2 border-amber-300"
                />
                {/* Multi-ring stadium fireworks */}
                {PARTICLE_ANGLES.map((angle, idx) => (
                  <motion.span
                    key={`s1-${idx}`}
                    initial={{ x: 0, y: 0, scale: 1.2, opacity: 1 }}
                    animate={{
                      x: Math.cos(angle) * (190 + (idx % 4) * 35),
                      y: Math.sin(angle) * (190 + (idx % 3) * 30),
                      scale: 0,
                      opacity: 0,
                    }}
                    transition={{ duration: 1.6, delay: 0.08, ease: "easeOut" }}
                    className={`absolute h-3.5 w-3.5 rounded-full ${
                      idx % 3 === 0
                        ? "bg-[#F6DC82] shadow-[0_0_16px_#D4AF37]"
                        : idx % 3 === 1
                          ? "bg-amber-400 shadow-[0_0_16px_#f59e0b]"
                          : "bg-white shadow-[0_0_14px_#ffffff]"
                    }`}
                  />
                ))}
                {/* Cricket ball soaring high into the stadium */}
                <motion.div
                  initial={{ x: -220, y: 120, scale: 0.7, opacity: 0 }}
                  animate={{
                    x: [-220, 0, 230],
                    y: [120, -170, -110],
                    scale: [0.7, 1.3, 0.5],
                    opacity: [0, 1, 1, 0],
                  }}
                  transition={{ duration: 1.6, ease: "easeOut" }}
                  className="absolute"
                >
                  <div className="h-6 w-6 rounded-full border-2 border-[#F6DC82] bg-gradient-to-br from-rose-500 to-rose-900 shadow-[0_0_24px_rgba(212,175,55,1)]" />
                </motion.div>
              </>
            )}

            <motion.div
              initial={reducedMotion ? { opacity: 0 } : { scale: 0.15, rotate: -6, opacity: 0 }}
              animate={
                reducedMotion
                  ? { opacity: 1 }
                  : { scale: [0.15, 1.22, 0.95, 1], rotate: [ -6, 3, 0 ], opacity: 1 }
              }
              transition={{ duration: 0.75, ease: "easeOut" }}
              className="relative rounded-3xl border-2 border-[#D4AF37] bg-gradient-to-b from-[#131F3A]/95 to-[#060B17]/95 px-12 py-7 backdrop-blur-md shadow-[0_0_95px_rgba(212,175,55,0.65)]"
            >
              <div
                className="font-mono text-8xl font-black leading-none tracking-tighter text-[#F6DC82] sm:text-9xl"
                style={{
                  WebkitTextStroke: "2px #D4AF37",
                  textShadow: "0 0 42px rgba(212,175,55,0.9)",
                }}
              >
                6
              </div>
              <div className="mt-2 text-4xl font-black tracking-[0.3em] text-white sm:text-5xl">
                SIX!
              </div>
              <p className="mt-1.5 text-xs font-bold uppercase tracking-[0.28em] text-[#F6DC82]">
                {event.sublabel}
              </p>
            </motion.div>
          </div>
        )}

        {/* WICKET STUMPS SHATTER CELEBRATION */}
        {event.kind === "wicket" && (
          <div className="relative flex flex-col items-center justify-center text-center">
            {!reducedMotion &&
              PARTICLE_ANGLES.map((angle, idx) => (
                <motion.span
                  key={`w-${idx}`}
                  initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
                  animate={{
                    x: Math.cos(angle) * (140 + (idx % 3) * 35),
                    y: Math.sin(angle) * (140 + (idx % 2) * 30),
                    scale: 0,
                    opacity: 0,
                  }}
                  transition={{ duration: 1.2, delay: 0.15, ease: "easeOut" }}
                  className="absolute h-2.5 w-2.5 rounded-full bg-rose-400 shadow-[0_0_12px_#fb7185]"
                />
              ))}

            <motion.div
              initial={reducedMotion ? { opacity: 0 } : { scale: 0.35, opacity: 0 }}
              animate={
                reducedMotion
                  ? { opacity: 1 }
                  : { scale: [0.35, 1.1, 1], opacity: 1 }
              }
              transition={{ duration: 0.55, ease: "easeOut" }}
              className="relative rounded-3xl border-2 border-rose-500/80 bg-gradient-to-b from-[#230914]/95 to-[#09060E]/95 px-10 py-6 backdrop-blur-md shadow-[0_0_85px_rgba(244,63,94,0.55)]"
            >
              {/* Animated SVG Stumps Being Struck */}
              <div className="mx-auto mb-3 flex h-24 w-32 items-end justify-center">
                <svg viewBox="0 0 120 90" className="h-full w-full overflow-visible">
                  {/* Left Stump */}
                  <motion.rect
                    x="36"
                    y="22"
                    width="7"
                    height="62"
                    rx="3"
                    fill="#F6DC82"
                    animate={
                      reducedMotion
                        ? {}
                        : { rotate: [-2, -16], x: [0, -6] }
                    }
                    transition={{ duration: 0.5, delay: 0.15 }}
                    style={{ originX: "39px", originY: "84px" }}
                  />
                  {/* Middle Stump */}
                  <motion.rect
                    x="56"
                    y="22"
                    width="7"
                    height="62"
                    rx="3"
                    fill="#F6DC82"
                    animate={
                      reducedMotion
                        ? {}
                        : { rotate: [0, 32], y: [0, 8] }
                    }
                    transition={{ duration: 0.55, delay: 0.12 }}
                    style={{ originX: "59px", originY: "84px" }}
                  />
                  {/* Right Stump */}
                  <motion.rect
                    x="76"
                    y="22"
                    width="7"
                    height="62"
                    rx="3"
                    fill="#F6DC82"
                    animate={
                      reducedMotion
                        ? {}
                        : { rotate: [0, 22], x: [0, 8] }
                    }
                    transition={{ duration: 0.5, delay: 0.18 }}
                    style={{ originX: "79px", originY: "84px" }}
                  />
                  {/* Flying Bails */}
                  <motion.rect
                    x="37"
                    y="15"
                    width="20"
                    height="4"
                    rx="2"
                    fill="#fb7185"
                    animate={
                      reducedMotion
                        ? {}
                        : { x: -24, y: -26, rotate: -48, opacity: [1, 1, 0] }
                    }
                    transition={{ duration: 0.85, delay: 0.15 }}
                  />
                  <motion.rect
                    x="61"
                    y="15"
                    width="20"
                    height="4"
                    rx="2"
                    fill="#fb7185"
                    animate={
                      reducedMotion
                        ? {}
                        : { x: 26, y: -28, rotate: 54, opacity: [1, 1, 0] }
                    }
                    transition={{ duration: 0.85, delay: 0.15 }}
                  />
                  {/* Striking Cricket Ball */}
                  {!reducedMotion && (
                    <motion.circle
                      cx="60"
                      cy="48"
                      r="7"
                      fill="#e11d48"
                      stroke="#ffffff"
                      strokeWidth="1.5"
                      initial={{ cx: 12, cy: 52, opacity: 1 }}
                      animate={{ cx: 62, cy: 48, opacity: [1, 1, 0] }}
                      transition={{ duration: 0.35 }}
                    />
                  )}
                </svg>
              </div>

              <div className="text-4xl font-black tracking-[0.22em] text-rose-400 sm:text-5xl">
                WICKET!
              </div>
              <div className="mt-1 inline-block rounded-full bg-rose-500 px-3 py-0.5 text-xs font-black tracking-widest text-white">
                OUT!
              </div>
              {event.dismissedName && (
                <p className="mt-2.5 text-lg font-extrabold text-white">
                  {event.dismissedName}
                </p>
              )}
              {event.dismissalTypeLabel && (
                <p className="text-xs font-bold uppercase tracking-widest text-rose-200">
                  {event.dismissalTypeLabel}
                  {event.bowlerName ? ` • b ${event.bowlerName}` : ""}
                </p>
              )}
            </motion.div>
          </div>
        )}

        {/* OTHER RUNS & EXTRAS COMPACT BROADCAST ANIMATIONS (1, 2, 3, 0, WD, NB, B, LB, PEN) */}
        {!isMajor && (
          <motion.div
            initial={
              reducedMotion
                ? { opacity: 0 }
                : event.kind === "run1" || event.kind === "run2" || event.kind === "run3"
                  ? { x: -80, scale: 0.75, opacity: 0 }
                  : { scale: 0.6, opacity: 0 }
            }
            animate={
              reducedMotion
                ? { opacity: 1 }
                : event.kind === "run2"
                  ? { x: [0, 14, -10, 0], scale: 1, opacity: 1 }
                  : event.kind === "run3"
                    ? { x: [0, 20, -14, 10, 0], scale: 1, opacity: 1 }
                    : { x: 0, scale: 1, opacity: 1 }
            }
            exit={{ opacity: 0, scale: 0.85 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className={`rounded-2xl border px-7 py-4 text-center backdrop-blur-md shadow-2xl ${
              event.kind === "wide" || event.kind === "no_ball"
                ? "border-amber-400/60 bg-[#1B1607]/90 text-amber-200"
                : event.kind === "bye" || event.kind === "leg_bye"
                  ? "border-sky-400/60 bg-[#08192A]/90 text-sky-200"
                  : event.kind === "dot"
                    ? "border-[#1C2B4A] bg-[#0B1221]/90 text-slate-200"
                    : "border-[#D4AF37]/60 bg-[#0B1426]/92 text-white"
            }`}
          >
            <div className="font-mono text-5xl font-black leading-none text-[#F6DC82]">
              {event.label}
            </div>
            <div className="mt-1 text-[11px] font-bold uppercase tracking-[0.22em]">
              {event.sublabel}
            </div>
          </motion.div>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
