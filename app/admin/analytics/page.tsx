import { redirect } from "next/navigation";

import { isAdmin } from "@/lib/admin";
import { AdminAnalyticsClient } from "./analytics-client";

const AdminAnalyticsPage = async () => {
  const admin = await isAdmin();

  if (!admin) {
    redirect("/");
  }

  return <AdminAnalyticsClient />;
};

export default AdminAnalyticsPage;
