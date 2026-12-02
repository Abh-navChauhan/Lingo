"use client";

import { toast } from "sonner";
import Image from "next/image";
import Link from "next/link";
import { useTransition } from "react";
import { Sparkles, Trophy, Brain, CheckCircle2, ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { POINTS_TO_REFILL } from "@/constants";
import { refillHearts } from "@/actions/user-progress";
import { claimEarnedPremium } from "@/actions/user-subscription";
import { userEarnedPremium } from "@/db/schema";
import type { MeritPremiumEvaluation } from "@/lib/merit-premium";

type Props = {
  hearts: number;
  points: number;
  hasActiveSubscription: boolean;
  hasLegacyUnverifiedRow?: boolean;
  earnedPremium: typeof userEarnedPremium.$inferSelect | null;
  meritEvaluation: MeritPremiumEvaluation;
};

export const Items = ({
  hearts,
  points,
  hasActiveSubscription,
  hasLegacyUnverifiedRow = false,
  earnedPremium,
  meritEvaluation,
}: Props) => {
  const [pending, startTransition] = useTransition();

  const onRefillHearts = () => {
    if (pending || hearts === 5 || points < POINTS_TO_REFILL) {
      return;
    }

    startTransition(() => {
      refillHearts()
        .then(() => toast.success("Hearts refilled!"))
        .catch(() => toast.error("Something went wrong"));
    });
  };

  const onClaimPremium = () => {
    startTransition(() => {
      claimEarnedPremium()
        .then((res) => {
          if (res?.error) {
            toast.error("You have not yet reached the required merit eligibility benchmarks.");
          } else {
            toast.success("Congratulations! Earned Premium access unlocked!");
          }
        })
        .catch(() => toast.error("Failed to activate premium pass."));
    });
  };

  const progressPct = meritEvaluation.progressPercentage;
  const isEligible = meritEvaluation.isEligible;
  const expiresAt = hasActiveSubscription ? earnedPremium?.expiresAt : null;
  const daysRemaining = expiresAt
    ? Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
    : 0;

  return (
    <ul className="w-full flex flex-col gap-y-6">
      {/* Merit-Based 'Earn Your Premium' Card */}
      <div className="w-full p-6 border border-[#163829]/15 rounded-3xl bg-[#EFE3CE] shadow-sm flex flex-col gap-y-4">
        <div className="flex items-start justify-between gap-x-4">
          <div className="flex items-center gap-x-3">
            <div className="p-3 bg-[#163829] rounded-2xl text-[#E6D5B8] shadow-sm">
              <Sparkles className="h-7 w-7" />
            </div>
            <div>
              <h2 className="font-serif text-[26px] font-normal text-[#163829] tracking-[-0.01em] flex items-center gap-x-2">
                Merit Premium Pass
                {hasActiveSubscription && (
                  <span className="font-sans text-xs bg-[#163829] text-[#E6D5B8] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                    Active
                  </span>
                )}
              </h2>
              <p className="text-sm text-black/65">
                100% Free · Powered by Statistical Machine Learning
              </p>
            </div>
          </div>
          <Image
            src="/unlimited.svg"
            alt="Unlimited"
            height={50}
            width={50}
          />
        </div>

        {/* Status display */}
        {hasActiveSubscription ? (
          <div className="bg-[#E6D5B8] border border-[#163829]/20 rounded-2xl p-4 flex flex-col gap-y-2">
            <div className="flex items-center gap-x-2 text-[#163829] font-bold">
              <Trophy className="h-5 w-5 text-[#163829]" />
              <span>{earnedPremium?.tier || meritEvaluation.tier} Active</span>
            </div>
            <p className="text-sm text-black/80">
              {daysRemaining} days remaining · Full Unlimited Hearts &amp; Adaptive Review unlocked.
            </p>
            <p className="text-xs text-black/65 italic">
              {meritEvaluation.explanation}
            </p>
          </div>
        ) : isEligible ? (
          <div className="bg-[#E6D5B8] border border-[#163829]/25 rounded-2xl p-4 flex flex-col gap-y-3">
            <div className="flex items-center gap-x-2 text-[#163829] font-bold">
              <CheckCircle2 className="h-5 w-5 text-[#163829]" />
              <span>You have qualified for free Merit Premium!</span>
            </div>
            <p className="text-sm text-black/80">
              {meritEvaluation.explanation} Click below to activate your {meritEvaluation.durationDays}-day pass.
            </p>
            <Button
              onClick={onClaimPremium}
              disabled={pending}
              variant="secondary"
              className="font-bold tracking-wide w-full rounded-full"
            >
              Claim My Free Premium Pass
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-y-3">
            {hasLegacyUnverifiedRow && (
              <div className="bg-[#E6D5B8] border border-[#163829]/25 rounded-xl p-3 text-xs text-black/80">
                An earlier database entitlement record is pending cleanup and is not treated as an active pass because the observed requirements below are not yet met.
              </div>
            )}
            <div className="flex items-center justify-between text-sm font-bold text-black">
              <span>Progress towards Unlocking:</span>
              <span className="text-[#163829]">{progressPct}%</span>
            </div>
            <div className="w-full bg-[#163829]/15 h-3 rounded-full overflow-hidden">
              <div
                className="bg-[#163829] h-full rounded-full transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="bg-[#E6D5B8] border border-[#163829]/15 rounded-xl p-3 text-xs text-black/75 flex flex-col gap-y-1.5">
              <p className="font-bold text-black">Qualification Benchmarks (Observed Data Only):</p>
              {meritEvaluation.criteria.map((criterion) => (
                <div key={criterion.key} className="flex items-start gap-x-2">
                  <span className={criterion.passed ? "text-[#163829] font-bold" : "text-black/40"}>
                    {criterion.passed ? "✓" : "○"}
                  </span>
                  <span>
                    {criterion.description} — <strong className="text-black">{criterion.value}</strong>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Benefits List */}
        <div className="border-t border-[#163829]/15 pt-3 flex flex-col gap-y-2">
          <p className="text-xs uppercase font-bold text-black/55 tracking-wider">
            Benefits You Can Earn:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-black/80">
            <div className="flex items-center gap-x-2">
              <span className="text-[#163829] font-bold">✓</span>
              <span>Unlimited Hearts &amp; practice</span>
            </div>
            <div className="flex items-center gap-x-2">
              <span className="text-[#163829] font-bold">✓</span>
              <span>Personalised ML review drills</span>
            </div>
            <div className="flex items-center gap-x-2">
              <span className="text-[#163829] font-bold">✓</span>
              <span>Legendary Challenge modules</span>
            </div>
            <div className="flex items-center gap-x-2">
              <span className="text-[#163829] font-bold">✓</span>
              <span>Zero paywalls or subscriptions</span>
            </div>
          </div>
        </div>

        <Link href="/intelligence">
          <Button variant="ghost" className="w-full text-[#163829] font-bold text-sm gap-x-2">
            <Brain className="h-4 w-4" />
            View My Learning Intelligence Dashboard
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>
    </ul>
  );
};
