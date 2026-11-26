"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/clientApi";

type Role = "EXEC" | "MANAGER" | "ADMIN";
type User = { id: number; username: string; displayName: string; role: Role; departmentId: number | null; active: boolean };
type Dept = { id: number; name: string; active: boolean };
type Work = {
  workId: string;
  title: string;
  active: boolean;
  departmentId: number;
  managerId: number;
  manager: { username: string; displayName: string };
};
type Tab = "users" | "departments" | "works";

export default function AdminClient({ selfId }: { selfId: number }) {
  const [tab, setTab] = useState<Tab>("users");
  const [users, setUsers] = useState<User[]>([]);
  const [depts, setDepts] = useState<Dept[]>([]);
  const [works, setWorks] = useState<Work[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [u, d, w] = await Promise.all([
        api<{ users: User[] }>("/api/admin/users"),
        api<{ departments: Dept[] }>("/api/admin/departments"),
        api<{ works: Work[] }>("/api/admin/works"),
      ]);
      setUsers(u.users);
      setDepts(d.departments);
      setWorks(w.works);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  /** Run a mutation, surface the error, then reload. */
  const act = async (fn: () => Promise<unknown>) => {
    setError("");
    try {
      await fn();
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const deptName = (id: number | null) => depts.find((d) => d.id === id)?.name ?? "-";
  const activeDepts = depts.filter((d) => d.active);
  const managers = users.filter((u) => u.active && (u.role === "MANAGER" || u.role === "ADMIN"));

  return (
    <div>
      <div className="tabs">
        {(["users", "departments", "works"] as Tab[]).map((t) => (
          <button key={t} className={`btn ${tab === t ? "" : "secondary"}`} onClick={() => setTab(t)}>
            {{ users: "ผู้ใช้", departments: "หน่วยงาน", works: "งาน" }[t]}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="msg-error">
          {error}
        </p>
      )}

      {tab === "users" && (
        <>
          <NewUser depts={activeDepts} onCreate={(b) => act(() => api("/api/admin/users", "POST", b))} />
          <table className="table">
            <thead>
              <tr>
                <th>ชื่อผู้ใช้</th>
                <th>ชื่อ</th>
                <th>บทบาท</th>
                <th>หน่วยงาน</th>
                <th>สถานะ</th>
                <th>รหัสผ่านใหม่</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>{u.username}</td>
                  <td>{u.displayName}</td>
                  <td>
                    <select
                      value={u.role}
                      disabled={u.id === selfId}
                      onChange={(e) => act(() => api("/api/admin/users", "PATCH", { id: u.id, role: e.target.value }))}
                    >
                      {["EXEC", "MANAGER", "ADMIN"].map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <select
                      value={u.departmentId ?? ""}
                      onChange={(e) =>
                        act(() =>
                          api("/api/admin/users", "PATCH", {
                            id: u.id,
                            departmentId: e.target.value === "" ? null : Number(e.target.value),
                          }),
                        )
                      }
                    >
                      <option value="">-</option>
                      {depts
                        .filter((d) => d.active || d.id === u.departmentId)
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                    </select>
                  </td>
                  <td>
                    <button
                      className={`btn ${u.active ? "danger" : "secondary"}`}
                      disabled={u.id === selfId}
                      onClick={() => act(() => api("/api/admin/users", "PATCH", { id: u.id, active: !u.active }))}
                    >
                      {u.active ? "ปิดใช้งาน" : "เปิดใช้งาน"}
                    </button>
                  </td>
                  <td>
                    <ResetPassword onSet={(password) => act(() => api("/api/admin/users", "PATCH", { id: u.id, password }))} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {tab === "departments" && (
        <>
          <NewDept onCreate={(name) => act(() => api("/api/admin/departments", "POST", { name }))} />
          <table className="table">
            <thead>
              <tr>
                <th>ชื่อหน่วยงาน</th>
                <th>สถานะ</th>
              </tr>
            </thead>
            <tbody>
              {depts.map((d) => (
                <tr key={d.id}>
                  <td>
                    <RenameInput value={d.name} onSave={(name) => act(() => api("/api/admin/departments", "PATCH", { id: d.id, name }))} />
                  </td>
                  <td>
                    <button
                      className={`btn ${d.active ? "danger" : "secondary"}`}
                      onClick={() => act(() => api("/api/admin/departments", "PATCH", { id: d.id, active: !d.active }))}
                    >
                      {d.active ? "ปิดใช้งาน" : "เปิดใช้งาน"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted">หน่วยงานที่ปิดใช้งานจะไม่รับรายงานใหม่ (DEPARTMENT_UNKNOWN)</p>
        </>
      )}

      {tab === "works" && (
        <table className="table">
          <thead>
            <tr>
              <th>Work ID</th>
              <th>ชื่องาน</th>
              <th>หน่วยงาน</th>
              <th>ผู้จัดการ</th>
              <th>สถานะ</th>
            </tr>
          </thead>
          <tbody>
            {works.map((w) => (
              <tr key={w.workId}>
                <td>{w.workId}</td>
                <td>{w.title}</td>
                <td>
                  <select
                    value={w.departmentId}
                    onChange={(e) =>
                      act(() => api("/api/admin/works", "PATCH", { workId: w.workId, departmentId: Number(e.target.value) }))
                    }
                  >
                    {depts
                      .filter((d) => d.active || d.id === w.departmentId)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                  </select>
                </td>
                <td>
                  <select
                    value={w.managerId}
                    onChange={(e) =>
                      act(() => api("/api/admin/works", "PATCH", { workId: w.workId, managerId: Number(e.target.value) }))
                    }
                  >
                    {users
                      .filter((u) => managers.includes(u) || u.id === w.managerId)
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.displayName} ({deptName(u.departmentId)})
                        </option>
                      ))}
                  </select>
                </td>
                <td>
                  <button
                    className={`btn ${w.active ? "danger" : "secondary"}`}
                    onClick={() => act(() => api("/api/admin/works", "PATCH", { workId: w.workId, active: !w.active }))}
                  >
                    {w.active ? "ปิดงาน" : "เปิดงาน"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function NewUser({ depts, onCreate }: { depts: Dept[]; onCreate: (b: object) => void }) {
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const dep = String(f.get("departmentId") || "");
    onCreate({
      username: f.get("username"),
      displayName: f.get("displayName"),
      role: f.get("role"),
      departmentId: dep === "" ? null : Number(dep),
      password: f.get("password"),
    });
    e.currentTarget.reset();
  };
  return (
    <form className="form-row card" onSubmit={submit}>
      <label>
        ชื่อผู้ใช้
        <input name="username" required />
      </label>
      <label>
        ชื่อที่แสดง
        <input name="displayName" required />
      </label>
      <label>
        บทบาท
        <select name="role" defaultValue="MANAGER">
          <option>MANAGER</option>
          <option>EXEC</option>
          <option>ADMIN</option>
        </select>
      </label>
      <label>
        หน่วยงาน
        <select name="departmentId" defaultValue="">
          <option value="">-</option>
          {depts.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        รหัสผ่าน (อย่างน้อย 8 ตัว)
        <input name="password" type="password" minLength={8} required autoComplete="new-password" />
      </label>
      <button className="btn" type="submit">
        เพิ่มผู้ใช้
      </button>
    </form>
  );
}

function NewDept({ onCreate }: { onCreate: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <form
      className="form-row card"
      onSubmit={(e) => {
        e.preventDefault();
        onCreate(name);
        setName("");
      }}
    >
      <label>
        ชื่อหน่วยงานใหม่
        <input value={name} onChange={(e) => setName(e.target.value)} required />
      </label>
      <button className="btn" type="submit">
        เพิ่มหน่วยงาน
      </button>
    </form>
  );
}

function RenameInput({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <span className="form-row" style={{ margin: 0 }}>
      <input value={v} onChange={(e) => setV(e.target.value)} />
      {v.trim() !== value && v.trim() !== "" && (
        <button className="btn secondary" onClick={() => onSave(v.trim())}>
          บันทึก
        </button>
      )}
    </span>
  );
}

function ResetPassword({ onSet }: { onSet: (pw: string) => void }) {
  const [pw, setPw] = useState("");
  return (
    <span className="form-row" style={{ margin: 0 }}>
      <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="อย่างน้อย 8 ตัว" autoComplete="new-password" />
      <button
        className="btn secondary"
        disabled={pw.length < 8}
        onClick={() => {
          onSet(pw);
          setPw("");
        }}
      >
        ตั้งรหัส
      </button>
    </span>
  );
}
