import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { supabaseAdmin } from '../supabase.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const quizSeedData = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../data/quiz_questions.json'), 'utf8')
);

// In-memory store for local preview mode (when Supabase is not configured)
const localQuizStats = new Map();
const localQuizAttempts = new Map();
const localLeaderboardOptIn = new Map();

const BADGE_CATALOG = [
  { code: 'first_spark', name: 'First Spark', description: 'Answered your first Brain Boost question', icon: 'sparkles', xp_threshold: 0 },
  { code: 'xp_100', name: '100 XP Scholar', description: 'Earned 100 Brain Boost XP', icon: 'award', xp_threshold: 100 },
  { code: 'xp_300', name: 'Silver League Learner', description: 'Reached 300 XP and Silver League', icon: 'trophy', xp_threshold: 300 },
  { code: 'xp_1000', name: 'Gold League Champion', description: 'Reached 1,000 XP and Gold League', icon: 'crown', xp_threshold: 1000 },
  { code: 'streak_3', name: '3-Day Streak', description: 'Practiced Brain Boost 3 days in a row', icon: 'flame', xp_threshold: 0 },
  { code: 'streak_7', name: '7-Day Streak', description: 'Practiced Brain Boost 7 days in a row', icon: 'zap', xp_threshold: 0 },
];

const UNLOCK_THRESHOLDS = [
  { id: 'bow', xp: 40 },
  { id: 'bamboo-panda', xp: 50 },
  { id: 'sprout-plant', xp: 50 },
  { id: 'hat', xp: 80 },
  { id: 'ember-fox', xp: 100 },
  { id: 'pebble-penguin', xp: 100 },
  { id: 'headphones', xp: 120 },
  { id: 'nimbus-cloud', xp: 150 },
  { id: 'cape', xp: 160 },
  { id: 'zippy-dragon', xp: 200 },
  { id: 'doctors_cap', xp: 200 },
  { id: 'cotton-bunny', xp: 250 },
];

const PROFANITY_LIST = [
  'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'dick', 'cunt', 'slut', 'whore',
  'nigger', 'faggot', 'retard', 'idiot', 'stupid', 'porn', 'sex', 'nazi',
  'madarchod', 'behenchod', 'chutiya', 'bhosdike', 'gaandu', 'harami', 'kamina',
];

export function computeLeague(xp) {
  if (xp >= 1000) return 'Gold';
  if (xp >= 300) return 'Silver';
  return 'Bronze';
}

export function validateCleanNickname(nickname) {
  const trimmed = String(nickname || '').trim();
  if (trimmed.length < 3 || trimmed.length > 20) {
    return { valid: false, reason: 'Nickname must be between 3 and 20 characters.' };
  }
  if (!/^[a-zA-Z0-9 _-]+$/.test(trimmed)) {
    return { valid: false, reason: 'Nickname can only contain letters, numbers, spaces, - and _.' };
  }
  const normalized = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const bad of PROFANITY_LIST) {
    if (normalized.includes(bad)) {
      return { valid: false, reason: 'Please choose a respectful, family-friendly nickname.' };
    }
  }
  return { valid: true, nickname: trimmed };
}

// --- Zod Schemas ---

export const GetQuizQuestionsInputSchema = z.object({
  category: z.string().optional().default('All'),
  difficulty: z.enum(['all', 'easy', 'medium', 'hard']).optional().default('all'),
  count: z.coerce.number().int().min(1).max(20).optional().default(5),
  dailyChallenge: z.boolean().optional().default(false),
});

export const SubmitQuizAnswerInputSchema = z.object({
  questionId: z.string().min(1),
  selectedIndex: z.coerce.number().int().min(0).max(3),
  isDailyChallenge: z.boolean().optional().default(false),
});

function getTodayDateStr() {
  return new Date().toISOString().slice(0, 10);
}

function getYesterdayDateStr() {
  return new Date(Date.now() - 86400000).toISOString().slice(0, 10);
}

function deterministicDailySelection(questions, dateStr, count = 5) {
  let seed = 0;
  for (const ch of dateStr) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const copy = [...questions];
  for (let i = copy.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

async function getQuestionPool() {
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin.from('quiz_questions').select('*').limit(300);
    if (!error && data && data.length > 0) {
      return data;
    }
  }
  return quizSeedData;
}

export async function getQuizQuestions(rawInput = {}, context = {}) {
  const input = GetQuizQuestionsInputSchema.parse(rawInput);
  const { userId = 'local-demo' } = context;
  const today = getTodayDateStr();
  const pool = await getQuestionPool();

  // Check if Daily Challenge already completed today
  let dailyCompletedCount = 0;
  if (supabaseAdmin && context.userId && context.userId !== 'local-demo') {
    const { count } = await supabaseAdmin
      .from('quiz_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', context.userId)
      .eq('is_daily_challenge', true)
      .eq('challenge_date', today);
    dailyCompletedCount = count || 0;
  } else {
    const attempts = localQuizAttempts.get(userId) || [];
    dailyCompletedCount = attempts.filter((a) => a.is_daily_challenge && a.challenge_date === today).length;
  }

  if (input.dailyChallenge) {
    const selected = deterministicDailySelection(pool, today, 5).map((q) => ({
      id: q.id,
      category: q.category,
      difficulty: q.difficulty,
      question: q.question,
      options: q.options,
    }));
    return {
      dailyChallenge: true,
      alreadyCompletedToday: dailyCompletedCount >= 5,
      answeredToday: dailyCompletedCount,
      questions: selected,
    };
  }

  let filtered = pool;
  if (input.category && input.category !== 'All') {
    filtered = filtered.filter((q) => q.category.toLowerCase() === input.category.toLowerCase());
  }
  if (input.difficulty && input.difficulty !== 'all') {
    filtered = filtered.filter((q) => q.difficulty === input.difficulty);
  }
  if (filtered.length === 0) filtered = pool;

  const shuffled = [...filtered].sort(() => Math.random() - 0.5).slice(0, input.count);
  return {
    dailyChallenge: false,
    alreadyCompletedToday: dailyCompletedCount >= 5,
    questions: shuffled.map((q) => ({
      id: q.id,
      category: q.category,
      difficulty: q.difficulty,
      question: q.question,
      options: q.options,
    })),
  };
}

export async function submitQuizAnswer(rawInput, context = {}) {
  const input = SubmitQuizAnswerInputSchema.parse(rawInput);
  const { userId = 'local-demo' } = context;
  const today = getTodayDateStr();
  const yesterday = getYesterdayDateStr();

  const pool = await getQuestionPool();
  const question = pool.find((q) => String(q.id) === String(input.questionId));
  if (!question) {
    throw new Error('Quiz question not found.');
  }

  const isCorrect = Number(input.selectedIndex) === Number(question.correct_index);

  // Server-side XP calculation
  const baseXp = question.difficulty === 'hard' ? 35 : question.difficulty === 'medium' ? 25 : 15;
  let xpEarned = isCorrect ? baseXp + (input.isDailyChallenge ? 10 : 0) : 0;

  if (supabaseAdmin && context.userId && context.userId !== 'local-demo') {
    // Enforce daily challenge 5-question cap per day
    if (input.isDailyChallenge) {
      const { count } = await supabaseAdmin
        .from('quiz_attempts')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', context.userId)
        .eq('is_daily_challenge', true)
        .eq('challenge_date', today);
      if ((count || 0) >= 5) {
        xpEarned = 0;
      }
    }

    await supabaseAdmin.from('quiz_attempts').insert({
      user_id: context.userId,
      question_id: question.id,
      selected_index: input.selectedIndex,
      is_correct: isCorrect,
      xp_earned: xpEarned,
      is_daily_challenge: input.isDailyChallenge,
      challenge_date: today,
    });

    const { data: stats } = await supabaseAdmin
      .from('user_stats')
      .select('*')
      .eq('user_id', context.userId)
      .maybeSingle();

    const prevXp = stats?.xp || 0;
    const newXp = prevXp + xpEarned;
    const currentWeekStart = getWeekStartStr();
    const prevWeekly = stats?.week_start_date === currentWeekStart ? stats?.weekly_xp || 0 : 0;
    const newWeekly = prevWeekly + xpEarned;
    const prevStreak = stats?.streak_count || 0;
    const newStreak =
      stats?.last_active_date === today
        ? Math.max(1, prevStreak)
        : stats?.last_active_date === yesterday
        ? prevStreak + 1
        : 1;
    const newLevel = Math.floor(newXp / 100) + 1;

    await supabaseAdmin
      .from('user_stats')
      .upsert({
        user_id: context.userId,
        xp: newXp,
        weekly_xp: newWeekly,
        week_start_date: currentWeekStart,
        level: newLevel,
        streak_count: newStreak,
        last_active_date: today,
      });

    // Unlock companion items based on new XP
    const { data: prof } = await supabaseAdmin
      .from('profiles')
      .select('unlocked_items')
      .eq('user_id', context.userId)
      .maybeSingle();

    const existingUnlocked = Array.isArray(prof?.unlocked_items) ? prof.unlocked_items : [];
    const unlockedSet = new Set(existingUnlocked);
    for (const item of UNLOCK_THRESHOLDS) {
      if (newXp >= item.xp) unlockedSet.add(item.id);
    }
    if (unlockedSet.size > existingUnlocked.length) {
      await supabaseAdmin
        .from('profiles')
        .update({ unlocked_items: Array.from(unlockedSet) })
        .eq('user_id', context.userId);
    }

    // Award badges if seeded in badges table
    const earnedBadges = await evaluateAndAwardSupabaseBadges(context.userId, { xp: newXp, streak: newStreak });

    return {
      questionId: question.id,
      isCorrect,
      correctIndex: question.correct_index,
      explanation: question.explanation,
      xpEarned,
      stats: {
        xp: newXp,
        weeklyXp: newWeekly,
        level: newLevel,
        streakCount: newStreak,
        league: computeLeague(newXp),
      },
      newlyEarnedBadges: earnedBadges,
    };
  }

  // Local dev mode
  const attempts = localQuizAttempts.get(userId) || [];
  if (input.isDailyChallenge) {
    const todayCount = attempts.filter((a) => a.is_daily_challenge && a.challenge_date === today).length;
    if (todayCount >= 5) xpEarned = 0;
  }
  attempts.push({
    question_id: question.id,
    is_correct: isCorrect,
    xp_earned: xpEarned,
    is_daily_challenge: input.isDailyChallenge,
    challenge_date: today,
  });
  localQuizAttempts.set(userId, attempts);

  const cur = localQuizStats.get(userId) || {
    xp: 0,
    weekly_xp: 0,
    level: 1,
    streak_count: 0,
    last_active_date: null,
    badges: [],
  };

  cur.xp += xpEarned;
  cur.weekly_xp += xpEarned;
  cur.level = Math.floor(cur.xp / 100) + 1;
  cur.streak_count =
    cur.last_active_date === today
      ? Math.max(1, cur.streak_count)
      : cur.last_active_date === yesterday
      ? cur.streak_count + 1
      : 1;
  cur.last_active_date = today;

  const earnedNow = [];
  for (const b of BADGE_CATALOG) {
    const qualifies =
      b.code === 'first_spark' ||
      (b.xp_threshold > 0 && cur.xp >= b.xp_threshold) ||
      (b.code === 'streak_3' && cur.streak_count >= 3) ||
      (b.code === 'streak_7' && cur.streak_count >= 7);
    if (qualifies && !cur.badges.some((eb) => eb.code === b.code)) {
      cur.badges.push(b);
      earnedNow.push(b);
    }
  }
  localQuizStats.set(userId, cur);

  return {
    questionId: question.id,
    isCorrect,
    correctIndex: question.correct_index,
    explanation: question.explanation,
    xpEarned,
    stats: {
      xp: cur.xp,
      weeklyXp: cur.weekly_xp,
      level: cur.level,
      streakCount: cur.streak_count,
      league: computeLeague(cur.xp),
    },
    newlyEarnedBadges: earnedNow,
  };
}

function getWeekStartStr() {
  const d = new Date();
  const day = d.getUTCDay();
  const diff = d.getUTCDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), diff));
  return monday.toISOString().slice(0, 10);
}

async function evaluateAndAwardSupabaseBadges(userId, { xp, streak }) {
  if (!supabaseAdmin) return [];
  const { data: allBadges } = await supabaseAdmin.from('badges').select('*');
  if (!allBadges || allBadges.length === 0) return [];

  const { data: existing } = await supabaseAdmin
    .from('user_badges')
    .select('badge_id')
    .eq('user_id', userId);
  const owned = new Set((existing || []).map((e) => e.badge_id));
  const newly = [];

  for (const b of allBadges) {
    if (owned.has(b.id)) continue;
    const qualifies =
      b.code === 'first_spark' ||
      (b.xp_threshold > 0 && xp >= b.xp_threshold) ||
      (b.code === 'streak_3' && streak >= 3) ||
      (b.code === 'streak_7' && streak >= 7);
    if (qualifies) {
      const { error } = await supabaseAdmin.from('user_badges').insert({ user_id: userId, badge_id: b.id });
      if (!error) newly.push(b);
    }
  }
  return newly;
}

export async function getUserQuizOverview(context = {}) {
  const { userId = 'local-demo' } = context;

  if (supabaseAdmin && context.userId && context.userId !== 'local-demo') {
    const [{ data: stats }, { data: ub }, { data: prof }] = await Promise.all([
      supabaseAdmin.from('user_stats').select('*').eq('user_id', userId).maybeSingle(),
      supabaseAdmin.from('user_badges').select('badge_id, earned_at, badges(*)').eq('user_id', userId),
      supabaseAdmin.from('profiles').select('leaderboard_opt_in, nickname').eq('user_id', userId).maybeSingle(),
    ]);
    const xp = stats?.xp || 0;
    return {
      stats: {
        xp,
        weeklyXp: stats?.weekly_xp || 0,
        level: stats?.level || 1,
        streakCount: stats?.streak_count || 0,
        league: computeLeague(xp),
      },
      badges: (ub || []).map((x) => x.badges).filter(Boolean),
      leaderboardOptIn: Boolean(prof?.leaderboard_opt_in),
      nickname: prof?.nickname || '',
    };
  }

  const cur = localQuizStats.get(userId) || { xp: 0, weekly_xp: 0, level: 1, streak_count: 0, badges: [] };
  const opt = localLeaderboardOptIn.get(userId) || { optIn: false, nickname: '' };
  return {
    stats: {
      xp: cur.xp,
      weeklyXp: cur.weekly_xp,
      level: cur.level,
      streakCount: cur.streak_count,
      league: computeLeague(cur.xp),
    },
    badges: cur.badges,
    leaderboardOptIn: opt.optIn,
    nickname: opt.nickname,
  };
}

export async function getLeaderboard({ scope = 'all_time', userId = 'local-demo' } = {}) {
  if (supabaseAdmin && userId !== 'local-demo') {
    const viewName = scope === 'weekly' ? 'leaderboard_weekly' : 'leaderboard';
    const { data: rows, error } = await supabaseAdmin
      .from(viewName)
      .select('nickname, companion_id, xp, league')
      .order('xp', { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);

    const { data: prof } = await supabaseAdmin
      .from('profiles')
      .select('nickname, leaderboard_opt_in')
      .eq('user_id', userId)
      .maybeSingle();

    const list = rows || [];
    const myIdx = prof?.leaderboard_opt_in && prof?.nickname
      ? list.findIndex((r) => r.nickname === prof.nickname)
      : -1;
    const myRank = myIdx >= 0 ? myIdx + 1 : null;
    const nextRankXp = myIdx > 0 ? list[myIdx - 1].xp : null;

    return {
      scope,
      entries: list,
      myRank,
      nextRankXp,
      optedIn: Boolean(prof?.leaderboard_opt_in),
    };
  }

  // Local mode simulated community peers (strictly nickname, companion_id, xp, league)
  const peers = [
    { nickname: 'StarGazer_IN', companion_id: 'nimbus-cloud', xp: scope === 'weekly' ? 180 : 1120, league: 'Gold' },
    { nickname: 'GreenSprout', companion_id: 'sprout-plant', xp: scope === 'weekly' ? 140 : 460, league: 'Silver' },
    { nickname: 'WiseOwl_99', companion_id: 'saathi-owl', xp: scope === 'weekly' ? 95 : 280, league: 'Bronze' },
    { nickname: 'BoltLearner', companion_id: 'bolt-robot', xp: scope === 'weekly' ? 60 : 120, league: 'Bronze' },
  ];

  const opt = localLeaderboardOptIn.get(userId);
  const myStats = localQuizStats.get(userId) || { xp: 0, weekly_xp: 0 };
  if (opt?.optIn && opt?.nickname) {
    peers.push({
      nickname: opt.nickname,
      companion_id: opt.companionId || 'saathi-owl',
      xp: scope === 'weekly' ? myStats.weekly_xp : myStats.xp,
      league: computeLeague(myStats.xp),
    });
  }
  peers.sort((a, b) => b.xp - a.xp);
  const myIdx = opt?.optIn ? peers.findIndex((p) => p.nickname === opt.nickname) : -1;

  return {
    scope,
    entries: peers,
    myRank: myIdx >= 0 ? myIdx + 1 : null,
    nextRankXp: myIdx > 0 ? peers[myIdx - 1].xp : null,
    optedIn: Boolean(opt?.optIn),
  };
}

export async function updateLeaderboardOptIn({ optIn, nickname, companionId = 'saathi-owl', userId = 'local-demo', supabase = null }) {
  if (optIn) {
    const check = validateCleanNickname(nickname);
    if (!check.valid) {
      const err = new Error(check.reason);
      err.status = 400;
      throw err;
    }
    nickname = check.nickname;
  }

  if (supabase && userId !== 'local-demo') {
    const patch = {
      leaderboard_opt_in: Boolean(optIn),
      ...(nickname ? { nickname } : {}),
    };
    const { error } = await supabase.from('profiles').update(patch).eq('user_id', userId);
    if (error) throw new Error(error.message);
    return { optedIn: Boolean(optIn), nickname: nickname || '' };
  }

  localLeaderboardOptIn.set(userId, { optIn: Boolean(optIn), nickname: nickname || '', companionId });
  return { optedIn: Boolean(optIn), nickname: nickname || '' };
}
