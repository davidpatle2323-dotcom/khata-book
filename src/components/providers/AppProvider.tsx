"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { flushQueuedTransactions } from "@/lib/offline-queue";
import type { BusinessDto, UserDto } from "@/types";

interface AppContextValue {
  user: UserDto | null;
  businesses: BusinessDto[];
  activeBusiness: BusinessDto | null;
  setActiveBusinessId: (id: string) => void;
  refreshContext: () => Promise<void>;
  isLoading: boolean;
  isOffline: boolean;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  dataVersion: number;
  bumpDataVersion: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);
const ACTIVE_BIZ_KEY = "khata_active_business_id";

export function AppProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { setLanguage, t } = useI18n();
  const [user, setUser] = useState<UserDto | null>(null);
  const [businesses, setBusinesses] = useState<BusinessDto[]>([]);
  const [activeBusinessId, setActiveBusinessIdState] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [dataVersion, setDataVersion] = useState(0);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const bumpDataVersion = useCallback(() => {
    setDataVersion((v) => v + 1);
  }, []);

  const refreshContext = useCallback(async () => {
    try {
      const [meRes, bizRes] = await Promise.all([
        fetch("/api/auth/me", { cache: "no-store" }),
        fetch("/api/businesses", { cache: "no-store" }),
      ]);

      if (meRes.status === 401 || bizRes.status === 401) {
        router.replace("/login");
        return;
      }

      const meJson = await meRes.json();
      const bizJson = await bizRes.json();

      if (meJson.success) {
        setUser(meJson.data.user);
        setLanguage(meJson.data.user.preferredLanguage);
      }

      if (bizJson.success) {
        const list: BusinessDto[] = bizJson.data;
        setBusinesses(list);
        const stored =
          typeof window !== "undefined"
            ? window.localStorage.getItem(ACTIVE_BIZ_KEY)
            : null;
        const found = stored && list.some((b) => b.id === stored);
        if (found) {
          setActiveBusinessIdState(stored);
        } else if (list.length > 0) {
          setActiveBusinessIdState(list[0].id);
          if (typeof window !== "undefined") {
            window.localStorage.setItem(ACTIVE_BIZ_KEY, list[0].id);
          }
        }
      }
    } catch {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setIsOffline(true);
      }
    } finally {
      setIsLoading(false);
    }
  }, [router, setLanguage]);

  useEffect(() => {
    refreshContext();
  }, [refreshContext]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOffline(!window.navigator.onLine);

    const handleOnline = async () => {
      setIsOffline(false);
      const { synced } = await flushQueuedTransactions();
      if (synced > 0) {
        showToast(`${t.common.synced} (${synced})`);
        bumpDataVersion();
      }
    };
    const handleOffline = () => setIsOffline(true);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [bumpDataVersion, showToast, t.common.synced]);

  const setActiveBusinessId = useCallback((id: string) => {
    setActiveBusinessIdState(id);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(ACTIVE_BIZ_KEY, id);
    }
  }, []);

  const activeBusiness = useMemo(
    () => businesses.find((b) => b.id === activeBusinessId) ?? businesses[0] ?? null,
    [businesses, activeBusinessId]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      businesses,
      activeBusiness,
      setActiveBusinessId,
      refreshContext,
      isLoading,
      isOffline,
      toastMessage,
      showToast,
      dataVersion,
      bumpDataVersion,
    }),
    [
      user,
      businesses,
      activeBusiness,
      setActiveBusinessId,
      refreshContext,
      isLoading,
      isOffline,
      toastMessage,
      showToast,
      dataVersion,
      bumpDataVersion,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
