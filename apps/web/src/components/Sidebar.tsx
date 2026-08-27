import Link from "next/link";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard" },
  { href: "/news", label: "News" },
  { href: "/topics", label: "News Topics" },
  { href: "/analysis", label: "AI Analysis" },
  { href: "/contents", label: "Contents" },
  { href: "/images", label: "Images" },
  { href: "/brand", label: "Brand Guide" },
  { href: "/prompts", label: "Prompt Templates" },
  { href: "/instagram", label: "Instagram Account" },
  { href: "/publications", label: "Publications" },
  { href: "/schedules", label: "Schedules" },
  { href: "/analytics", label: "Analytics" },
  { href: "/settings", label: "Settings" },
] as const;

export function Sidebar() {
  return (
    <aside className="flex min-h-screen w-64 flex-col bg-[var(--sidebar)] text-[var(--sidebar-text)]">
      <div className="border-b border-white/10 px-5 py-5">
        <p className="text-xs uppercase tracking-[0.18em] text-white/60">
          Admin
        </p>
        <h1 className="mt-1 text-lg font-semibold leading-tight">
          Instagram AI Brand
        </h1>
      </div>
      <nav className="flex flex-1 flex-col gap-1 p-3">
        {NAV_ITEMS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-md px-3 py-2 text-sm text-white/85 transition hover:bg-white/10 hover:text-white"
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="border-t border-white/10 px-4 py-4 text-xs text-white/55">
        Phase 1 · Foundation
      </div>
    </aside>
  );
}
