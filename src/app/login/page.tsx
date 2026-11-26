import { signIn } from "@/auth";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";

async function credentialsLogin(formData: FormData) {
  "use server";
  try {
    await signIn("credentials", {
      username: formData.get("username"),
      password: formData.get("password"),
      redirectTo: "/",
    });
  } catch (error) {
    if (error instanceof AuthError) redirect("/login?error=CredentialsSignin");
    throw error; // success redirect (NEXT_REDIRECT)
  }
}

const field = { display: "block", width: "100%", boxSizing: "border-box", padding: 8 } as const;

export default function LoginPage({ searchParams }: { searchParams: { error?: string; expired?: string } }) {
  const error = searchParams?.error;
  return (
    <main style={{ maxWidth: 360, margin: "96px auto", padding: "0 16px" }}>
      <h1>เข้าสู่ระบบ</h1>
      {searchParams?.expired && !error && (
        <p role="status" style={{ color: "#92400e" }}>
          เซสชันหมดอายุหรือบัญชีถูกเปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่
        </p>
      )}
      {error && (
        <p role="alert" style={{ color: "#b91c1c" }}>
          ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง
        </p>
      )}
      <form action={credentialsLogin} style={{ display: "grid", gap: 12 }}>
        <label>
          ชื่อผู้ใช้
          <input name="username" type="text" autoComplete="username" required style={field} />
        </label>
        <label>
          รหัสผ่าน
          <input name="password" type="password" autoComplete="current-password" required style={field} />
        </label>
        <button type="submit" style={{ padding: 10 }}>
          เข้าสู่ระบบ
        </button>
      </form>
    </main>
  );
}
