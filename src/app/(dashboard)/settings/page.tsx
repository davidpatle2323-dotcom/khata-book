"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, LogOut, Plus, ShieldCheck, Store, Trash2, UserPlus } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { BusinessMemberDto } from "@/types";

export default function SettingsPage() {
  const router = useRouter();
  const { user, businesses, activeBusiness, setActiveBusinessId, refreshContext, showToast } =
    useApp();
  const { language, setLanguage, t } = useI18n();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [gstin, setGstin] = useState("");
  const [upiId, setUpiId] = useState("");
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);

  const [showNewBiz, setShowNewBiz] = useState(false);
  const [newBizName, setNewBizName] = useState("");
  const [newBizPhone, setNewBizPhone] = useState("");

  const [members, setMembers] = useState<BusinessMemberDto[]>([]);
  const [staffContact, setStaffContact] = useState("");
  const [staffRole, setStaffRole] = useState<"MANAGER" | "VIEWER">("MANAGER");

  useEffect(() => {
    if (!activeBusiness) return;
    setName(activeBusiness.name);
    setPhone(activeBusiness.phone);
    setGstin(activeBusiness.gstin ?? "");
    setUpiId(activeBusiness.upiId ?? "");
    setAddress(activeBusiness.address ?? "");

    if (activeBusiness.isOwner || activeBusiness.role === "MANAGER") {
      fetch(`/api/businesses/${activeBusiness.id}/members`, { cache: "no-store" })
        .then((res) => res.json())
        .then((json) => {
          if (json.success) setMembers(json.data);
        })
        .catch(() => {});
    } else {
      setMembers([]);
    }
  }, [activeBusiness]);

  const handleAddStaff = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeBusiness) return;
    const trimmed = staffContact.trim();
    const isEmail = trimmed.includes("@");
    const res = await fetch(`/api/businesses/${activeBusiness.id}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(isEmail ? { email: trimmed } : { phone: trimmed }),
        role: staffRole,
      }),
    });
    const json = await res.json();
    if (json.success) {
      setStaffContact("");
      setMembers((prev) => [
        ...prev.filter((m) => m.id !== json.data.id),
        json.data,
      ]);
      showToast("Staff member added");
    } else {
      showToast(json.error?.message || "Could not add staff");
    }
  };

  const handleRemoveStaff = async (memberId: string) => {
    if (!activeBusiness) return;
    const res = await fetch(`/api/businesses/${activeBusiness.id}/members`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId }),
    });
    const json = await res.json();
    if (json.success) {
      setMembers((prev) => prev.filter((m) => m.id !== memberId));
      showToast("Staff member removed");
    }
  };

  const handleSaveBusiness = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeBusiness) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/businesses/${activeBusiness.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          gstin: gstin.trim() || null,
          upiId: upiId.trim() || null,
          address: address.trim() || null,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        const firstFieldErr = json.error?.fields
          ? Object.values(json.error.fields)[0]
          : null;
        showToast((firstFieldErr as string) || json.error?.message || "Update failed");
        return;
      }
      await refreshContext();
      showToast("Business settings saved");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateBusiness = async (e: FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/businesses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newBizName,
        phone: newBizPhone || user?.phone || "+919876543210",
        currency: "INR",
      }),
    });
    const json = await res.json();
    if (json.success) {
      setNewBizName("");
      setNewBizPhone("");
      setShowNewBiz(false);
      await refreshContext();
      setActiveBusinessId(json.data.id);
      showToast("New khata created");
    } else {
      showToast(json.error?.message || "Could not create khata");
    }
  };

  const handleLanguageChange = async (next: "EN" | "HI") => {
    setLanguage(next);
    await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferredLanguage: next }),
    }).catch(() => {});
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  };

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold text-slate-900">{t.settings.title}</h1>

      {/* Profile + Language */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-bold text-slate-900">{user?.name}</p>
            <p className="text-xs text-slate-500">{user?.email || user?.phone}</p>
          </div>
          <div className="flex rounded-xl border border-slate-200 p-0.5">
            {(["EN", "HI"] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => handleLanguageChange(lang)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  language === lang
                    ? "bg-blue-700 text-white"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                {lang === "EN" ? "English" : "Hinglish"}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Multiple Khatas */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
            {t.settings.businesses}
          </h2>
          <button
            type="button"
            onClick={() => setShowNewBiz((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700"
          >
            <Plus className="h-3.5 w-3.5" />
            {t.settings.addBusiness}
          </button>
        </div>

        <div className="space-y-1.5">
          {businesses.map((biz) => (
            <button
              key={biz.id}
              type="button"
              onClick={() => setActiveBusinessId(biz.id)}
              className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                biz.id === activeBusiness?.id
                  ? "border-blue-600 bg-blue-50 text-blue-800"
                  : "border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              <span className="flex items-center gap-2 font-semibold">
                <Store className="h-4 w-4" />
                {biz.name}
              </span>
              <span className="text-[10px] font-medium uppercase">{biz.role}</span>
            </button>
          ))}
        </div>

        {showNewBiz && (
          <form onSubmit={handleCreateBusiness} className="space-y-2 border-t border-slate-100 pt-3">
            <input
              type="text"
              required
              value={newBizName}
              onChange={(e) => setNewBizName(e.target.value)}
              placeholder="New shop / branch name"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-600"
            />
            <input
              type="tel"
              required
              value={newBizPhone}
              onChange={(e) => setNewBizPhone(e.target.value)}
              placeholder="Shop phone (9876543210)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-600"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-blue-700 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              Create Khata
            </button>
          </form>
        )}
      </section>

      {/* Active Business Edit */}
      {activeBusiness?.isOwner && (
        <form
          onSubmit={handleSaveBusiness}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Active Business Details
          </h2>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              {t.settings.businessName}
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              {t.settings.businessPhone}
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              {t.settings.upiId}
            </label>
            <input
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="shopname@okicici"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              {t.settings.gstin}
            </label>
            <input
              type="text"
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
              placeholder="27AABCU9603R1ZM"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              {t.settings.address}
            </label>
            <textarea
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-blue-700 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
          >
            {saving ? t.common.loading : t.settings.saveChanges}
          </button>
        </form>
      )}

      {/* Staff Onboarding */}
      {activeBusiness?.isOwner && (
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
            <UserPlus className="h-3.5 w-3.5" />
            {t.settings.staff}
          </h2>

          {members.length > 0 && (
            <div className="space-y-1.5">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{m.name}</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {m.email || m.phone} • {m.role}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveStaff(m.id)}
                    title="Remove staff"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleAddStaff} className="space-y-2 border-t border-slate-100 pt-3">
            <input
              type="text"
              required
              value={staffContact}
              onChange={(e) => setStaffContact(e.target.value)}
              placeholder="Staff registered email or phone"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-600"
            />
            <div className="flex gap-2">
              <select
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value as "MANAGER" | "VIEWER")}
                className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium outline-none focus:border-blue-600"
              >
                <option value="MANAGER">MANAGER</option>
                <option value="VIEWER">VIEWER</option>
              </select>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-blue-700 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Add Staff Member
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Audit Logs + Logout */}
      <div className="space-y-2">
        <Link
          href="/audit-logs"
          className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50"
        >
          <span className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-blue-700" />
            {t.settings.auditLogs}
          </span>
          <ChevronRight className="h-4 w-4 text-slate-400" />
        </Link>

        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 transition hover:bg-red-100"
        >
          <LogOut className="h-4 w-4" />
          <span>{t.settings.logout}</span>
        </button>
      </div>
    </div>
  );
}
