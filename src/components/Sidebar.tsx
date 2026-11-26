"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "หน้าแรก", icon: "⌂" },
  { href: "/departments", label: "ภาพรวมรายฝ่าย", icon: "▦" },
  { href: "/submit", label: "ส่งรายงาน", icon: "⇪" },
  { href: "/submissions", label: "สถานะการส่ง", icon: "☑" },
  { href: "/format", label: "เอกสารรูปแบบ (.md)", icon: "▤" },
];

export function Sidebar({ displayName, role }: { displayName: string; role: string }) {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const items = role === "ADMIN" ? [...ITEMS, { href: "/admin", label: "Admin", icon: "⚙" }] : ITEMS;
  const active = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));
  return (
    <aside className={`sidebar${open ? " open" : ""}`}>
      <div className="sb-top">
        <div className="sb-brand">
          <span className="sb-logo" aria-hidden>✚</span>
          <div>
            <div className="sb-name">BMS Progress</div>
            <div className="sb-sub">Development Tracking</div>
          </div>
        </div>
        <button type="button" className="sb-toggle" aria-label="เมนู" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          ☰
        </button>
      </div>
      <nav className="sb-nav" onClick={() => setOpen(false)}>
        {items.map((i) => (
          <Link key={i.href} href={i.href} className={active(i.href) ? "active" : ""}>
            <span className="sb-ico" aria-hidden>{i.icon}</span>
            {i.label}
          </Link>
        ))}
      </nav>
      <div className="sb-foot">
        <div className="sb-user">
          <div className="sb-uname">{displayName}</div>
          <div className="sb-role">{role}</div>
        </div>
        <div className="sb-links">
          <Link href="/profile">โปรไฟล์</Link>
          <a href="/logout">ออกจากระบบ</a>
        </div>
      </div>
    </aside>
  );
}
