import Link from "next/link";
import Image from "next/image";

import { MobileSidebar } from "./mobile-sidebar";

type Props = {
  isAdminUser?: boolean;
};

export const MobileHeader = ({ isAdminUser = false }: Props) => {
  return (
    <nav className="lg:hidden px-4 h-[56px] flex items-center justify-between bg-[#E6D5B8]/95 backdrop-blur border-b border-[#163829]/15 fixed top-0 w-full z-50">
      <div className="flex items-center gap-x-2.5">
        <MobileSidebar isAdminUser={isAdminUser} />
        <Link href="/learn" className="flex items-center gap-x-2">
          <Image src="/mascot.svg" height={26} width={26} alt="Lingo" />
          <span className="font-serif text-2xl font-normal text-[#163829] tracking-[-0.01em]">
            Lingo
          </span>
        </Link>
      </div>
      <Link
        href="/intelligence"
        className="text-xs font-bold text-[#E6D5B8] bg-[#163829] hover:bg-[#1E4B37] px-3 py-1 rounded-full transition-colors"
      >
        Insights
      </Link>
    </nav>
  );
};
