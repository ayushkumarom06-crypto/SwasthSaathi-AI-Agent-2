import { createAgentContext, MEDICAL_DISCLAIMER } from './framework.js';
import { runSafetyTriageAgent } from './safetyTriageAgent.js';
import { runOrchestratorAgent } from './orchestratorAgent.js';
import { runIntakeAgent } from './intakeAgent.js';
import { runExplainerAgent } from './explainerAgent.js';
import { runCareNavigatorAgent } from './careNavigatorAgent.js';
import { runReviewerAgent } from './reviewerAgent.js';
import { runCompanionAgent } from './companionAgent.js';

/**
 * Step 2 Intake Pipeline:
 * 1. Safety Triage on user text (immediate emergency override if red flag)
 * 2. Intake Agent converts voice/text/photo/PDF -> structured editable JSON
 * 3. Safety Triage re-scan on extracted summary/symptoms
 */
export async function runIntakePipeline({
  userId = null,
  conversationId = null,
  text = '',
  file = null,
  language = 'en',
  profile = null,
}) {
  const ctx = createAgentContext({ userId, conversationId, language, profile });

  // 1. Safety Triage on initial message
  const preTriage = await ctx.runAgent(
    'safety_triage',
    text || (file ? `File: ${file.originalname}` : 'Empty intake'),
    async () => ({
      output: await runSafetyTriageAgent({ text, language }),
    })
  );

  if (preTriage.output?.isEmergency) {
    ctx.state.disableFun = true;
    return {
      isEmergency: true,
      disableFun: true,
      emergencyMessage: preTriage.output.emergencyMessage,
      helplineNote: preTriage.output.helplineNote,
      understood: null,
      disclaimer: MEDICAL_DISCLAIMER,
      trace: ctx.state.trace,
    };
  }

  // 2. Intake Agent extraction
  const intakeRes = await ctx.runAgent(
    'intake',
    file ? `Extracting from ${file.originalname}` : `Parsing text (${text.slice(0, 60)})`,
    async () => ({
      output: await runIntakeAgent({ text, file, preferredLanguage: language }),
    })
  );

  const understood = intakeRes.output;
  const extractedTextForTriage = [
    understood?.summary,
    ...(understood?.symptoms || []),
  ]
    .filter(Boolean)
    .join(' ');

  // 3. Safety Triage on extracted symptoms/summary
  if (extractedTextForTriage && ctx.canRunTurn()) {
    const postTriage = await ctx.runAgent(
      'safety_triage',
      `Post-intake check: ${extractedTextForTriage.slice(0, 80)}`,
      async () => ({
        output: await runSafetyTriageAgent({
          text: extractedTextForTriage,
          language: understood?.language || language,
        }),
      })
    );
    if (postTriage.output?.isEmergency) {
      ctx.state.disableFun = true;
      return {
        isEmergency: true,
        disableFun: true,
        emergencyMessage: postTriage.output.emergencyMessage,
        helplineNote: postTriage.output.helplineNote,
        understood,
        disclaimer: MEDICAL_DISCLAIMER,
        trace: ctx.state.trace,
      };
    }
  }

  return {
    isEmergency: false,
    disableFun: Boolean(preTriage.output?.disableFun),
    understood,
    disclaimer: MEDICAL_DISCLAIMER,
    trace: ctx.state.trace,
  };
}

/**
 * Step 2 End-to-End Chat & Explanation Pipeline:
 * 1. Safety Triage Agent (immediate emergency override)
 * 2. Orchestrator Agent (intent + language + distress detection)
 * 3. Explainer Agent (with native function calling tools)
 * 4. Reviewer Agent critique loop (max 2 revision rounds, max 6 total agent turns)
 */
export async function runChatPipeline({
  userId = null,
  conversationId = null,
  message = '',
  confirmedIntake = null,
  language = 'en',
  profile = null,
}) {
  const ctx = createAgentContext({ userId, conversationId, language, profile });

  const combinedInput = [
    message,
    confirmedIntake?.summary,
    ...(confirmedIntake?.symptoms || []),
  ]
    .filter(Boolean)
    .join(' ');

  // 1. Safety Triage (always first!)
  const triageRes = await ctx.runAgent(
    'safety_triage',
    combinedInput.slice(0, 120) || 'Empty message',
    async () => ({
      output: await runSafetyTriageAgent({ text: combinedInput, language }),
    })
  );

  if (triageRes.output?.isEmergency) {
    ctx.state.disableFun = true;
    const compEmerg = ctx.canRunTurn()
      ? await ctx.runAgent('companion', 'Serious emergency tone check', async () =>
          runCompanionAgent({
            message: combinedInput,
            intent: 'emergency',
            language,
            isEmergency: true,
            disableFun: true,
            companionName: profile?.companion_settings?.customName || 'Saathi',
          })
        )
      : null;

    return {
      reply: triageRes.output.emergencyMessage,
      helplineNote: triageRes.output.helplineNote,
      intent: 'emergency',
      language,
      isEmergency: true,
      disableFun: true,
      companion: compEmerg?.output || {
        tone: 'serious',
        companionLine: 'Please seek emergency care right away.',
        reactionState: 'concerned',
        includedJoke: false,
      },
      valueCards: [],
      medicineCards: [],
      questionsForDoctor: [],
      kbCitations: [],
      disclaimer: MEDICAL_DISCLAIMER,
      hitTurnLimit: ctx.state.hitTurnLimit,
      trace: ctx.state.trace,
    };
  }

  if (triageRes.output?.disableFun) {
    ctx.state.disableFun = true;
  }

  // 2. Orchestrator Agent
  const orchRes = await ctx.runAgent(
    'orchestrator',
    `Classify: ${combinedInput.slice(0, 100)}`,
    async () => ({
      output: await runOrchestratorAgent({
        text: message,
        confirmedIntake,
        preferredLanguage: language,
      }),
    })
  );

  const intent = orchRes.output?.intent || 'report_explain';
  const activeLanguage = orchRes.output?.detectedLanguage || language;
  if (orchRes.output?.involvesPainOrDistress) {
    ctx.state.disableFun = true;
  }

  // 3. Specialist Agent (Care Navigator or Explainer) + 4. Reviewer critique loop
  let bestDraft = null;
  let revisionFeedback = null;
  const useCareNavigator = intent === 'care_navigation' || intent === 'first_aid';

  while (ctx.canRunTurn()) {
    const specialistAgentName = useCareNavigator ? 'care_navigator' : 'explainer';
    const specialistRes = await ctx.runAgent(
      specialistAgentName,
      revisionFeedback
        ? `Revising ${specialistAgentName} (${intent}) per Reviewer feedback`
        : `Running ${specialistAgentName} (${intent}) in ${activeLanguage}`,
      async () =>
        useCareNavigator
          ? await runCareNavigatorAgent({
              message: combinedInput,
              intent,
              language: activeLanguage,
              profile,
              revisionFeedback,
            })
          : await runExplainerAgent({
              message,
              intent,
              confirmedIntake,
              language: activeLanguage,
              revisionFeedback,
            })
    );

    if (specialistRes.skipped || !specialistRes.output) break;
    bestDraft = specialistRes.output;

    if (!ctx.canRunTurn()) {
      ctx.state.hitTurnLimit = true;
      break;
    }

    const reviewRes = await ctx.runAgent(
      'reviewer',
      `Reviewing ${intent} draft for safety & clarity`,
      async () => ({
        output: await runReviewerAgent({
          draftOutput: bestDraft,
          language: activeLanguage,
          intent,
        }),
      })
    );

    if (reviewRes.skipped || reviewRes.output?.approved) {
      break;
    }

    if (!ctx.canRevise()) {
      ctx.state.hitRevisionLimit = true;
      break;
    }

    ctx.incrementRevision();
    revisionFeedback =
      reviewRes.output?.revisionInstructions ||
      (reviewRes.output?.issues || []).join('; ') ||
      'Ensure simple, non-diagnostic language with doctor confirmation reminder.';
  }

  let companionOut = {
    tone: ctx.state.disableFun ? 'serious' : 'fun',
    companionLine: '',
    reactionState: 'speaking',
    includedJoke: false,
  };
  if (ctx.canRunTurn()) {
    const compRes = await ctx.runAgent(
      'companion',
      `Set ${ctx.state.disableFun ? 'serious' : 'fun'} tone for ${intent}`,
      async () =>
        runCompanionAgent({
          message,
          intent,
          language: activeLanguage,
          isEmergency: false,
          disableFun: ctx.state.disableFun,
          companionName: profile?.companion_settings?.customName || 'Saathi',
          personality: profile?.companion_settings?.personality ?? 60,
        })
    );
    if (compRes.output) companionOut = compRes.output;
  }

  let replyText =
    bestDraft?.explanationText ||
    'I could not complete a full explanation right now. Please share your report or question with a qualified doctor.';

  if (ctx.state.hitTurnLimit || ctx.state.hitRevisionLimit) {
    replyText +=
      '\n\n(Note: SwasthSaathi reached its safety turn limit and returned the clearest summary available. Always confirm with a qualified doctor.)';
  }

  return {
    reply: replyText,
    intent,
    language: activeLanguage,
    isEmergency: false,
    disableFun: ctx.state.disableFun,
    companion: companionOut,
    valueCards: bestDraft?.valueCards || [],
    medicineCards: bestDraft?.medicineCards || [],
    recommendedDoctorOrFacility: bestDraft?.recommendedDoctorOrFacility || null,
    nearbyCareChecklist: bestDraft?.nearbyCareChecklist || [],
    schemes: bestDraft?.schemes || [],
    firstAidGuide: bestDraft?.firstAidGuide || null,
    questionsForDoctor: bestDraft?.questionsForDoctor || [],
    kbCitations: bestDraft?.kbCitations || [],
    disclaimer: MEDICAL_DISCLAIMER,
    hitTurnLimit: ctx.state.hitTurnLimit,
    hitRevisionLimit: ctx.state.hitRevisionLimit,
    trace: ctx.state.trace,
  };
}
