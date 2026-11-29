import Link from "next/link";
import Image from "next/image";

import { Button } from "@/components/ui/button";

export const Promo = () => {
  return (
    <div className="border border-indigo-200/80 rounded-2xl p-4 bg-gradient-to-br from-indigo-50/70 via-white to-white shadow-sm space-y-3.5">
      <div className="space-y-1.5">
        <div className="flex items-center gap-x-2">
          <Image
            src="/unlimited.svg"
            alt="Earned Premium"
            height={24}
            width={24}
          />
          <h3 className="font-extrabold text-base text-slate-800">
            Earn Unlimited Hearts
          </h3>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          Build accuracy and daily consistency to unlock your free Merit Pass.
        </p>
      </div>
      <Button
        asChild
        variant="super"
        className="w-full"
        size="sm"
      >
        <Link href="/shop">
          View Merit Progress
        </Link>
      </Button>
    </div>
  );
};
