import Link from "next/link";
import { signOut } from "@/lib/auth";

export function AppShell({
  navLinks,
  userName,
  children,
}: {
  navLinks: { href: string; label: string }[];
  userName: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-4xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 font-bold text-teal-800">
            🎙️ SpeakGrade
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-stone-500 sm:inline">{userName}</span>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/" });
              }}
            >
              <button className="text-stone-500 underline-offset-2 hover:underline">
                退出
              </button>
            </form>
          </div>
        </div>
        <nav className="mx-auto flex w-full max-w-4xl gap-1 overflow-x-auto px-4 pb-2">
          {navLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="whitespace-nowrap rounded-full px-3 py-1 text-sm text-stone-600 hover:bg-teal-50 hover:text-teal-800"
            >
              {l.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 p-4 pb-20">{children}</main>
    </div>
  );
}
