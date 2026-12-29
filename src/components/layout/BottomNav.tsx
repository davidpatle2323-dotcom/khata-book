"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, BookOpen, Settings, Users } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { cn } from "@/lib/utils";

export function BottomNav() {
  const pathname = usePathname();
  const { t } = useI18n();

  const items = [
    { href: "/", label: t.nav.parties, icon: Users, match: (p: string) => p === "/" || p.startsWith("/parties") },
    { href: "/cashbook", label: t.nav.cashbook, icon: BookOpen, match: (p: string) => p.startsWith("/cashbook") },
    { href: "/reports", label: t.nav.reports, icon: BarChart3, match: (p: string) => p.startsWith("/reports") },
    { href: "/settings", label: t.nav.settings, icon: Settings, match: (p: string) => p.startsWith("/settings") || p.startsWith("/audit-logs") },
  ];

  return (
    <nav
      aria-label="Primary"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md safe-pb"
    >
      <div className="mx-auto grid max-w-xl grid-cols-4 px-2 pt-1.5">
        {items.map((item) => {
          const active = item.match(pathname);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition",
                active
                  ? "text-blue-700"
                  : "text-slate-500 hover:text-slate-800"
              )}
            >
              <Icon className={cn("h-5 w-5", active && "stroke-[2.5]")} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
