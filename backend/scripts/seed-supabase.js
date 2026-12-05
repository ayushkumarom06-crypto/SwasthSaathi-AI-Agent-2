import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env, isSupabaseConfigured } from '../config/env.js';
import { supabaseAdmin } from '../supabase.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  if (!isSupabaseConfigured() || !supabaseAdmin) {
    console.error('❌ Supabase is not configured in backend/.env. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.');
    process.exit(1);
  }

  console.log('🌱 Seeding SwasthSaathi Supabase database...');

  // 1. Badges
  const badges = [
    { code: 'first_spark', name: 'First Spark', description: 'Answered your first Brain Boost question', icon: 'sparkles', xp_threshold: 0 },
    { code: 'xp_100', name: '100 XP Scholar', description: 'Earned 100 Brain Boost XP', icon: 'award', xp_threshold: 100 },
    { code: 'xp_300', name: 'Silver League Learner', description: 'Reached 300 XP and Silver League', icon: 'trophy', xp_threshold: 300 },
    { code: 'xp_1000', name: 'Gold League Champion', description: 'Reached 1,000 XP and Gold League', icon: 'crown', xp_threshold: 1000 },
    { code: 'streak_3', name: '3-Day Streak', description: 'Practiced Brain Boost 3 days in a row', icon: 'flame', xp_threshold: 0 },
    { code: 'streak_7', name: '7-Day Streak', description: 'Practiced Brain Boost 7 days in a row', icon: 'zap', xp_threshold: 0 },
  ];
  const { error: bErr } = await supabaseAdmin.from('badges').upsert(badges, { onConflict: 'code' });
  if (bErr) throw bErr;
  console.log(`✅ Upserted ${badges.length} badges`);

  // 2. Quiz Questions (105 curated)
  const questions = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../data/quiz_questions.json'), 'utf8')
  );
  const { count: existingCount } = await supabaseAdmin
    .from('quiz_questions')
    .select('id', { count: 'exact', head: true });

  if ((existingCount || 0) < 100) {
    const rows = questions.map((q) => ({
      category: q.category,
      difficulty: q.difficulty,
      question: q.question,
      options: q.options,
      correct_index: q.correct_index,
      explanation: q.explanation,
      source: q.source || 'curated',
    }));
    const { error: qErr } = await supabaseAdmin.from('quiz_questions').insert(rows);
    if (qErr) throw qErr;
    console.log(`✅ Inserted ${rows.length} curated quiz questions`);
  } else {
    console.log(`ℹ️  Quiz questions already seeded (${existingCount} rows)`);
  }

  // 3. Create or locate Hackathon Demo User (DUMMY DATA ONLY)
  const demoEmail = env.DEMO_USER_EMAIL;
  const demoPassword = env.DEMO_USER_PASSWORD;

  const { data: userList } = await supabaseAdmin.auth.admin.listUsers();
  let demoUser = userList?.users?.find((u) => u.email === demoEmail);

  if (!demoUser) {
    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email: demoEmail,
      password: demoPassword,
      email_confirm: true,
      user_metadata: { display_name: 'Asha (Demo)' },
    });
    if (createErr) throw createErr;
    demoUser = created.user;
    console.log(`✅ Created Demo User (${demoEmail})`);
  } else {
    console.log(`ℹ️  Demo User already exists (${demoEmail})`);
  }

  const userId = demoUser.id;

  // Profile + Stats (Dummy data)
  await supabaseAdmin.from('profiles').upsert({
    user_id: userId,
    display_name: 'Asha (Demo)',
    preferred_language: 'hi',
    age_range: 'adult',
    region: 'Bihar',
    onboarding_completed: true,
    leaderboard_opt_in: true,
    nickname: 'Asha_CareDemo',
  }, { onConflict: 'user_id' });

  await supabaseAdmin.from('user_stats').upsert({
    user_id: userId,
    xp: 120,
    weekly_xp: 65,
    level: 2,
    streak_count: 3,
    last_active_date: new Date().toISOString().slice(0, 10),
  }, { onConflict: 'user_id' });

  // Sample Medications (Dummy)
  const { count: medCount } = await supabaseAdmin
    .from('medications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);

  if ((medCount || 0) === 0) {
    const { data: med } = await supabaseAdmin
      .from('medications')
      .insert([
        {
          user_id: userId,
          name: 'Metformin (Sample Demo)',
          dosage: '500mg',
          schedule: ['Morning', 'Night'],
          notes: 'Demo dummy entry — take after meals as printed on prescription',
          taken_log: [],
        },
        {
          user_id: userId,
          name: 'Amlodipine (Sample Demo)',
          dosage: '5mg',
          schedule: ['Morning'],
          notes: 'Demo dummy entry',
          taken_log: [],
        },
      ])
      .select('id');

    if (med?.[0]?.id) {
      await supabaseAdmin.from('reminders').insert({
        user_id: userId,
        medication_id: med[0].id,
        remind_at: '08:00',
        status: 'active',
      });
    }
    console.log('✅ Seeded dummy demo medications & reminder');
  }

  // Sample Health Note (Dummy)
  const { count: noteCount } = await supabaseAdmin
    .from('health_notes')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);

  if ((noteCount || 0) === 0) {
    await supabaseAdmin.from('health_notes').insert({
      user_id: userId,
      kind: 'question_for_doctor',
      content: 'Ask doctor at next CHC visit about repeating HbA1c in 3 months (Demo Dummy Note)',
    });
    console.log('✅ Seeded dummy demo health note');
  }

  console.log('🎉 Supabase seeding complete!');
}

main().catch((err) => {
  console.error('❌ Seed script failed:', err);
  process.exit(1);
});
