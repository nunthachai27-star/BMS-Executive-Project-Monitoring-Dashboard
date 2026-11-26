import type { ReactNode } from "react";
import Link from "next/link";
import { signOut } from "@/auth";
import { getPageUser } from "@/lib/pageUser";

async function logout() {
  "use server";
  await signOut({ redirectTo: "/login" });
}

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getPageUser();
  return (
    <>
      <header className="topbar">
        <span className="brand">BMS Progress</span>
        <nav>
          <Link href="/">Dashboard</Link>
          <Link href="/submit">ส่งรายงาน</Link>
          <Link href="/submissions">สถานะการส่ง</Link>
          {user.role === "ADMIN" && <Link href="/admin">Admin</Link>}
          <Link href="/profile">โปรไฟล์</Link>
        </nav>
        <span className="who">{user.displayName}</span>
        <form action={logout}>
          <button type="submit" className="linklike">
            ออกจากระบบ
          </button>
        </form>
      </header>
      <div className="page">{children}</div>
    </>
  );
}
