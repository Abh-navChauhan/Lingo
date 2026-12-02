"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart2,
  BookOpen,
  Compass,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type IconKey =
  | "learn"
  | "courses"
  | "insights"
  | "quests"
  | "leaderboard"
  | "premium";

const ICONS: Record<IconKey, typeof Compass> = {
  learn: Compass,
  courses: BookOpen,
  insights: BarChart2,
  quests: Target,
  leaderboard: Trophy,
  premium: Sparkles,
};

type Props = {
  label: string;
  href: string;
  icon: IconKey;
};

export const SidebarItem = ({ label, href, icon }: Props) => {
  const pathname = usePathname();
  const active =
    pathname === href || (href !== "/learn" && pathname?.startsWith(`${href}/`));
  const Icon = ICONS[icon];

  return (
    <Button
      variant={active ? "sidebarOutline" : "sidebar"}
      className="justify-start h-10 px-3 text-sm rounded-xl"
      asChild
    >
      <Link href={href} className="flex items-center gap-x-3">
        <Icon
          className={cn(
            "h-[18px] w-[18px] shrink-0",
            active ? "text-[#163829] stroke-[2.4]" : "text-[#E6D5B8]/70 stroke-[2]"
          )}
        />
        <span>{label}</span>
      </Link>
    </Button>
  );
};
