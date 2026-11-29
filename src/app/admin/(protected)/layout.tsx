import type { Metadata } from "next";
import Link from "next/link";

import { logoutAction } from "@/app/admin/actions";
import { verifySession } from "@/server/session";

// The session must be checked on every request before anything renders.
export const instant = false;

export const metadata: Metadata = {
  title: "Admin · Portfolio AI",
  robots: { index: false, follow: false },
};

/**
 * Shell for every signed-in admin page. Layouts don't re-run on client-side
 * navigation between their pages, so each page and Server Action ALSO calls
 * verifySession() (via the Data Access Layer); this check is not the only
 * one.
 */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const session = await verifySession();

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-zinc-200 dark:border-zinc-800">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link href="/admin" className="font-semibold tracking-tight">
            Portfolio AI <span className="text-zinc-500">Admin</span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <span className="text-zinc-600 dark:text-zinc-400">
              Signed in as{" "}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                {session.username}
              </span>
            </span>
            <form action={logoutAction}>
              <button
                type="submit"
                className="rounded-lg border border-zinc-300 px-3 py-1.5 font-medium transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:border-zinc-700 dark:hover:bg-zinc-800 dark:focus-visible:outline-zinc-100"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        {children}
      </main>
    </div>
  );
}
