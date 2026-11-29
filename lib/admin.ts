import { auth } from "@clerk/nextjs/server";

const DEFAULT_ADMIN_IDS = [
  "user_2dGb6YEarBAQHrNYoB5dMtISRWK",
];

function getAdminIds(): string[] {
  const envIds = (process.env.ADMIN_USER_IDS || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_ADMIN_IDS, ...envIds]));
}

export const isAdmin = async () => {
  const { userId } = await auth();

  if (!userId) {
    return false;
  }

  return getAdminIds().includes(userId);
};
