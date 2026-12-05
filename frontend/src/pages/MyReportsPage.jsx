import React, { useEffect, useState } from 'react';
import { FileText, ExternalLink, Calendar } from 'lucide-react';
import { fetchDocuments } from '../lib/api.js';
import { useApp } from '../context/AppContext.jsx';
import { EmptyState, SkeletonCard } from '../components/ui/Primitives.jsx';

export function MyReportsPage({ onGoAsk }) {
  const { session, sessionReports, isSupabaseConfigured } = useApp();
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured || !session) return;
    setLoading(true);
    fetchDocuments()
      .then((res) => setDocs(res.documents || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [isSupabaseConfigured, session]);

  const combined = [...sessionReports, ...docs];

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold heading-gradient">My Reports & Prescriptions</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            Review uploaded documents and your recent plain-language explanations.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoAsk}
          className="px-4 py-2.5 btn-primary-gradient font-bold text-sm"
        >
          Upload New
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      ) : combined.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No reports uploaded yet"
          description="Upload a lab report or prescription photo in Ask SwasthSaathi to view it here anytime."
          actionLabel="Explain a Report"
          onAction={onGoAsk}
        />
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {combined.map((item) => (
            <div key={item.id} className="glass-card p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-primary/15 text-primary uppercase">
                  {String(item.doc_type || 'document').replace('_', ' ')}
                </span>
                <span className="text-xs text-[var(--color-text-muted)] flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  {new Date(item.created_at).toLocaleDateString()}
                </span>
              </div>
              <p className="text-sm font-bold">
                {item.extracted_json?.summary || 'Uploaded medical document'}
              </p>
              {item.explanation && (
                <p className="text-xs text-[var(--color-text-muted)] line-clamp-3">{item.explanation}</p>
              )}
              {item.signedUrl && (
                <a
                  href={item.signedUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-secondary hover:underline"
                >
                  View Original File <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
