import Image from "next/image";
import Link from "next/link";
import {
  ClerkLoaded,
  ClerkLoading,
  SignInButton,
  SignUpButton,
  SignedIn,
  SignedOut,
} from "@clerk/nextjs";

import { SPANISH_CURRICULUM_SPEC } from "@/lib/curriculum-seed";
import { HeroFlashcards } from "./hero-flashcards";
import {
  LiveLessonSpecimen,
  type SpecimenQuestion,
} from "./live-lesson-specimen";

export default function Home() {
  const spanishCourse = SPANISH_CURRICULUM_SPEC[0];

  // Authentic specimen questions pulled directly from SPANISH_CURRICULUM_SPEC
  const easySample = spanishCourse.units[0].lessons[0].challenges[1]; // "the woman" (Easy, illustrated)
  const mediumSample = spanishCourse.units[2].lessons[0].challenges[3]; // "the milk" (Medium, illustrated)
  const hardSample = spanishCourse.units[2].lessons[4].challenges[6]; // "A table for two" (Hard, pure text)

  const specimenQuestions: SpecimenQuestion[] = [
    {
      id: 101,
      unitTitle: spanishCourse.units[0].title,
      lessonTitle: spanishCourse.units[0].lessons[0].title,
      tier: "Easy",
      prompt: easySample.question,
      options: easySample.options.map((o) => ({
        text: o.text,
        correct: o.correct,
        imageSrc: o.imageSrc ?? null,
        audioSrc: o.audioSrc ?? null,
      })),
    },
    {
      id: 102,
      unitTitle: spanishCourse.units[2].title,
      lessonTitle: spanishCourse.units[2].lessons[0].title,
      tier: "Medium",
      prompt: mediumSample.question,
      options: mediumSample.options.map((o) => ({
        text: o.text,
        correct: o.correct,
        imageSrc: o.imageSrc ?? null,
        audioSrc: o.audioSrc ?? null,
      })),
    },
    {
      id: 103,
      unitTitle: spanishCourse.units[2].title,
      lessonTitle: spanishCourse.units[2].lessons[4].title,
      tier: "Hard",
      prompt: `Translate ${hardSample.question}`,
      options: hardSample.options.map((o) => ({
        text: o.text,
        correct: o.correct,
        imageSrc: null,
        audioSrc: null,
      })),
    },
  ];

  const totalLessons = spanishCourse.units.reduce(
    (sum, unit) => sum + unit.lessons.length,
    0
  );

  return (
    <div className="w-full bg-[#163829] text-[#E6D5B8]">
      {/* ================================================================
          HERO — DEEP FOREST GREEN BACKGROUND & WARM BEIGE TYPOGRAPHY + CARDS
         ================================================================ */}
      <section className="relative overflow-x-clip bg-[#163829] text-[#E6D5B8]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 pt-12 pb-16 lg:pt-16 lg:pb-24">
          {/* Top Editorial Index Line */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-8 lg:pb-6 text-xs font-semibold tracking-[0.14em] uppercase text-[#E6D5B8]/65">
            <span>
              Spanish · {spanishCourse.units.length} Units · {totalLessons} Lessons
            </span>
            <span>Adaptive Pacing &amp; Spaced Review</span>
          </div>

          {/* Asymmetric Upper Composition: Monumental Headline + Overlapping 3D Floating Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center">
            <div className="lg:col-span-7">
              <h1
                className="font-serif text-[48px] sm:text-[68px] lg:text-[86px] font-normal text-[#E6D5B8] tracking-[-0.02em] leading-[0.98]"
              >
                Spanish that <em className="italic font-normal">stays</em> with you.
              </h1>
            </div>

            <div className="lg:col-span-5 flex items-center justify-center">
              <HeroFlashcards />
            </div>
          </div>

          {/* Asymmetric 3-Part Editorial Ledger Below Hairline */}
          <div className="mt-10 lg:mt-14 pt-8 border-t border-[#E6D5B8]/20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-end">
            <div className="lg:col-span-5 space-y-6">
              <p className="text-base sm:text-lg text-[#E6D5B8]/85 leading-relaxed max-w-md">
                Learn at your own pace, practise what matters, and build vocabulary that actually sticks.
              </p>

              <div className="flex flex-wrap items-center gap-5 pt-1">
                <ClerkLoading>
                  <span className="text-xs text-[#E6D5B8]/55">
                    Preparing session…
                  </span>
                </ClerkLoading>
                <ClerkLoaded>
                  <SignedOut>
                    <SignUpButton
                      mode="modal"
                      afterSignInUrl="/learn"
                      afterSignUpUrl="/learn"
                    >
                      <button
                        type="button"
                        className="px-7 py-3.5 text-xs font-bold tracking-[0.12em] uppercase bg-[#E6D5B8] text-[#163829] hover:bg-[#E6D5B8]/90 transition-colors"
                      >
                        Start learning
                      </button>
                    </SignUpButton>
                    <SignInButton
                      mode="modal"
                      afterSignInUrl="/learn"
                      afterSignUpUrl="/learn"
                    >
                      <button
                        type="button"
                        className="text-xs font-bold tracking-[0.1em] uppercase text-[#E6D5B8]/85 hover:text-[#E6D5B8] underline underline-offset-4 decoration-[#E6D5B8]/40 hover:decoration-[#E6D5B8] transition-colors"
                      >
                        Continue existing account
                      </button>
                    </SignInButton>
                  </SignedOut>
                  <SignedIn>
                    <Link
                      href="/learn"
                      className="inline-block px-7 py-3.5 text-xs font-bold tracking-[0.12em] uppercase bg-[#E6D5B8] text-[#163829] hover:bg-[#E6D5B8]/90 transition-colors"
                    >
                      Continue learning →
                    </Link>
                  </SignedIn>
                </ClerkLoaded>
              </div>
            </div>

            {/* Mascot Editorial Signature */}
            <div className="lg:col-span-4 flex items-center gap-x-5 lg:border-l border-[#E6D5B8]/15 lg:pl-8">
              <Image
                src="/mascot.svg"
                alt="Lingo Mascot"
                height={62}
                width={62}
                className="shrink-0"
              />
              <div className="space-y-1">
                <p
                  className="text-xl italic text-[#E6D5B8]"
                  style={{ fontFamily: "var(--font-editorial), Georgia, serif" }}
                >
                  “Un poco cada día.”
                </p>
                <p className="text-xs text-[#E6D5B8]/70">
                  A little every day — no hearts, no lockouts, wrong answers submit honestly.
                </p>
              </div>
            </div>

            {/* Spanish Language Signature */}
            <div className="lg:col-span-3 lg:border-l border-[#E6D5B8]/15 lg:pl-8">
              <div className="flex items-center justify-between gap-3 text-sm font-bold text-[#E6D5B8]">
                <span className="inline-flex items-center gap-x-2.5">
                  <Image
                    src="/es.svg"
                    alt="Spanish"
                    width={24}
                    height={18}
                    className="object-cover"
                  />
                  Spanish
                </span>
                <span className="font-mono text-[11px] tracking-[0.12em] text-[#E6D5B8]/75">
                  ACTIVE
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================
          INTERACTIVE REAL PRODUCT SPECIMEN (DEEP FOREST GREEN)
         ================================================================ */}
      <section
        id="practice"
        className="bg-[#163829] text-[#E6D5B8] py-20 lg:py-28 border-t border-[#E6D5B8]/15"
      >
        <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-16">
          <LiveLessonSpecimen questions={specimenQuestions} />

          {/* Quiet Closing Invitation Before Footer */}
          <div className="pt-12 border-t border-[#E6D5B8]/15 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <p className="font-serif text-2xl sm:text-3xl font-normal text-[#E6D5B8] max-w-xl leading-snug">
              Ready for five quiet minutes of Spanish?
            </p>
            <ClerkLoaded>
              <SignedIn>
                <Link
                  href="/learn"
                  className="inline-block px-7 py-3.5 text-xs font-bold tracking-[0.12em] uppercase bg-[#E6D5B8] text-[#163829] hover:bg-[#E6D5B8]/90 transition-colors shrink-0"
                >
                  Open your lessons →
                </Link>
              </SignedIn>
              <SignedOut>
                <SignUpButton
                  mode="modal"
                  afterSignInUrl="/learn"
                  afterSignUpUrl="/learn"
                >
                  <button
                    type="button"
                    className="px-7 py-3.5 text-xs font-bold tracking-[0.12em] uppercase bg-[#E6D5B8] text-[#163829] hover:bg-[#E6D5B8]/90 transition-colors shrink-0"
                  >
                    Start learning →
                  </button>
                </SignUpButton>
              </SignedOut>
            </ClerkLoaded>
          </div>
        </div>
      </section>
    </div>
  );
}
