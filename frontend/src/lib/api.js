import { supabase } from './supabaseClient.js';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');

async function getAuthHeaders() {
  if (!supabase) return {};
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function apiRequest(path, { method = 'GET', body = null, isFormData = false } = {}) {
  const authHeaders = await getAuthHeaders();
  const headers = {
    ...authHeaders,
    ...(!isFormData && body ? { 'Content-Type': 'application/json' } : {}),
  };

  const resp = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.error || `Request failed (${resp.status})`);
  }
  return data;
}

export async function checkBackendHealth() {
  return apiRequest('/api/health');
}

export async function submitIntake({ text, language, file, conversationId }) {
  if (file) {
    const fd = new FormData();
    if (text) fd.append('text', text);
    if (language) fd.append('language', language);
    if (conversationId) fd.append('conversationId', conversationId);
    fd.append('file', file);
    return apiRequest('/api/intake', { method: 'POST', body: fd, isFormData: true });
  }
  return apiRequest('/api/intake', {
    method: 'POST',
    body: { text, language, ...(conversationId ? { conversationId } : {}) },
  });
}

export async function submitChat({ message, confirmedIntake, language, conversationId }) {
  return apiRequest('/api/chat', {
    method: 'POST',
    body: {
      message,
      confirmedIntake,
      language,
      ...(conversationId ? { conversationId } : {}),
    },
  });
}

export async function fetchDocuments() {
  return apiRequest('/api/documents');
}

export async function fetchSchemes(params = {}) {
  const qs = new URLSearchParams(params).toString();
  return apiRequest(`/api/care/schemes${qs ? `?${qs}` : ''}`);
}

export async function navigateCare(payload) {
  return apiRequest('/api/care/navigate', { method: 'POST', body: payload });
}

export async function fetchFirstAidTopics(topic = '') {
  const qs = topic ? `?topic=${encodeURIComponent(topic)}` : '';
  return apiRequest(`/api/care/first-aid${qs}`);
}

export async function fetchMedications() {
  return apiRequest('/api/medications');
}

export async function createMedication(payload) {
  return apiRequest('/api/medications', { method: 'POST', body: payload });
}

export async function toggleMedicationTaken(id, payload) {
  return apiRequest(`/api/medications/${id}/toggle`, { method: 'PATCH', body: payload });
}

export async function deleteMedication(id) {
  return apiRequest(`/api/medications/${id}`, { method: 'DELETE' });
}

export async function fetchMyData() {
  return apiRequest('/api/data');
}

export async function saveHealthNote(payload) {
  return apiRequest('/api/data/notes', { method: 'POST', body: payload });
}

export async function updateHealthNote(id, payload) {
  return apiRequest(`/api/data/notes/${id}`, { method: 'PATCH', body: payload });
}

export async function deleteHealthNote(id) {
  return apiRequest(`/api/data/notes/${id}`, { method: 'DELETE' });
}

export async function deleteAllMyData() {
  return apiRequest('/api/data/all', { method: 'DELETE' });
}

export async function fetchFactOfTheDay() {
  return apiRequest('/api/companion/fact-of-the-day');
}

export async function fetchRandomFunFact() {
  return apiRequest('/api/companion/fact');
}

export async function fetchRandomJoke() {
  return apiRequest('/api/companion/joke');
}

export async function fetchQuizOverview() {
  return apiRequest('/api/quiz/overview');
}

export async function fetchQuizQuestions(params = {}) {
  const qs = new URLSearchParams(params).toString();
  return apiRequest(`/api/quiz/questions${qs ? `?${qs}` : ''}`);
}

export async function submitQuizAnswer(payload) {
  return apiRequest('/api/quiz/answer', { method: 'POST', body: payload });
}

export async function generateAiQuizQuestion(payload) {
  return apiRequest('/api/quiz/generate', { method: 'POST', body: payload });
}

export async function fetchLeaderboard(scope = 'all_time') {
  return apiRequest(`/api/quiz/leaderboard?scope=${encodeURIComponent(scope)}`);
}

export async function updateLeaderboardOptIn(payload) {
  return apiRequest('/api/quiz/leaderboard-opt-in', { method: 'PATCH', body: payload });
}
