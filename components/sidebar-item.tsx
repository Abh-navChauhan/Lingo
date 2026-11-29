"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { BookOpen, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";

type Props = {
  label: string;
  iconSrc?: string;
  iconName?: "insights" | "courses";
  href: string;
};

export const SidebarItem = ({
  label,
  iconSrc,
  iconName,
  href,
}: Props) => {
  const pathname = usePathname();
  const active = pathname === href || (href !== "/learn" && pathname?.startsWith(`${href}/`));

  return (
    <Button
      variant={active ? "sidebarOutline" : "sidebar"}
      className="justify-start h-12 px-3.5 text-sm font-bold"
      asChild
    >
      <Link href={href} className="flex items-center gap-x-3.5">
        {iconSrc ? (
          <Image
            src={iconSrc}
            alt={label}
            height={26}
            width={26}
            className="shrink-0"
          />
        ) : iconName === "insights" ? (
          <span className="h-[26px] w-[26px] rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
            <Sparkles className="h-4 w-4" />
          </span>
        ) : (
          <span className="h-[26px] w-[26px] rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
            <BookOpen className="h-4 w-4" />
          </span>
        )}
        <span>{label}</span>
      </Link>
    </Button>
  );
};
