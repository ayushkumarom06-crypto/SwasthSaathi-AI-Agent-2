import React, { useState } from 'react';
import {
  Home,
  MessageSquareHeart,
  FileText,
  Compass,
  Pill,
  HeartPulse,
  Brain,
  Database,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  Globe,
  AlertCircle,
  LogOut,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { LANGUAGES, getText } from '../../lib/i18n.js';

const NAV_ITEMS = [
  { id: 'home', labelKey: 'nav.home', icon: Home, mobile: true },
  { id: 'ask', labelKey: 'nav.ask', icon: MessageSquareHeart, mobile: true },
  { id: 'reports', labelKey: 'nav.reports', icon: FileText, mobile: true },
  { id: 'care', labelKey: 'nav.care', icon: Compass, mobile: true },
  { id: 'medicines', labelKey: 'nav.medicines', icon: Pill, mobile: true },
  { id: 'first-aid', labelKey: 'nav.firstAid', icon: HeartPulse, mobile: false },
  { id: 'brain-boost', labelKey: 'nav.brainBoost', icon: Brain, mobile: false },
  { id: 'my-data', labelKey: 'nav.myData', icon: Database, mobile: false },
  { id: 'settings', labelKey: 'nav.settings', icon: Settings, mobile: false },
];

export function AppShell({ activeTab, onNavigate, children }) {
  const { language, setLanguage, darkMode, setDarkMode, profile, session, signOut } = useApp();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Desktop Collapsible Left Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 no-print transition-all duration-200 border-r border-[var(--color-border)] bg-[var(--color-surface)] backdrop-blur-md ${
          collapsed ? 'w-20' : 'w-64'
        }`}
        aria-label="Primary navigation"
      >
        <div className="p-4 flex items-center justify-between gap-2">
          {!collapsed && (
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl hero-gradient flex items-center justify-center text-white font-heading font-bold">
                S
              </div>
              <span className="font-heading text-xl font-extrabold heading-gradient">SwasthSaathi</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="w-5 h-5" /> : <PanelLeftClose className="w-5 h-5" />}
          </button>
        </div>

        <nav className="flex-1 px-3 py-2 space-y-1.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-bold transition ${
                  active
                    ? 'btn-primary-gradient'
                    : 'text-[var(--color-text-muted)] hover:bg-purple-500/10 hover:text-[var(--color-text)]'
                }`}
                aria-current={active ? 'page' : undefined}
                title={collapsed ? getText(language, item.labelKey) : undefined}
              >
                <Icon className="w-5 h-5 shrink-0" />
                {!collapsed && <span className="truncate">{getText(language, item.labelKey)}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--color-border)] space-y-2">
          {!collapsed && (
            <div className="px-3 py-2 rounded-2xl bg-purple-500/10 text-xs font-bold flex items-center justify-between">
              <span className="truncate">{profile.display_name || 'Friend'}</span>
              {session && (
                <button
                  type="button"
                  onClick={signOut}
                  className="text-[var(--color-text-muted)] hover:text-rose-500"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-6">
        {/* Top Utility & Always-Visible Disclaimer Bar */}
        <header className="sticky top-0 z-30 no-print backdrop-blur-md bg-[var(--color-bg)]/90 border-b border-[var(--color-border)]">
          <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-300/60 px-4 py-1.5 flex items-center justify-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>{getText(language, 'disclaimer')}</span>
          </div>

          <div className="max-w-6xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 md:hidden">
              <div className="w-8 h-8 rounded-xl hero-gradient flex items-center justify-center text-white font-heading font-bold text-sm">
                S
              </div>
              <span className="font-heading text-lg font-extrabold heading-gradient">SwasthSaathi</span>
            </div>

            <div className="hidden md:block text-sm font-bold text-[var(--color-text-muted)]">
              {getText(language, NAV_ITEMS.find((n) => n.id === activeTab)?.labelKey || 'nav.home')}
            </div>

            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-bold">
                <Globe className="w-3.5 h-3.5 text-primary" />
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="bg-transparent focus:outline-none cursor-pointer"
                  aria-label="Select language"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code} className="text-black">
                      {l.native}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={() => setDarkMode(!darkMode)}
                className="p-2 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] hover:scale-105 transition"
                aria-label="Toggle dark mode"
              >
                {darkMode ? <Sun className="w-4 h-4 text-accentYellow" /> : <Moon className="w-4 h-4 text-primary" />}
              </button>

              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="md:hidden p-2 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]"
                aria-label="Settings"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6">{children}</main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 no-print bg-[var(--color-surface-solid)]/95 backdrop-blur-md border-t border-[var(--color-border)] px-2 py-1.5 flex items-center justify-around"
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.filter((n) => n.mobile).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-2xl text-[11px] font-bold transition ${
                active ? 'text-primary bg-primary/10' : 'text-[var(--color-text-muted)]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="truncate max-w-[64px]">{getText(language, item.labelKey)}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
