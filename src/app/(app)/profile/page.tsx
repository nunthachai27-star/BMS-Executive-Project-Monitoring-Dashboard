import { getPageUser } from "@/lib/pageUser";
import ProfileClient from "./ProfileClient";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await getPageUser();
  return (
    <>
      <h1>โปรไฟล์</h1>
      <p className="muted">
        {user.displayName} ({user.username}) · {user.role}
      </p>
      <ProfileClient />
    </>
  );
}
