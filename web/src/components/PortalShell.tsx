"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  ClipboardList,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  Shield,
  Sun,
  UserCheck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { DermaBrand } from "./DermaUi";
import { useAppPreferences } from "./AppPreferencesProvider";

export interface ShellUser {
  id: string;
  email: string;
  name: string;
  specialty: string;
  role: "DOCTOR" | "ADMIN";
}

export function PortalShell({
  user,
  title,
  children,
}: {
  user: ShellUser;
  title: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, lang, toggleTheme, toggleLang, t } = useAppPreferences();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const doctorNav = [
    { href: "/dashboard", label: t("Dashboard", "لوحة التحكم"), icon: LayoutDashboard },
    { href: "/analyze", label: t("New Analysis", "تحليل جديد"), icon: Activity },
    { href: "/patients", label: t("My Patients", "مرضاي"), icon: Users },
    { href: "/profile", label: t("Profile & Security", "الملف الشخصي"), icon: UserCheck },
  ];

  const adminNav = [
    { href: "/admin", label: t("Clinic Analytics", "إحصائيات العيادة"), icon: Activity },
    { href: "/admin/doctors", label: t("Manage Doctors", "إدارة الأطباء"), icon: UserCog },
    { href: "/admin/patients", label: t("All Patients", "جميع المرضى"), icon: Users },
    { href: "/admin/audit", label: t("Audit Log", "سجل التدقيق"), icon: ClipboardList },
    { href: "/admin/settings", label: t("Model & Threshold", "إعدادات النموذج"), icon: Settings },
    { href: "/profile", label: t("Profile & Security", "الملف الشخصي"), icon: UserCheck },
  ];

  const navItems = user.role === "ADMIN" ? adminNav : doctorNav;

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[var(--surface)] p-5">
      <div>
        <div className="mb-6 flex items-center justify-between">
          <DermaBrand />
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="rounded-xl p-2 text-[var(--muted)] hover:bg-[var(--surface-2)] lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-4 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--teal)]">
            <Shield className="h-3.5 w-3.5" />
            {user.role === "ADMIN" ? t("Administrator", "مدير النظام") : t("Clinician", "طبيب")}
          </div>
          <div className="mt-1 truncate text-sm font-bold text-[var(--text)]">{user.name}</div>
          <div className="truncate text-xs text-[var(--muted)]">{user.email}</div>
        </div>

        <nav className="space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== "/admin" && item.href !== "/dashboard" && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                onClick={() => setDrawerOpen(false)}
                className={`flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all duration-150 active:scale-[0.98] ${
                  active
                    ? "bg-[var(--teal)] text-white"
                    : "text-[var(--text)] hover:bg-[var(--surface-2)]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-[var(--line)] pt-4">
        <div className="rounded-xl bg-[var(--amber-bg)] p-3 text-xs leading-relaxed text-[var(--amber)]">
          <strong>{t("Clinical notice:", "تنبيه طبي:")}</strong>{" "}
          {t("AI output is decision support only.", "نتائج الذكاء الاصطناعي مساعدة فقط.")}
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-semibold text-[var(--red)] hover:bg-[var(--red-bg)]"
        >
          <LogOut className="h-4 w-4" />
          <span>{t("Sign out", "تسجيل الخروج")}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg)]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-e border-[var(--line)] lg:block">
        <div className="sticky top-0 h-screen overflow-y-auto">{sidebarContent}</div>
      </aside>

      {/* Mobile / Tablet Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-72 border-e border-[var(--line)] bg-[var(--surface)] shadow-xl">
            {sidebarContent}
          </div>
          <div
            className="flex-1 bg-black/40"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between border-b border-[var(--line)] bg-[var(--surface)]/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="rounded-xl p-2 text-[var(--text)] hover:bg-[var(--surface-2)] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate text-lg font-bold text-[var(--text)] sm:text-xl">{title}</h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 text-xs font-bold text-[var(--text)] hover:border-[var(--teal)]"
              aria-label="Toggle language"
            >
              <Globe className="h-4 w-4 text-[var(--teal)]" />
              <span>{lang === "en" ? "AR" : "EN"}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 text-xs font-bold text-[var(--text)] hover:border-[var(--teal)]"
              aria-label="Toggle theme"
            >
              {theme === "light" ? (
                <Moon className="h-4 w-4 text-[var(--teal)]" />
              ) : (
                <Sun className="h-4 w-4 text-[var(--teal)]" />
              )}
              <span className="hidden sm:inline">{theme === "light" ? "Dark" : "Light"}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
