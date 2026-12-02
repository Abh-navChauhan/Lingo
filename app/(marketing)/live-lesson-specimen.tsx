"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useRef } from "react";

import {
  updateDifficultyAfterAnswer,
  type DifficultyState,
  type DifficultyTier,
} from "@/lib/adaptive-engine";

export interface SpecimenQuestion {
  id: number;
  unitTitle: string;
  lessonTitle: string;
  tier: DifficultyTier;
  prompt: string;
  options: Array<{
    text: string;
    correct: boolean;
    imageSrc: string | null;
    audioSrc: string | null;
  }>;
}

type Props = {
  questions: SpecimenQuestion[];
};

export function LiveLessonSpecimen({ questions }: Props) {
  const [index, setIndex] = useState(0);
  const [selectedText, setSelectedText] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<null | {
    isCorrect: boolean;
    correctText: string;
  }>(null);
  const [difficultyState, setDifficultyState] = useState<DifficultyState>({
    difficulty: "Easy",
    consecutiveCorrect: 0,
    consecutiveMistakes: 0,
    recentAnswers: [],
    reason: "New sessions begin gently on Easy with visual cues.",
  });
  const startRef = useRef<number>(Date.now());

  const current = questions[index];
  if (!current) return null;

  const playAudio = (src: string | null) => {
    if (!src || typeof Audio === "undefined") return;
    try {
      const clip = new Audio(src);
      void clip.play().catch(() => {});
    } catch {
      // Ignore autoplay restrictions
    }
  };

  const handleSelect = (text: string, audioSrc: string | null) => {
    if (submitted) return;
    setSelectedText(text);
    playAudio(audioSrc);
  };

  const handleSubmit = () => {
    if (!selectedText || submitted) return;
    const chosen = current.options.find((o) => o.text === selectedText);
    const correctOpt = current.options.find((o) => o.correct);
    if (!chosen || !correctOpt) return;

    const elapsedMs = Math.max(400, Date.now() - startRef.current);
    const nextState = updateDifficultyAfterAnswer(difficultyState, {
      challengeId: current.id,
      isFirstTryCorrect: chosen.correct,
      responseTimeMs: elapsedMs,
    });

    setDifficultyState(nextState);
    setSubmitted({
      isCorrect: chosen.correct,
      correctText: correctOpt.text,
    });
  };

  const handleNext = () => {
    const nextIdx = (index + 1) % questions.length;
    setIndex(nextIdx);
    setSelectedText(null);
    setSubmitted(null);
    startRef.current = Date.now();
  };

  const showImages = current.tier !== "Hard";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
      {/* Left Editorial Context & Real Adaptive Engine Readout */}
      <div className="lg:col-span-4 space-y-6">
        <div className="space-y-2">
          <p className="text-[11px] font-bold tracking-[0.16em] uppercase text-[#E6D5B8]/55">
            Live Product Specimen
          </p>
          <h2 className="font-serif text-3xl sm:text-4xl font-normal text-[#E6D5B8] tracking-[-0.015em] leading-[1.1]">
            Try a real exercise right here.
          </h2>
        </div>

        <p className="text-sm text-[#E6D5B8]/75 leading-relaxed">
          These three prompts come directly from the Spanish curriculum. Easy and Medium questions pair words with reference illustrations; Hard prompts remove visuals for pure recall.
        </p>

        <div className="pt-5 border-t border-[#E6D5B8]/15 space-y-2.5 text-xs">
          <div className="flex items-center justify-between text-[#E6D5B8]/60">
            <span>Specimen</span>
            <span className="font-mono text-[#E6D5B8]">
              {index + 1} / {questions.length} · {current.tier}
            </span>
          </div>
          <div className="flex items-center justify-between text-[#E6D5B8]/60">
            <span>Adaptive pace engine</span>
            <span className="font-bold text-[#E6D5B8]">
              {difficultyState.difficulty}
            </span>
          </div>
          <p className="text-[#E6D5B8]/70 leading-relaxed pt-1">
            {difficultyState.reason}
          </p>
        </div>
      </div>

      {/* Right Unboxed Architectural Quiz Canvas */}
      <div className="lg:col-span-8 lg:pl-8 lg:border-l border-[#E6D5B8]/15 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#E6D5B8]/60">
          <span>
            {current.unitTitle} — {current.lessonTitle}
          </span>
          <span className="font-mono">
            {showImages ? "With visual reference" : "Pure text recall"}
          </span>
        </div>

        <p className="font-serif text-3xl sm:text-4xl font-normal text-[#E6D5B8] tracking-[-0.015em] leading-tight">
          {current.prompt}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {current.options.map((opt, idx) => {
            const isSelected = selectedText === opt.text;
            const isCorrectReveal = submitted && opt.correct;
            const isWrongChoice = submitted && isSelected && !opt.correct;

            return (
              <button
                key={opt.text}
                type="button"
                onClick={() => handleSelect(opt.text, opt.audioSrc)}
                disabled={Boolean(submitted)}
                className={`text-left border p-5 transition-all duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E6D5B8] ${
                  isSelected || isCorrectReveal
                    ? "bg-[#E6D5B8] text-[#163829] border-[#E6D5B8]"
                    : "bg-transparent text-[#E6D5B8] border-[#E6D5B8]/25 hover:border-[#E6D5B8]/60 hover:bg-[#E6D5B8]/5"
                } ${isWrongChoice ? "opacity-65 line-through" : ""}`}
              >
                {showImages && opt.imageSrc && (
                  <div className="mb-4 h-20 flex items-center justify-center bg-[#E6D5B8] p-2">
                    <Image
                      src={opt.imageSrc}
                      alt={opt.text}
                      width={68}
                      height={68}
                      unoptimized
                      className="h-16 w-16 object-contain"
                    />
                  </div>
                )}

                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-base font-bold">{opt.text}</span>
                  <span
                    className={`text-[11px] font-mono ${
                      isSelected || isCorrectReveal
                        ? "text-[#163829]/60"
                        : "text-[#E6D5B8]/45"
                    }`}
                  >
                    0{idx + 1}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Action & Feedback Strip */}
        <div className="pt-6 border-t border-[#E6D5B8]/15 flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm">
            {!submitted ? (
              <span className="text-[#E6D5B8]/60">
                Choose an option—wrong answers submit cleanly too.
              </span>
            ) : submitted.isCorrect ? (
              <span className="font-semibold text-[#E6D5B8]">
                Correct — recorded for adaptive pace.
              </span>
            ) : (
              <span className="text-[#E6D5B8]/85">
                Submitted. Correct answer:{" "}
                <strong className="text-[#E6D5B8] underline underline-offset-4">
                  {submitted.correctText}
                </strong>
              </span>
            )}
          </div>

          <div className="flex items-center gap-x-4">
            {!submitted ? (
              <button
                type="button"
                disabled={!selectedText}
                onClick={handleSubmit}
                className="px-6 py-2.5 text-xs font-bold tracking-[0.1em] uppercase bg-[#E6D5B8] text-[#163829] hover:bg-[#E6D5B8]/90 disabled:opacity-35 transition-colors"
              >
                Submit answer
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleNext}
                  className="px-6 py-2.5 text-xs font-bold tracking-[0.1em] uppercase bg-[#E6D5B8] text-[#163829] hover:bg-[#E6D5B8]/90 transition-colors"
                >
                  Next question →
                </button>
                <Link
                  href="/learn"
                  className="text-xs font-semibold tracking-[0.08em] uppercase text-[#E6D5B8]/75 hover:text-[#E6D5B8] underline underline-offset-4"
                >
                  Full lesson
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
