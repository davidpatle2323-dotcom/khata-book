"use client";

import { ChevronDown, Globe, Store, WifiOff } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";

export function AppHeader() {
  const { businesses, activeBusiness, setActiveBusinessId, isOffline } = useApp();
  const { language, setLanguage, t } = useI18n();

  const toggleLanguage = async () => {
    const next = language === "EN" ? "HI" : "EN";
    setLanguage(next);
    try {
      await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferredLanguage: next }),
      });
    } catch {
      // keep local preference even if offline
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-blue-700 text-white shadow-sm safe-pt">
      <div className="mx-auto flex max-w-xl items-center justify-between gap-2 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15">
            <Store className="h-4 w-4" />
          </div>
          {businesses.length > 1 ? (
            <div className="relative min-w-0">
              <select
                aria-label="Select business khata"
                value={activeBusiness?.id ?? ""}
                onChange={(e) => setActiveBusinessId(e.target.value)}
                className="appearance-none bg-transparent pr-6 text-sm font-semibold text-white outline-none max-w-[190px] truncate cursor-pointer"
              >
                {businesses.map((biz) => (
                  <option key={biz.id} value={biz.id} className="text-slate-900">
                    {biz.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-200" />
            </div>
          ) : (
            <span className="truncate text-sm font-semibold">
              {activeBusiness?.name ?? t.appName}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={toggleLanguage}
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-white/25"
          title="Switch English / Hinglish"
        >
          <Globe className="h-3.5 w-3.5" />
          <span>{language === "EN" ? "EN" : "HI"}</span>
        </button>
      </div>

      {isOffline && (
        <div className="flex items-center justify-center gap-1.5 bg-amber-500 px-3 py-1 text-xs font-medium text-amber-950">
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>{t.common.offline}</span>
        </div>
      )}
    </header>
  );
}
