"use client";

import { toast } from "sonner";
import Image from "next/image";
import Link from "next/link";
import Confetti from "react-confetti";
import { useRouter } from "next/navigation";
import { useState, useTransition, useEffect, useRef } from "react";
import { useAudio, useWindowSize, useMount } from "react-use";
import { Brain, Sparkles, Trophy, ArrowRight, Loader } from "lucide-react";

import { reduceHearts } from "@/actions/user-progress";
import { useHeartsModal } from "@/store/use-hearts-modal";
import { challengeOptions, challenges } from "@/db/schema";
import { usePracticeModal } from "@/store/use-practice-modal";
import { upsertChallengeProgress } from "@/actions/challenge-progress";
import { recordLearningSession } from "@/actions/learning-session";
import type { QuestionAttemptInput } from "@/lib/ml-features";
import { formatQuizModelLabel } from "@/lib/ml-analytics-display.mjs";
import {
  classifyChallengeDifficulty,
  selectNextAdaptiveChallenge,
  updateDifficultyAfterAnswer,
  type DifficultyState,
  type DifficultyTier,
} from "@/lib/adaptive-engine";

import { Header } from "./header";
import { Footer } from "./footer";
import { Challenge } from "./challenge";
import { ResultCard } from "./result-card";
import { QuestionBubble } from "./question-bubble";
import { Button } from "@/components/ui/button";

type LessonChallengeItem = typeof challenges.$inferSelect & {
  completed: boolean;
  challengeOptions: typeof challengeOptions.$inferSelect[];
};

type Props = {
  initialPercentage: number;
  initialHearts: number;
  initialLessonId: number;
  initialLessonChallenges: LessonChallengeItem[];
  userSubscription: {
    isActive: boolean;
  } | null;
  initialDifficulty?: DifficultyTier;
  initialDifficultyReason?: string;
  dueChallengeIds?: number[];
  masteredChallengeIds?: number[];
  isRevisionMode?: boolean;
};

function buildInitialSessionPool(
  allChallenges: LessonChallengeItem[],
  initialPercentage: number,
  isRevisionMode: boolean,
  dueChallengeIds: number[],
  masteredChallengeIds: number[]
): LessonChallengeItem[] {
  if (initialPercentage < 100) {
    const uncompleted = allChallenges.filter((challenge) => !challenge.completed);
    return uncompleted.length > 0 ? uncompleted : allChallenges;
  }

  if (isRevisionMode) {
    const dueSet = new Set(dueChallengeIds);
    const masteredSet = new Set(masteredChallengeIds);
    const prioritized = allChallenges.filter(
      (challenge) => dueSet.has(challenge.id) || !masteredSet.has(challenge.id)
    );
    if (prioritized.length > 0) {
      return prioritized;
    }
  }

  return allChallenges;
}

export const Quiz = ({
  initialPercentage,
  initialHearts,
  initialLessonId,
  initialLessonChallenges,
  userSubscription,
  initialDifficulty = "Easy",
  initialDifficultyReason = "Starting gently at Easy difficulty.",
  dueChallengeIds = [],
  masteredChallengeIds = [],
  isRevisionMode = false,
}: Props) => {
  const { open: openHeartsModal } = useHeartsModal();
  const { open: openPracticeModal } = usePracticeModal();

  useMount(() => {
    if (initialPercentage === 100 && !isRevisionMode) {
      openPracticeModal();
    }
  });

  const { width, height } = useWindowSize();
  const router = useRouter();

  const [finishAudio] = useAudio({ src: "/finish.mp3", autoPlay: true });
  const [correctAudio, _c, correctControls] = useAudio({ src: "/correct.wav" });
  const [incorrectAudio, _i, incorrectControls] = useAudio({ src: "/incorrect.wav" });
  const [pending, startTransition] = useTransition();

  const [lessonId] = useState(initialLessonId);
  const [hearts, setHearts] = useState(initialHearts);
  const [percentage, setPercentage] = useState(() => {
    return initialPercentage === 100 ? 0 : initialPercentage;
  });
  const [challengesList] = useState(initialLessonChallenges);
  const [sessionPool] = useState<LessonChallengeItem[]>(() =>
    buildInitialSessionPool(
      initialLessonChallenges,
      initialPercentage,
      isRevisionMode,
      dueChallengeIds,
      masteredChallengeIds
    )
  );
  const [difficultyState, setDifficultyState] = useState<DifficultyState>(() => ({
    difficulty: initialDifficulty,
    consecutiveCorrect: 0,
    consecutiveMistakes: 0,
    recentAnswers: [],
    reason: initialDifficultyReason,
  }));
  const [initialAdaptivePick] = useState(() =>
    selectNextAdaptiveChallenge(
      sessionPool,
      initialDifficulty,
      dueChallengeIds,
      masteredChallengeIds
    )
  );
  const [remainingChallengeIds, setRemainingChallengeIds] = useState<number[]>(() =>
    sessionPool.map((challenge) => challenge.id)
  );
  const [currentChallengeId, setCurrentChallengeId] = useState<number | null>(
    () => initialAdaptivePick.challenge?.id ?? null
  );
  const [isRevisionSelection, setIsRevisionSelection] = useState<boolean>(
    () => initialAdaptivePick.isRevisionItem
  );

  const [selectedOption, setSelectedOption] = useState<number>();
  const [status, setStatus] = useState<"correct" | "wrong" | "none">("none");

  // Telemetry tracking for Statistical Machine Learning analysis
  const [sessionKey] = useState<string>(() =>
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  );
  const [sessionStartTime] = useState<number>(() => Date.now());
  const questionStartRef = useRef<number>(Date.now());
  const challengeStartRef = useRef<number>(Date.now());
  const latestOutcomeRef = useRef<{
    challengeId: number;
    isFirstTryCorrect: boolean;
    responseTimeMs: number;
  } | null>(null);
  const [questionAttemptsLog, setQuestionAttemptsLog] = useState<QuestionAttemptInput[]>([]);
  const [challengeAttemptCounts, setChallengeAttemptCounts] = useState<Record<number, number>>({});
  const [attemptCount, setAttemptCount] = useState<number>(1);
  const [correctChallengesCount, setCorrectChallengesCount] = useState<number>(0);
  const [mistakeChallengeIds, setMistakeChallengeIds] = useState<number[]>([]);
  const [hasRecordedSession, setHasRecordedSession] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [mlResult, setMlResult] = useState<any>(null);

  const challenge =
    sessionPool.find((item) => item.id === currentChallengeId) ?? undefined;
  const options = challenge?.challengeOptions ?? [];

  // Reset per-question timers whenever the active challenge changes
  useEffect(() => {
    const now = Date.now();
    questionStartRef.current = now;
    challengeStartRef.current = now;
    latestOutcomeRef.current = null;
  }, [currentChallengeId]);

  // When all challenges are finished, trigger real-time ML inference
  useEffect(() => {
    if (!challenge && !hasRecordedSession) {
      setHasRecordedSession(true);
      setIsAnalyzing(true);

      const elapsedSeconds = Math.max(2, Math.round((Date.now() - sessionStartTime) / 1000));
      const uniqueAttemptedIds = Array.from(
        new Set(questionAttemptsLog.map((attempt) => attempt.challengeId))
      );
      const mistakeIds = new Set(
        questionAttemptsLog
          .filter((attempt) => !attempt.isCorrect)
          .map((attempt) => attempt.challengeId)
      );
      // Session first-attempt accuracy numerator/denominator only from actual attempts in this session
      const firstTryCorrectInSession = uniqueAttemptedIds.filter(
        (id) => !mistakeIds.has(id)
      ).length;
      const validMs = questionAttemptsLog
        .map((a) => a.responseTimeMs)
        .filter((ms) => Number.isFinite(ms) && ms > 0 && ms <= 300_000);
      const avgResponseTime =
        validMs.length > 0
          ? Number((validMs.reduce((a, b) => a + b, 0) / (validMs.length * 1000)).toFixed(2))
          : Math.round((elapsedSeconds / Math.max(1, uniqueAttemptedIds.length || challengesList.length)) * 10) / 10;

      recordLearningSession({
        sessionKey,
        lessonId,
        totalChallenges: challengesList.length,
        attemptedChallenges: uniqueAttemptedIds.length,
        correctChallenges: firstTryCorrectInSession,
        attempts: attemptCount,
        avgResponseTime,
        questionAttempts: questionAttemptsLog,
      })
        .then((data) => {
          setMlResult(data);
          setIsAnalyzing(false);
        })
        .catch((err) => {
          console.error("Session recording error:", err);
          setIsAnalyzing(false);
        });
    }
  }, [
    challenge,
    hasRecordedSession,
    sessionKey,
    lessonId,
    challengesList.length,
    mistakeChallengeIds,
    attemptCount,
    sessionStartTime,
    questionAttemptsLog,
  ]);

  const onNext = () => {
    if (!challenge) return;

    const signal = latestOutcomeRef.current ?? {
      challengeId: challenge.id,
      isFirstTryCorrect: !mistakeChallengeIds.includes(challenge.id),
      responseTimeMs: Math.max(100, Date.now() - challengeStartRef.current),
    };

    const nextDifficulty = updateDifficultyAfterAnswer(difficultyState, signal);
    const nextRemainingIds = remainingChallengeIds.filter((id) => id !== challenge.id);
    const remainingPool = sessionPool.filter((item) =>
      nextRemainingIds.includes(item.id)
    );
    const nextPick = selectNextAdaptiveChallenge(
      remainingPool,
      nextDifficulty.difficulty,
      dueChallengeIds,
      masteredChallengeIds
    );

    setDifficultyState(nextDifficulty);
    setRemainingChallengeIds(nextRemainingIds);
    setCurrentChallengeId(nextPick.challenge?.id ?? null);
    setIsRevisionSelection(nextPick.isRevisionItem);
  };

  const onSelect = (id: number) => {
    if (status !== "none") return;
    setSelectedOption(id);
  };

  const onContinue = () => {
    if (!selectedOption || !challenge) return;
    const activeChallenge = challenge;

    if (status === "wrong") {
      setStatus("none");
      setSelectedOption(undefined);
      setAttemptCount((prev) => prev + 1);
      questionStartRef.current = Date.now();
      return;
    }

    if (status === "correct") {
      onNext();
      setStatus("none");
      setSelectedOption(undefined);
      return;
    }

    const correctOption = options.find((option) => option.correct);
    const chosenOption = options.find((option) => option.id === selectedOption);

    if (!correctOption || !chosenOption) {
      return;
    }

    const responseTimeMs = Math.max(100, Date.now() - questionStartRef.current);
    const nextAttemptNum = (challengeAttemptCounts[activeChallenge.id] ?? 0) + 1;
    const isCorrectAttempt = correctOption.id === selectedOption;

    if (isCorrectAttempt) {
      startTransition(() => {
        upsertChallengeProgress(activeChallenge.id)
          .then((response) => {
            if (response?.error === "hearts") {
              openHeartsModal();
              return;
            }

            setChallengeAttemptCounts((prev) => ({
              ...prev,
              [activeChallenge.id]: nextAttemptNum,
            }));
            setQuestionAttemptsLog((prev) => [
              ...prev,
              {
                challengeId: activeChallenge.id,
                submittedAnswer: chosenOption.text,
                isCorrect: true,
                responseTimeMs,
                attemptNumber: nextAttemptNum,
                hintsUsed: 0,
                answeredAt: new Date().toISOString(),
              },
            ]);

            latestOutcomeRef.current = {
              challengeId: activeChallenge.id,
              isFirstTryCorrect:
                nextAttemptNum === 1 && !mistakeChallengeIds.includes(activeChallenge.id),
              responseTimeMs: Math.max(100, Date.now() - challengeStartRef.current),
            };

            const progressStep =
              initialPercentage === 100
                ? 100 / Math.max(1, sessionPool.length)
                : 100 / Math.max(1, challengesList.length);

            correctControls.play();
            setStatus("correct");
            setPercentage((prev) => Math.min(100, prev + progressStep));
            setCorrectChallengesCount((prev) => prev + 1);

            // This is a practice
            if (initialPercentage === 100) {
              setHearts((prev) => Math.min(prev + 1, 5));
            }
          })
          .catch(() => toast.error("Something went wrong. Please try again."));
      });
    } else {
      startTransition(() => {
        reduceHearts(activeChallenge.id)
          .then((response) => {
            if (response?.error === "hearts") {
              openHeartsModal();
              return;
            }

            setChallengeAttemptCounts((prev) => ({
              ...prev,
              [activeChallenge.id]: nextAttemptNum,
            }));
            setQuestionAttemptsLog((prev) => [
              ...prev,
              {
                challengeId: activeChallenge.id,
                submittedAnswer: chosenOption.text,
                isCorrect: false,
                responseTimeMs,
                attemptNumber: nextAttemptNum,
                hintsUsed: 0,
                answeredAt: new Date().toISOString(),
              },
            ]);

            incorrectControls.play();
            setStatus("wrong");
            setMistakeChallengeIds((prev) => 
              prev.includes(activeChallenge.id) ? prev : [...prev, activeChallenge.id]
            );

            if (!response?.error) {
              setHearts((prev) => Math.max(prev - 1, 0));
            }
          })
          .catch(() => toast.error("Something went wrong. Please try again."));
      });
    }
  };

  if (!challenge) {
    return (
      <>
        {finishAudio}
        <Confetti
          width={width}
          height={height}
          recycle={false}
          numberOfPieces={500}
          tweenDuration={10000}
        />
        <div className="flex flex-col gap-y-4 lg:gap-y-6 max-w-xl mx-auto text-center items-center justify-center min-h-[85vh] py-8 px-4">
          <Image
            src="/finish.svg"
            alt="Finish"
            className="hidden lg:block"
            height={80}
            width={80}
          />
          <Image
            src="/finish.svg"
            alt="Finish"
            className="block lg:hidden"
            height={45}
            width={45}
          />
          <h1 className="text-xl lg:text-3xl font-bold text-neutral-700">
            Great job! <br /> You&apos;ve completed the lesson.
          </h1>

          <div className="flex items-center gap-x-4 w-full justify-center">
            <ResultCard
              variant="points"
              value={challengesList.length * 10}
            />
            <ResultCard
              variant="hearts"
              value={hearts}
            />
          </div>

          {/* ML ADAPTIVE LEARNING INTELLIGENCE RESULTS CARD */}
          <div className="w-full border-2 border-indigo-200 rounded-3xl p-5 bg-gradient-to-br from-indigo-50/70 via-white to-blue-50/60 shadow-md text-left flex flex-col gap-y-3">
            <div className="flex items-center justify-between border-b pb-2.5">
              <div className="flex items-center gap-x-2">
                <div className="p-2 bg-indigo-600 rounded-xl text-white shadow-sm">
                  <Brain className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-neutral-800 text-sm md:text-base">
                    Statistical ML Evaluation
                  </h3>
                  <p className="text-[11px] text-neutral-500">
                    {formatQuizModelLabel(mlResult?.modelUsed, mlResult?.modelVersion)}
                  </p>
                </div>
              </div>
              {isAnalyzing ? (
                <div className="flex items-center gap-x-1.5 text-xs text-indigo-600 font-bold">
                  <Loader className="h-4 w-4 animate-spin" />
                  <span>Analyzing...</span>
                </div>
              ) : mlResult?.mlServiceStatus === "connected" ? (
                <span className="bg-indigo-600 text-white font-extrabold text-xs px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                  {mlResult.predictedMastery}
                </span>
              ) : (
                <span className="bg-amber-100 text-amber-800 font-extrabold text-xs px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                  Rule-Based Fallback
                </span>
              )}
            </div>

            {isAnalyzing ? (
              <div className="py-4 text-center text-xs text-neutral-500 flex flex-col items-center gap-y-2">
                <Loader className="h-6 w-6 animate-spin text-indigo-600" />
                <span>Computing real session features &amp; running Random Forest + K-Means...</span>
              </div>
            ) : mlResult?.mlServiceStatus === "connected" ? (
              <div className="flex flex-col gap-y-2.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-neutral-700 bg-white p-3 rounded-2xl border">
                  <div>
                    <span className="text-neutral-400 font-extrabold uppercase text-[10px]">
                      {mlResult.isColdStart || (mlResult.completedSessionsCount ?? 0) < 3
                        ? "Provisional Learning Estimate"
                        : "Experimental Learning Estimate"}
                    </span>
                    <p className="text-sm font-black text-indigo-700">
                      {mlResult.predictedMastery}
                    </p>
                    <p className="text-[11px] text-neutral-500 mt-0.5">
                      Session accuracy: {mlResult.accuracyPct}% (
                      {mlResult.sessionAttemptedChallenges ?? challengesList.length} attempted)
                    </p>
                  </div>
                  <div>
                    <span className="text-neutral-400 font-extrabold uppercase text-[10px]">
                      Exploratory Study Pattern
                    </span>
                    {mlResult.studentClusterVisible ? (
                      <>
                        <p className="text-sm font-black text-purple-700 truncate">
                          {mlResult.clusterLabel}
                        </p>
                        <p className="text-[10px] text-neutral-500 mt-0.5">
                          Exploratory summary only (not a fixed learner identity).
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-bold text-neutral-600">
                          Needs More History
                        </p>
                        <p className="text-[10px] text-neutral-500 mt-0.5">
                          Complete 3+ lessons with full history before pattern grouping appears.
                        </p>
                      </>
                    )}
                  </div>
                </div>

                {mlResult.imputedFeatures && mlResult.imputedFeatures.length > 0 && (
                  <div className="bg-amber-50 border border-amber-200 rounded-2xl p-2.5 text-[11px] text-amber-900">
                    <strong>Early Estimate Notice:</strong> More completed sessions across multiple days are needed for a stable learning estimate. Missing prior history was not fabricated.
                  </div>
                )}

                <p className="text-[10px] text-neutral-500 leading-relaxed">
                  Experimental learning estimate generated from a synthetic-trained model and uncalibrated outputs. It does not confirm real-world proficiency or mastery confidence.
                </p>

                {/* Rule-Based Adaptive Recommendation */}
                {mlResult.recommendations && (
                  <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-3 text-emerald-900">
                    <p className="font-extrabold flex items-center gap-x-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                      Rule-Based Next Step:{" "}
                      {mlResult.recommendations.recommended_action.replace(/_/g, " ")}
                    </p>
                    <p className="text-[11px] text-emerald-800 mt-1">
                      {mlResult.recommendations.rationale}
                    </p>
                  </div>
                )}

                {/* Earned Premium Status */}
                {mlResult.activePremium ? (
                  <div className="bg-amber-50 border border-amber-200 rounded-2xl p-2.5 flex items-center gap-x-2 text-amber-900 font-bold">
                    <Trophy className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>Free Merit Premium Active: Unlimited hearts unlocked!</span>
                  </div>
                ) : mlResult.premiumEligibility ? (
                  <div className="flex items-center justify-between bg-neutral-50 border rounded-2xl px-3 py-2 text-neutral-600">
                    <span>Earn-Your-Premium Progress:</span>
                    <span className="font-extrabold text-indigo-600">
                      {mlResult.premiumEligibility.progress_percentage}%
                    </span>
                  </div>
                ) : null}

                <div className="flex items-center justify-between pt-1">
                  <Link
                    href="/intelligence"
                    className="text-indigo-600 font-bold hover:underline flex items-center gap-x-1 text-xs"
                  >
                    View Complete Intelligence Dashboard
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-900 space-y-1">
                <p className="font-bold">
                  Quiz saved ({mlResult?.accuracyPct ?? 0}% accuracy), but Python ML Engine is offline.
                </p>
                <p className="text-[11px] text-amber-800">
                  Start the handwritten SML microservice (`python ml_backend/main.py`) to compute live mastery predictions and K-Means cluster assignments. No placeholder predictions are fabricated.
                </p>
              </div>
            )}
          </div>
        </div>
        <Footer
          lessonId={lessonId}
          status="completed"
          onCheck={() => router.push("/learn")}
        />
      </>
    );
  }

  const title = challenge.type === "ASSIST" 
    ? "Select the correct meaning"
    : challenge.question;
  const questionDifficulty = classifyChallengeDifficulty(challenge);
  const difficultyBadgeStyle =
    difficultyState.difficulty === "Hard"
      ? "bg-indigo-100 text-indigo-800 border-indigo-200"
      : difficultyState.difficulty === "Medium"
      ? "bg-sky-100 text-sky-800 border-sky-200"
      : "bg-emerald-100 text-emerald-800 border-emerald-200";

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      {incorrectAudio}
      {correctAudio}
      <Header
        hearts={hearts}
        percentage={percentage}
        hasActiveSubscription={!!userSubscription?.isActive}
      />
      <div className="flex-1 py-6 px-4 flex items-center justify-center">
        <div
          key={challenge.id}
          className="w-full max-w-[660px] rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-sm flex flex-col gap-y-7 animate-fade-in"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
            <div className="flex items-center gap-x-2">
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-extrabold uppercase tracking-wide ${difficultyBadgeStyle}`}
              >
                {difficultyState.difficulty} Pace
              </span>
              {isRevisionMode || isRevisionSelection ? (
                <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-100 px-2.5 py-0.5 font-bold text-amber-800">
                  Smart Review
                </span>
              ) : (
                <span className="text-[11px] font-semibold text-slate-500">
                  Question: {questionDifficulty}
                </span>
              )}
            </div>
            <span className="text-slate-600 font-medium">{difficultyState.reason}</span>
          </div>

          <h1 className="text-xl lg:text-2xl font-black text-slate-900 tracking-tight leading-snug">
            {title}
          </h1>

          <div>
            {challenge.type === "ASSIST" && (
              <QuestionBubble question={challenge.question} />
            )}
            <Challenge
              options={options}
              onSelect={onSelect}
              status={status}
              selectedOption={selectedOption}
              disabled={pending}
              type={challenge.type}
            />
          </div>
        </div>
      </div>
      <Footer
        disabled={pending || !selectedOption}
        status={status}
        onCheck={onContinue}
      />
    </div>
  );
};
