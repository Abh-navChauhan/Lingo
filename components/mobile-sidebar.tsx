import { Menu } from "lucide-react";

import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Sidebar } from "@/components/sidebar";

type Props = {
  isAdminUser?: boolean;
};

export const MobileSidebar = ({ isAdminUser = false }: Props) => {
  return (
    <Sheet>
      <SheetTrigger
        aria-label="Open navigation menu"
        className="p-2 rounded-xl hover:bg-[#163829]/10 text-black transition-colors"
      >
        <Menu className="h-5 w-5" />
      </SheetTrigger>
      <SheetContent
        className="p-0 z-[100] w-[240px] bg-[#163829] border-r border-[#E6D5B8]/15"
        side="left"
      >
        <Sidebar isAdminUser={isAdminUser} />
      </SheetContent>
    </Sheet>
  );
};
