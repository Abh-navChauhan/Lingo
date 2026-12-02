import Link from "next/link";
import Image from "next/image";
import { ClerkLoading, ClerkLoaded, UserButton } from "@clerk/nextjs";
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
        "flex h-full lg:w-[224px] lg:fixed left-0 top-0 px-3.5 border-r border-[#E6D5B8]/15 bg-[#163829] text-[#E6D5B8] flex-col justify-between",
        className
      )}
    >
      <div>
        <Link href="/learn" className="block group">
          <div className="pt-6 pl-2.5 pb-7 flex items-center gap-x-2.5">
            <Image
              src="/mascot.svg"
              height={30}
              width={30}
              alt="Lingo"
              className="group-hover:scale-105 transition-transform"
            />
            <span className="font-serif text-2xl font-normal text-[#E6D5B8] tracking-[-0.01em]">
              Lingo
            </span>
          </div>
        </Link>

        <nav className="flex flex-col gap-y-1">
          <SidebarItem label="Learn" href="/learn" icon="learn" />
          <SidebarItem label="Courses" href="/courses" icon="courses" />
          <SidebarItem label="Insights" href="/intelligence" icon="insights" />
          <SidebarItem label="Quests" href="/quests" icon="quests" />
          <SidebarItem label="Leaderboard" href="/leaderboard" icon="leaderboard" />
          <SidebarItem label="Premium" href="/shop" icon="premium" />
        </nav>
      </div>

      <div className="pb-5 space-y-2.5">
        {isAdminUser && (
          <div className="pt-3 border-t border-[#E6D5B8]/15">
            <Link
              href="/admin/analytics"
              className="flex items-center gap-x-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[#E6D5B8]/85 hover:text-[#E6D5B8] hover:bg-[#E6D5B8]/10 transition-colors"
            >
              <ShieldCheck className="h-4 w-4 text-[#E6D5B8] shrink-0" />
              <span>ML Studio</span>
            </Link>
          </div>
        )}

        <div className="px-2.5 py-2 flex items-center gap-x-2.5">
          <ClerkLoading>
            <Loader className="h-5 w-5 text-[#E6D5B8]/60 animate-spin" />
          </ClerkLoading>
          <ClerkLoaded>
            <UserButton afterSignOutUrl="/" />
          </ClerkLoaded>
          <span className="text-xs font-semibold text-[#E6D5B8]/80">Account</span>
        </div>
      </div>
    </aside>
  );
};
