import { Sidebar } from "@/components/sidebar";
import { MobileHeader } from "@/components/mobile-header";
import { isAdmin } from "@/lib/admin";

type Props = {
  children: React.ReactNode;
};

const MainLayout = async ({ children }: Props) => {
  const adminUser = await isAdmin();

  return (
    <div className="lingo-inner-app min-h-full bg-[#E6D5B8] text-black">
      <MobileHeader isAdminUser={adminUser} />
      <Sidebar className="hidden lg:flex" isAdminUser={adminUser} />
      <main className="lg:pl-[224px] min-h-full pt-[56px] lg:pt-0">
        <div className="max-w-[960px] mx-auto px-4 sm:px-8 py-8 lg:py-10 h-full">
          {children}
        </div>
      </main>
    </div>
  );
};

export default MainLayout;
