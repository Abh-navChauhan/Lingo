import dynamic from "next/dynamic";
import Link from "next/link";
import { redirect } from "next/navigation";

import { isAdmin } from "@/lib/admin";

const App = dynamic(() => import("./app"), { ssr: false });

const AdminPage = async () => {
  const admin = await isAdmin();

  if (!admin) {
    redirect("/");
  }

  return (
    <div className="min-h-screen flex flex-col">
      <div className="bg-slate-900 text-white px-6 py-3 flex items-center justify-between border-b border-slate-800">
        <div className="flex items-center gap-x-3">
          <span className="font-extrabold text-sm tracking-wide">
            Lingo Admin — Content Manager
          </span>
          <span className="text-xs bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2.5 py-0.5 rounded-full font-semibold">
            Spanish Curriculum CRUD
          </span>
        </div>
        <div className="flex items-center gap-x-3">
          <Link
            href="/admin/analytics"
            className="text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white px-3.5 py-1.5 rounded-lg transition"
          >
            Open SML Professor Analytics &rarr;
          </Link>
          <Link
            href="/learn"
            className="text-xs font-semibold text-slate-300 hover:text-white transition"
          >
            Back to App
          </Link>
        </div>
      </div>
      <div className="flex-1">
        <App />
      </div>
    </div>
  );
};

export default AdminPage;
