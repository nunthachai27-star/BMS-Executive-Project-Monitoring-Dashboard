import { signOut } from "@/auth";

export const dynamic = "force-dynamic";

// Clears the session cookie server-side, then lands on the login page.
async function handle() {
  await signOut({ redirectTo: "/login?expired=1" });
}
export const GET = handle;
export const POST = handle;
