import React, { useEffect, useState } from 'react';
import {
  Compass,
  Stethoscope,
  ClipboardCheck,
  ShieldCheck,
  ExternalLink,
  Search,
  CheckSquare,
} from 'lucide-react';
import { fetchSchemes, navigateCare } from '../lib/api.js';
import { useApp } from '../context/AppContext.jsx';
import { AgentTracePanel } from '../components/health/AgentTracePanel.jsx';
import { SkeletonCard } from '../components/ui/Primitives.jsx';

export function CareNavigatorPage() {
  const { language, profile, addToast } = useApp();
  const [need, setNeed] = useState('');
  const [ageRange, setAgeRange] = useState(profile.age_range || 'adult');
  const [region, setRegion] = useState(profile.region || '');
  const [loading, setLoading] = useState(false);
  const [navResult, setNavResult] = useState(null);
  const [allSchemes, setAllSchemes] = useState([]);
  const [schemeSearch, setSchemeSearch] = useState('');

  useEffect(() => {
    fetchSchemes({ all: 'true' })
      .then((res) => setAllSchemes(res.schemes || []))
      .catch(() => {});
  }, []);

  const handleNavigate = async (e) => {
    e?.preventDefault();
    if (!need.trim()) {
      addToast('Please describe the health situation or help you are looking for.', 'warning');
      return;
    }
    setLoading(true);
    try {
      const res = await navigateCare({ need, ageRange, region, language });
      setNavResult(res);
    } catch (err) {
      addToast(err.message || 'Care navigation failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const filteredSchemes = allSchemes.filter((s) => {
    if (!schemeSearch.trim()) return true;
    const q = schemeSearch.toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q) ||
      s.benefits.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold heading-gradient">
          Care Navigator & Health Schemes
        </h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          Find which type of doctor or public facility to visit, what documents to carry, and matching public health schemes.
        </p>
      </div>

      {/* Interactive Care Finder */}
      <form onSubmit={handleNavigate} className="glass-card p-5 space-y-4">
        <div className="grid md:grid-cols-3 gap-3">
          <div className="md:col-span-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              What help or symptoms are you looking for?
            </label>
            <input
              type="text"
              value={need}
              onChange={(e) => setNeed(e.target.value)}
              placeholder="e.g., High blood sugar for my father, pregnancy checkup, dialysis support, knee pain"
              className="w-full px-4 py-2.5 rounded-2xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                Age Group
              </label>
              <select
                value={ageRange}
                onChange={(e) => setAgeRange(e.target.value)}
                className="w-full px-3 py-2.5 rounded-2xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-sm font-bold"
              >
                <option value="child">Child</option>
                <option value="adult">Adult</option>
                <option value="senior">Senior (60+)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                State / Area
              </label>
              <input
                type="text"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder="e.g., Bihar"
                className="w-full px-3 py-2.5 rounded-2xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-sm"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-2.5 btn-primary-gradient font-bold text-sm flex items-center gap-2 disabled:opacity-60"
          >
            <Compass className="w-4 h-4" />
            {loading ? 'Finding Guidance...' : 'Find Doctor & Schemes'}
          </button>
        </div>
      </form>

      {loading && <SkeletonCard lines={4} />}

      {navResult && !loading && (
        <div className="space-y-4">
          {navResult.isEmergency ? (
            <div className="rounded-[24px] border-2 border-rose-500 bg-rose-50 dark:bg-rose-950/50 p-5 font-bold text-rose-700 dark:text-rose-200">
              {navResult.reply}
            </div>
          ) : (
            <>
              <div className="grid md:grid-cols-2 gap-4">
                <div className="glass-card p-5 space-y-2 border-l-4 border-primary">
                  <div className="flex items-center gap-2 font-extrabold text-primary">
                    <Stethoscope className="w-5 h-5" /> Recommended Doctor / Facility
                  </div>
                  <p className="font-extrabold text-lg">
                    {navResult.recommendedDoctorOrFacility || 'Primary Health Centre (PHC) / General Physician'}
                  </p>
                  <p className="text-sm text-[var(--color-text-muted)]">{navResult.reply}</p>
                </div>

                <div className="glass-card p-5 space-y-2 border-l-4 border-secondary">
                  <div className="flex items-center gap-2 font-extrabold text-secondary">
                    <ClipboardCheck className="w-5 h-5" /> Nearby-Care Visit Checklist
                  </div>
                  <ul className="space-y-1.5 text-sm font-semibold">
                    {(navResult.nearbyCareChecklist || []).map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckSquare className="w-4 h-4 text-secondary shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {navResult.schemes?.length > 0 && (
                <div className="space-y-3">
                  <h2 className="text-lg font-extrabold flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-emerald-500" /> Matching Health Schemes
                  </h2>
                  <div className="grid md:grid-cols-2 gap-4">
                    {navResult.schemes.map((s) => (
                      <SchemeCard key={s.id} scheme={s} />
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          <AgentTracePanel trace={navResult.trace} />
        </div>
      )}

      {/* Full Browseable Scheme Directory */}
      <div className="space-y-3 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold">Public Health Schemes Directory ({filteredSchemes.length})</h2>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-[var(--color-text-muted)]" />
            <input
              type="text"
              value={schemeSearch}
              onChange={(e) => setSchemeSearch(e.target.value)}
              placeholder="Filter schemes (e.g. pregnancy, medicine)"
              className="w-full pl-9 pr-4 py-2 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] text-sm"
            />
          </div>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          {filteredSchemes.map((s) => (
            <SchemeCard key={s.id} scheme={s} />
          ))}
        </div>
      </div>
    </div>
  );
}

function SchemeCard({ scheme }) {
  return (
    <div className="glass-card p-5 space-y-2.5 flex flex-col justify-between">
      <div className="space-y-2">
        <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-teal-500/15 text-teal-700 dark:text-teal-300">
          {scheme.category}
        </span>
        <h3 className="font-extrabold text-base leading-snug">{scheme.name}</h3>
        <p className="text-xs text-[var(--color-text-muted)]">
          <strong>Eligibility:</strong> {scheme.eligibilitySummary}
        </p>
        <p className="text-sm font-semibold">{scheme.benefits}</p>
        {scheme.requiredDocuments?.length > 0 && (
          <div className="text-xs space-y-1">
            <strong className="text-[var(--color-text-muted)]">Documents needed:</strong>
            <ul className="list-disc list-inside text-[var(--color-text-muted)]">
              {scheme.requiredDocuments.map((doc, i) => (
                <li key={i}>{doc}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="pt-2 border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-amber-700 dark:text-amber-300">
          {scheme.verificationNote || 'Verify on the official website.'}
        </span>
        {scheme.officialUrl && (
          <a
            href={scheme.officialUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-extrabold text-primary hover:underline"
          >
            Official Site <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>
    </div>
  );
}
