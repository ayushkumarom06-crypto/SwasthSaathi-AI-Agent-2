import React, { useEffect, useState } from 'react';
import { Database, Plus, Trash2, Edit3, Save, ShieldAlert, FileText, History } from 'lucide-react';
import {
  fetchMyData,
  saveHealthNote,
  updateHealthNote,
  deleteHealthNote,
  deleteAllMyData,
} from '../lib/api.js';
import { useApp } from '../context/AppContext.jsx';
import { SkeletonCard } from '../components/ui/Primitives.jsx';

export function MyDataPage() {
  const { addToast, setSessionReports } = useApp();
  const [data, setData] = useState({ healthNotes: [], documents: [], auditLog: [] });
  const [loading, setLoading] = useState(true);

  const [kind, setKind] = useState('general');
  const [content, setContent] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState('');
  const [confirmWipeOpen, setConfirmWipeOpen] = useState(false);
  const [wiping, setWiping] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetchMyData();
      setData(res);
    } catch (err) {
      addToast(err.message || 'Failed to load personal data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveNote = async (e) => {
    e.preventDefault();
    if (!consentChecked) {
      addToast('Please tick the consent checkbox before saving a health note.', 'warning');
      return;
    }
    if (!content.trim()) return;
    try {
      await saveHealthNote({ kind, content: content.trim(), consentConfirmed: true });
      setContent('');
      setConsentChecked(false);
      addToast('Health note saved privately.', 'success');
      await loadData();
    } catch (err) {
      addToast(err.message || 'Could not save note', 'error');
    }
  };

  const handleUpdateNote = async (id) => {
    try {
      await updateHealthNote(id, { content: editingText });
      setEditingId(null);
      addToast('Health note updated', 'success');
      await loadData();
    } catch (err) {
      addToast(err.message || 'Update failed', 'error');
    }
  };

  const handleDeleteNote = async (id) => {
    try {
      await deleteHealthNote(id);
      setData((prev) => ({
        ...prev,
        healthNotes: prev.healthNotes.filter((n) => n.id !== id),
      }));
      addToast('Note deleted', 'info');
    } catch (err) {
      addToast(err.message || 'Delete failed', 'error');
    }
  };

  const handleWipeAll = async () => {
    setWiping(true);
    try {
      await deleteAllMyData();
      setSessionReports([]);
      setConfirmWipeOpen(false);
      addToast('All your stored data and files have been deleted.', 'success');
      await loadData();
    } catch (err) {
      addToast(err.message || 'Failed to delete all data', 'error');
    } finally {
      setWiping(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold heading-gradient">My Data & Privacy Vault</h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          Health notes are only saved with your explicit consent. You can view, edit, or delete everything anytime.
        </p>
      </div>

      {/* Add Health Note with Explicit Consent */}
      <form onSubmit={handleSaveNote} className="glass-card p-5 space-y-3">
        <h2 className="font-extrabold text-base flex items-center gap-2">
          <Database className="w-4 h-4 text-primary" /> Save a Private Health Note
        </h2>
        <div className="flex flex-wrap gap-2">
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-sm font-bold"
          >
            <option value="general">General Note</option>
            <option value="allergy">Allergy</option>
            <option value="question_for_doctor">Question for Doctor</option>
            <option value="family_history">Family Note</option>
          </select>
          <input
            type="text"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="e.g., Ask doctor about morning fasting sugar readings"
            className="flex-1 min-w-[220px] px-3.5 py-2 rounded-xl border border-[var(--color-border)] bg-white/75 dark:bg-black/25 text-sm"
          />
        </div>

        <label className="flex items-center gap-2.5 text-xs font-bold cursor-pointer">
          <input
            type="checkbox"
            checked={consentChecked}
            onChange={(e) => setConsentChecked(e.target.checked)}
            className="w-4 h-4 accent-[#7C5CFC]"
          />
          <span>I explicitly consent to saving this private health note to my account.</span>
        </label>

        <button type="submit" className="px-4 py-2 btn-primary-gradient font-bold text-xs inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Save Note
        </button>
      </form>

      {loading ? (
        <SkeletonCard lines={3} />
      ) : (
        <>
          {/* Saved Health Notes */}
          <div className="glass-card p-5 space-y-3">
            <h2 className="font-extrabold text-base">Saved Health Notes ({data.healthNotes.length})</h2>
            {data.healthNotes.length === 0 ? (
              <p className="text-sm text-[var(--color-text-muted)]">No saved health notes.</p>
            ) : (
              <div className="space-y-2.5">
                {data.healthNotes.map((note) => (
                  <div
                    key={note.id}
                    className="p-3.5 rounded-2xl border border-[var(--color-border)] bg-white/60 dark:bg-black/20 flex items-start justify-between gap-3"
                  >
                    <div className="flex-1 space-y-1">
                      <span className="text-[11px] uppercase font-extrabold px-2 py-0.5 rounded-full bg-primary/15 text-primary">
                        {note.kind}
                      </span>
                      {editingId === note.id ? (
                        <div className="flex gap-2 mt-1">
                          <input
                            type="text"
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            className="flex-1 px-3 py-1.5 rounded-xl border border-primary text-sm bg-white dark:bg-black/40"
                          />
                          <button
                            type="button"
                            onClick={() => handleUpdateNote(note.id)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-500 text-white text-xs font-bold flex items-center gap-1"
                          >
                            <Save className="w-3.5 h-3.5" /> Save
                          </button>
                        </div>
                      ) : (
                        <p className="text-sm font-semibold">{note.content}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(note.id);
                          setEditingText(note.content);
                        }}
                        className="p-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10"
                        aria-label="Edit note"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteNote(note.id)}
                        className="p-1.5 rounded-xl text-rose-500 hover:bg-rose-500/10"
                        aria-label="Delete note"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Stored Documents & Audit Log */}
          <div className="grid md:grid-cols-2 gap-4">
            <div className="glass-card p-5 space-y-2">
              <h3 className="font-extrabold text-sm flex items-center gap-2">
                <FileText className="w-4 h-4 text-secondary" /> Stored Files ({data.documents.length})
              </h3>
              {data.documents.length === 0 ? (
                <p className="text-xs text-[var(--color-text-muted)]">No cloud-stored files.</p>
              ) : (
                <ul className="space-y-1 text-xs font-semibold">
                  {data.documents.map((d) => (
                    <li key={d.id}>
                      {d.doc_type} · {new Date(d.created_at).toLocaleDateString()}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="glass-card p-5 space-y-2">
              <h3 className="font-extrabold text-sm flex items-center gap-2">
                <History className="w-4 h-4 text-primary" /> Privacy Audit Log ({data.auditLog.length})
              </h3>
              {data.auditLog.length === 0 ? (
                <p className="text-xs text-[var(--color-text-muted)]">No recent privacy events.</p>
              ) : (
                <ul className="space-y-1 text-xs font-semibold max-h-36 overflow-y-auto">
                  {data.auditLog.map((l) => (
                    <li key={l.id}>
                      {l.action} · {new Date(l.created_at).toLocaleString()}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}

      {/* Danger Zone: Delete All My Data */}
      <div className="glass-card p-5 border-2 border-rose-500/50 space-y-3">
        <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-extrabold">
          <ShieldAlert className="w-5 h-5" /> Delete All My Data
        </div>
        <p className="text-xs text-[var(--color-text-muted)]">
          Permanently removes all your health notes, uploaded medical files, conversations, medications, reminders, and quiz history.
        </p>

        {!confirmWipeOpen ? (
          <button
            type="button"
            onClick={() => setConfirmWipeOpen(true)}
            className="px-4 py-2 rounded-2xl bg-rose-600 text-white text-xs font-extrabold hover:bg-rose-700 transition"
          >
            Delete All My Data
          </button>
        ) : (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-400 space-y-3">
            <p className="text-sm font-bold text-rose-700 dark:text-rose-300">
              Are you sure? This action cannot be undone.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleWipeAll}
                disabled={wiping}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-extrabold disabled:opacity-60"
              >
                {wiping ? 'Deleting...' : 'Yes, Permanently Delete Everything'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmWipeOpen(false)}
                className="px-4 py-2 rounded-xl border border-[var(--color-border)] text-xs font-bold"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
