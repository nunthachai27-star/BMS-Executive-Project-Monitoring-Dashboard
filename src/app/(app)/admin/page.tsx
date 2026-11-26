import { redirect } from "next/navigation";
import { getPageUser } from "@/lib/pageUser";
import AdminClient from "./AdminClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getPageUser();
  if (user.role !== "ADMIN") redirect("/");
  return (
    <>
      <h1>ผู้ดูแลระบบ</h1>
      <AdminClient selfId={user.id} />
    </>
  );
}
