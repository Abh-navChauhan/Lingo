import Link from "next/link";
import Image from "next/image";
import {
  ClerkLoading,
  ClerkLoaded,
  UserButton,
} from "@clerk/nextjs";
import { Loader, ShieldCheck } from "lucide-react";

import { cn } from "@/lib/utils";

import { SidebarItem } from "./sidebar-item";

type Props = {
  className?: string;
  isAdminUser?: boolean;
};

export const Sidebar = ({ className, isAdminUser = false }: Props) => {
  return (
    <aside
      aria-label="Primary Navigation"
      className={cn(
        "flex h-full lg:w-[264px] lg:fixed left-0 top-0 px-4 border-r border-slate-200/80 bg-white flex-col justify-between",
        className,
      )}
    >
      <div>
        <Link href="/learn" className="block group">
          <div className="pt-7 pl-3 pb-6 flex items-center gap-x-3">
            <div className="p-1.5 rounded-2xl bg-emerald-50 border border-emerald-100 group-hover:scale-105 transition-transform">
              <Image src="/mascot.svg" height={34} width={34} alt="Lingo Mascot" />
            </div>
            <div>
              <h1 className="text-xl font-black text-emerald-700 tracking-tight leading-none">
                Lingo
              </h1>
              <p className="text-[11px] font-semibold text-slate-400 mt-0.5">
                Adaptive Spanish
              </p>
            </div>
          </div>
        </Link>

        <nav className="flex flex-col gap-y-1.5">
          <SidebarItem
            label="Learn"
            href="/learn"
            iconSrc="/learn.svg"
          />
          <SidebarItem
            label="Insights"
            href="/intelligence"
            iconName="insights"
          />
          <SidebarItem
            label="Courses"
            href="/courses"
            iconName="courses"
          />
          <SidebarItem
            label="Leaderboard"
            href="/leaderboard"
            iconSrc="/leaderboard.svg"
          />
          <SidebarItem
            label="Quests"
            href="/quests"
            iconSrc="/quests.svg"
          />
          <SidebarItem
            label="Earn Premium"
            href="/shop"
            iconSrc="/shop.svg"
          />
        </nav>
      </div>

      <div className="pb-5 space-y-3">
        {isAdminUser && (
          <div className="pt-3 border-t border-slate-100">
            <p className="px-3 pb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Instructor Workspace
            </p>
            <Link
              href="/admin/analytics"
              className="flex items-center gap-x-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-indigo-700 bg-indigo-50/70 hover:bg-indigo-100/80 border border-indigo-200/70 transition-colors"
            >
              <ShieldCheck className="h-4 w-4 text-indigo-600 shrink-0" />
              <span>Admin ML Studio</span>
            </Link>
          </div>
        )}

        <div className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between">
          <div className="flex items-center gap-x-2.5">
            <ClerkLoading>
              <Loader className="h-5 w-5 text-muted-foreground animate-spin" />
            </ClerkLoading>
            <ClerkLoaded>
              <UserButton afterSignOutUrl="/" />
            </ClerkLoaded>
            <span className="text-xs font-bold text-slate-600">Account</span>
          </div>
        </div>
      </div>
    </aside>
  );
};
