"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { signOut } from "next-auth/react";
import { api } from "@/lib/clientApi";

type Token = { id: number; label: string; lastUsedAt: string | null; revokedAt: string | null; createdAt: string };

const fmt = (s: string | null) => (s ? new Date(s).toLocaleString("th-TH") : "-");

function curlExample(origin: string) {
  return `# ตรวจอย่างเดียว ไม่บันทึก
curl -X POST "${origin}/api/reports?dry_run=1" \\
  -H "Authorization: Bearer $BMS_PROGRESS_TOKEN" \\
  -H "Content-Type: text/markdown; charset=utf-8" \\
  --data-binary @HF-ATLAS-RAM.md

# ส่งจริง
curl -X POST "${origin}/api/reports" \\
  -H "Authorization: Bearer $BMS_PROGRESS_TOKEN" \\
  -H "Content-Type: text/markdown; charset=utf-8" \\
  --data-binary @HF-ATLAS-RAM.md`;
}

export default function ProfileClient() {
  const [tokens, setTokens] = useState<Token[]>([]);
  const [label, setLabel] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [origin, setOrigin] = useState("https://<dashboard>");

  const load = useCallback(async () => {
    try {
      setTokens((await api<{ tokens: Token[] }>("/api/tokens")).tokens);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    setOrigin(window.location.origin);
    void load();
  }, [load]);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const r = await api<{ token: string }>("/api/tokens", "POST", { label });
      setFresh(r.token);
      setCopied(false);
      setLabel("");
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const revoke = async (id: number) => {
    setError("");
    try {
      await api(`/api/tokens/${id}`, "DELETE");
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setError("คัดลอกไม่สำเร็จ — เลือกข้อความแล้วคัดลอกเอง");
    }
  };

  return (
    <div>
      <h2>API Token</h2>
      {error && (
        <p role="alert" className="msg-error">
          {error}
        </p>
      )}
      <form className="form-row card" onSubmit={create}>
        <label>
          ชื่อ Token (เช่น laptop)
          <input value={label} onChange={(e) => setLabel(e.target.value)} required maxLength={100} />
        </label>
        <button className="btn" type="submit">
          สร้าง Token
        </button>
      </form>

      {fresh && (
        <div className="card" style={{ marginTop: 12 }}>
          <p>
            <strong>Token ใหม่</strong> — แสดงครั้งเดียวเท่านั้น โปรดคัดลอกเก็บไว้ทันที
          </p>
          <div className="form-row">
            <input readOnly value={fresh} style={{ flex: 1, minWidth: 280 }} onFocus={(e) => e.currentTarget.select()} />
            <button className="btn" onClick={() => copy(fresh)}>
              {copied ? "คัดลอกแล้ว" : "คัดลอก"}
            </button>
          </div>
          <p className="muted">ตัวอย่างการใช้งาน (ตั้งค่า BMS_PROGRESS_TOKEN เป็น token ข้างบนก่อน)</p>
          <div className="code">{curlExample(origin)}</div>
          <button className="btn secondary" style={{ marginTop: 8 }} onClick={() => copy(curlExample(origin))}>
            คัดลอกตัวอย่าง curl
          </button>
        </div>
      )}

      <table className="table" style={{ marginTop: 12 }}>
        <thead>
          <tr>
            <th>ชื่อ</th>
            <th>สร้างเมื่อ</th>
            <th>ใช้ล่าสุด</th>
            <th>สถานะ</th>
          </tr>
        </thead>
        <tbody>
          {tokens.map((t) => (
            <tr key={t.id}>
              <td>{t.label}</td>
              <td>{fmt(t.createdAt)}</td>
              <td>{fmt(t.lastUsedAt)}</td>
              <td>
                {t.revokedAt ? (
                  <span className="muted">ยกเลิกแล้ว {fmt(t.revokedAt)}</span>
                ) : (
                  <button className="btn danger" onClick={() => revoke(t.id)}>
                    ยกเลิก
                  </button>
                )}
              </td>
            </tr>
          ))}
          {tokens.length === 0 && (
            <tr>
              <td colSpan={4} className="muted">
                ยังไม่มี Token
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <h2>เปลี่ยนรหัสผ่าน</h2>
      <PasswordForm />
    </div>
  );
}

function PasswordForm() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    if (f.get("newPassword") !== f.get("confirm")) {
      setMsg({ ok: false, text: "รหัสผ่านใหม่ไม่ตรงกัน" });
      return;
    }
    try {
      await api("/api/profile/password", "POST", {
        currentPassword: f.get("currentPassword"),
        newPassword: f.get("newPassword"),
      });
      form.reset();
      setMsg({ ok: true, text: "เปลี่ยนรหัสผ่านแล้ว — Token ทั้งหมดถูกยกเลิก กำลังให้เข้าสู่ระบบใหม่..." });
      // The change invalidates every session (including this one).
      setTimeout(() => void signOut({ callbackUrl: "/login" }), 1200);
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    }
  };
  return (
    <form className="form-row card" onSubmit={submit}>
      <label>
        รหัสผ่านปัจจุบัน
        <input name="currentPassword" type="password" required autoComplete="current-password" />
      </label>
      <label>
        รหัสผ่านใหม่ (อย่างน้อย 8 ตัว)
        <input name="newPassword" type="password" minLength={8} required autoComplete="new-password" />
      </label>
      <label>
        ยืนยันรหัสผ่านใหม่
        <input name="confirm" type="password" minLength={8} required autoComplete="new-password" />
      </label>
      <button className="btn" type="submit">
        เปลี่ยนรหัสผ่าน
      </button>
      {msg && (
        <span role="status" className={msg.ok ? "msg-ok" : "msg-error"}>
          {msg.text}
        </span>
      )}
    </form>
  );
}
