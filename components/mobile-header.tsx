import Link from "next/link";
import Image from "next/image";

import { MobileSidebar } from "./mobile-sidebar";

type Props = {
  isAdminUser?: boolean;
};

export const MobileHeader = ({ isAdminUser = false }: Props) => {
  return (
    <nav className="lg:hidden px-4 h-[58px] flex items-center justify-between bg-white/95 backdrop-blur border-b border-slate-200 fixed top-0 w-full z-50">
      <div className="flex items-center gap-x-3">
        <MobileSidebar isAdminUser={isAdminUser} />
        <Link href="/learn" className="flex items-center gap-x-2">
          <Image src="/mascot.svg" height={28} width={28} alt="Lingo" />
          <span className="text-lg font-black text-emerald-700 tracking-tight">
            Lingo
          </span>
        </Link>
      </div>
      <Link
        href="/intelligence"
        className="text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200/80 px-2.5 py-1 rounded-full"
      >
        Insights
      </Link>
    </nav>
  );
};
