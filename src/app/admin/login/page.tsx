import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";

import { loginAction } from "@/app/admin/actions";
import { LoginForm } from "@/components/admin/LoginForm";
import { getAdminConfig } from "@/server/adminConfig";
import { getSession } from "@/server/session";

// Reads configuration and the session cookie on every request.
export const instant = false;

export const metadata: Metadata = {
  title: "Admin sign in · Portfolio AI",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage() {
  // Render per request: the 404 decision must use the runtime environment,
  // never a value baked in at build time.
  await connection();
  if (!getAdminConfig()) notFound();
  if (await getSession()) redirect("/admin");

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-12">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Admin sign in</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Manage the documents the assistant answers from.
        </p>
      </div>
      <LoginForm action={loginAction} />
    </main>
  );
}
