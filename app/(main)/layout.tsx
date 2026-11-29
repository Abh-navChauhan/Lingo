import { Sidebar } from "@/components/sidebar";
import { MobileHeader } from "@/components/mobile-header";
import { isAdmin } from "@/lib/admin";

type Props = {
  children: React.ReactNode;
};

const MainLayout = async ({
  children,
}: Props) => {
  const adminUser = await isAdmin();

  return (
    <div className="min-h-full bg-[#F8FAFC]">
      <MobileHeader isAdminUser={adminUser} />
      <Sidebar className="hidden lg:flex" isAdminUser={adminUser} />
      <main className="lg:pl-[264px] min-h-full pt-[60px] lg:pt-0">
        <div className="max-w-[1100px] mx-auto px-4 sm:px-6 pt-6 pb-12 h-full">
          {children}
        </div>
      </main>
    </div>
  );
};
 
export default MainLayout;
