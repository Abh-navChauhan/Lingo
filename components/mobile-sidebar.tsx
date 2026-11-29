import { Menu } from "lucide-react";

import {
  Sheet,
  SheetContent,
  SheetTrigger
} from "@/components/ui/sheet";
import { Sidebar } from "@/components/sidebar";

type Props = {
  isAdminUser?: boolean;
};

export const MobileSidebar = ({ isAdminUser = false }: Props) => {
  return (
    <Sheet>
      <SheetTrigger
        aria-label="Open navigation menu"
        className="p-2 rounded-xl hover:bg-slate-100 text-slate-700 transition-colors"
      >
        <Menu className="h-5 w-5" />
      </SheetTrigger>
      <SheetContent className="p-0 z-[100] w-[280px]" side="left">
        <Sidebar isAdminUser={isAdminUser} />
      </SheetContent>
    </Sheet>
  );
};
