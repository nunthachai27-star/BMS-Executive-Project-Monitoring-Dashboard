import type { ReactNode } from "react";
import { getPageUser } from "@/lib/pageUser";
import { Sidebar } from "@/components/Sidebar";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getPageUser();
  return (
    <div className="shell">
      <Sidebar displayName={user.displayName} role={user.role} />
      <main className="main">
        <div className="page">{children}</div>
      </main>
    </div>
  );
}
