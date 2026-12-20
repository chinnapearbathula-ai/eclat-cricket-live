import type {
  BallEvent,
  Match,
  MatchInnings,
  TeluguCommentaryCategory,
  TeluguCommentaryEntry,
  TeluguCommentarySettings,
} from "@/types/cricket";

export interface TeluguCommentaryContext {
  match: Match;
  innings: MatchInnings;
  ball: BallEvent | null;
  outcomeType?: "ball" | "match_win" | "match_loss";
  strikerName: string;
  strikerStats: {
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    strikeRate: number;
    battingStyle?: string;
  };
  nonStrikerName: string;
  nonStrikerStats: {
    runs: number;
    balls: number;
  };
  bowlerName: string;
  bowlerStats: {
    oversDisplay: string;
    maidens: number;
    runsConceded: number;
    wickets: number;
    economy: number;
    bowlingStyle?: string;
  };
  battingTeamName: string;
  bowlingTeamName: string;
  teamRuns: number;
  teamWickets: number;
  oversDisplay: string;
  oversLimit: number;
  currentRunRate: number;
  requiredRunRate: number | null;
  target: number | null;
  remainingRuns: number | null;
  remainingBalls: number;
  partnershipRuns: number;
  partnershipBalls: number;
  previousBallsSummary: string[];
  previousOverSummary: string | null;
  justCompletedMaidenOver: boolean;
  isFinalOver: boolean;
  isLastBallFinish: boolean;
  matchSituationHeadline: string;
  tournamentImportance: string;
}

export interface TeluguGenerationResult {
  commentaryText: string;
  category: TeluguCommentaryCategory;
  provider: string;
  generationStatus: "success" | "fallback";
  errorMessage: string | null;
}

export const DEFAULT_TELUGU_SETTINGS: Omit<
  TeluguCommentarySettings,
  "id" | "updated_at"
> = {
  scope: "global",
  is_enabled: true,
  match_filter_mode: "all",
  selected_match_ids: [],
  disabled_match_ids: [],
  style: "balanced",
  comedy_intensity: "medium",
  serious_frequency: "medium",
  player_humour: true,
  situation_humour: true,
  family_safe: true,
  language_mode: "telugu_english",
  total_generated: 0,
  ai_requests_count: 0,
  failed_requests_count: 0,
  last_success_at: null,
  last_error_message: null,
  last_provider: null,
};

export function getConfiguredAiProviderInfo(): {
  configured: boolean;
  provider: "gemini" | "vercel_ai_gateway" | "openai" | "none";
  model: string;
} {
  const forced = process.env.TELUGU_AI_PROVIDER?.toLowerCase();
  const geminiKey =
    process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  const gatewayKey = process.env.AI_GATEWAY_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  if ((forced === "gemini" || !forced) && geminiKey) {
    return {
      configured: true,
      provider: "gemini",
      model: process.env.TELUGU_AI_MODEL || "gemini-2.5-flash",
    };
  }
  if ((forced === "vercel_ai_gateway" || !forced) && gatewayKey) {
    return {
      configured: true,
      provider: "vercel_ai_gateway",
      model: process.env.TELUGU_AI_MODEL || "google/gemini-2.5-flash",
    };
  }
  if ((forced === "openai" || !forced) && openaiKey) {
    return {
      configured: true,
      provider: "openai",
      model: process.env.TELUGU_AI_MODEL || "gpt-4o-mini",
    };
  }
  return { configured: false, provider: "none", model: "fallback" };
}

export function isMatchCommentaryEnabled(
  settings: TeluguCommentarySettings | null | undefined,
  matchId: string
): boolean {
  if (!settings) return true;
  if (!settings.is_enabled) return false;
  if (settings.disabled_match_ids?.includes(matchId)) return false;
  if (settings.match_filter_mode === "selected") {
    return settings.selected_match_ids?.includes(matchId) ?? false;
  }
  return true;
}

export function classifyCommentaryCategory(
  ctx: TeluguCommentaryContext
): TeluguCommentaryCategory {
  if (ctx.outcomeType === "match_win") return "match_win";
  if (ctx.outcomeType === "match_loss") return "match_loss";

  const ball = ctx.ball;
  if (!ball) return "general";

  if (ctx.isLastBallFinish) return "last_ball_finish";
  if (ball.is_wicket) {
    if (ball.dismissal_type === "run_out") return "run_out";
    return "wicket";
  }
  if (ctx.justCompletedMaidenOver) return "maiden_over";
  if (ball.extra_type === "wide") return "wide";
  if (ball.extra_type === "no_ball") return "no_ball";
  if (ball.extra_type === "bye" || ball.extra_type === "leg_bye") {
    return "bye_leg_bye";
  }
  if (ball.is_boundary_six || ball.runs_off_bat >= 6) return "six";
  if (ball.is_boundary_four || ball.runs_off_bat === 4) return "four";
  if (
    ctx.isFinalOver &&
    ctx.oversLimit >= 2 &&
    ball.ball_in_over === 1 &&
    ball.total_runs <= 1
  ) {
    return "last_over";
  }
  if (ball.total_runs === 0) return "dot_ball";
  if (ball.total_runs === 1) return "single";
  if (ball.total_runs === 2) return "double";
  if (ball.total_runs === 3) return "triple";
  return "general";
}

export function buildTeluguCommentaryPrompt(
  ctx: TeluguCommentaryContext,
  settings: TeluguCommentarySettings,
  recentHistory: TeluguCommentaryEntry[]
): { system: string; user: string } {
  const category = classifyCommentaryCategory(ctx);
  const recentTexts = recentHistory
    .slice(0, 8)
    .map((h) => `- (${h.category}) ${h.commentary_text}`)
    .join("\n");

  const styleGuide: Record<TeluguCommentarySettings["style"], string> = {
    comedy:
      "Lead with lively, friendly Telugu cricket humour, witty crowd/fielder observations, and energetic entertainment while keeping the score details accurate.",
    professional:
      "Deliver crisp, insightful Telugu broadcast cricket analysis focused on line & length, strike rotation, field placement, and match pressure.",
    mass: "Deliver high-energy stadium-style Telugu commentary with exciting punches and crowd-pleasing reactions on boundaries, wickets, and crunch moments.",
    balanced:
      "Mix sharp cricket analysis, natural situational humour, and exciting energy naturally. Do not force jokes onto every ball; become serious during wickets or tight chases.",
  };

  const langRule =
    settings.language_mode === "telugu_only"
      ? "Write strictly in natural conversational Telugu script without English words where Telugu equivalents exist."
      : "Write natural conversational Telugu script blended smoothly with common cricket English terms (such as boundary, strike rate, Yorker, run rate, wicket, partnership, fielders) written naturally in Telugu script or clean cricket words.";

  const system = [
    "You are an expert, entertaining Telugu TV cricket commentator covering an ECLAT Engineering Consultants cricket match.",
    styleGuide[settings.style],
    `Comedy intensity: ${settings.comedy_intensity}. Serious analysis frequency: ${settings.serious_frequency}.`,
    `Player-based humour: ${settings.player_humour ? "enabled when natural" : "off"}. Match-situation humour: ${settings.situation_humour ? "enabled" : "off"}.`,
    settings.family_safe
      ? "Keep every joke 100% friendly, clean, and family/workplace-safe."
      : "Keep humour friendly and respectful.",
    langRule,
    "CRITICAL RULES:",
    "1. Output ONLY 1 to 2 natural Telugu sentences (max ~45 words). No markdown, no quotes, no speaker prefix.",
    "2. NEVER invent scores, milestones, or events not given in the match context.",
    "3. NEVER repeat phrasing, metaphors, or jokes from the Recent Commentary History below.",
    "4. Vary openings and structure every single ball — use player names naturally without forcing all names into every line.",
  ].join("\n");

  const ballSummary = ctx.ball
    ? `Over ${ctx.ball.over_number}.${ctx.ball.ball_in_over} | Runs off bat: ${ctx.ball.runs_off_bat} | Total runs on ball: ${ctx.ball.total_runs} | Extra: ${ctx.ball.extra_type ?? "none"} | Wicket: ${ctx.ball.is_wicket ? ctx.ball.dismissal_type ?? "out" : "no"}`
    : `Match Summary Event: ${ctx.outcomeType ?? "general"}`;

  const user = [
    `Event Category: ${category}`,
    `Match: ${ctx.match.match_name} (${ctx.tournamentImportance})`,
    `Batting Team: ${ctx.battingTeamName} ${ctx.teamRuns}/${ctx.teamWickets} in ${ctx.oversDisplay}/${ctx.oversLimit} overs (CRR: ${ctx.currentRunRate.toFixed(2)})`,
    `Bowling Team: ${ctx.bowlingTeamName}`,
    ctx.target !== null
      ? `Target: ${ctx.target} | Need ${ctx.remainingRuns ?? 0} runs off ${ctx.remainingBalls} balls (RRR: ${ctx.requiredRunRate?.toFixed(2) ?? "N/A"})`
      : "First Innings / Setting Target",
    `Match Situation: ${ctx.matchSituationHeadline}`,
    `Ball Event: ${ballSummary}`,
    `Striker: ${ctx.strikerName} (${ctx.strikerStats.runs} runs off ${ctx.strikerStats.balls} balls, ${ctx.strikerStats.fours}x4, ${ctx.strikerStats.sixes}x6, SR ${ctx.strikerStats.strikeRate})`,
    `Non-Striker: ${ctx.nonStrikerName} (${ctx.nonStrikerStats.runs} off ${ctx.nonStrikerStats.balls})`,
    `Bowler: ${ctx.bowlerName} (${ctx.bowlerStats.oversDisplay} ov, ${ctx.bowlerStats.maidens} maidens, ${ctx.bowlerStats.runsConceded} runs, ${ctx.bowlerStats.wickets} wkts, Econ ${ctx.bowlerStats.economy})`,
    `Current Partnership: ${ctx.partnershipRuns} runs (${ctx.partnershipBalls} balls)`,
    `Previous Balls in Innings: ${ctx.previousBallsSummary.join(", ") || "Opening delivery"}`,
    `Previous Over: ${ctx.previousOverSummary || "N/A"}`,
    ctx.justCompletedMaidenOver ? "Note: Bowler just completed a MAIDEN over!" : "",
    ctx.isFinalOver ? "Note: This is the FINAL over of the innings!" : "",
    recentTexts
      ? `Recent Commentary History (DO NOT REPEAT):\n${recentTexts}`
      : "No prior commentary yet.",
    "Generate fresh, human-sounding Telugu commentary for this exact delivery/moment now:",
  ]
    .filter(Boolean)
    .join("\n");

  return { system, user };
}

export function validateGeneratedTeluguText(
  text: string | null | undefined,
  recentHistory: TeluguCommentaryEntry[]
): { valid: boolean; cleaned: string; reason?: string } {
  const cleaned = (text ?? "")
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length < 12) {
    return { valid: false, cleaned, reason: "Response too short" };
  }
  if (!/[\u0C00-\u0C7F]/.test(cleaned)) {
    return { valid: false, cleaned, reason: "Missing Telugu script" };
  }
  const recentSet = new Set(
    recentHistory.slice(0, 12).map((h) => h.commentary_text.trim())
  );
  if (recentSet.has(cleaned)) {
    return { valid: false, cleaned, reason: "Duplicate of recent commentary" };
  }
  return { valid: true, cleaned };
}

async function callConfiguredAiProvider(
  prompt: { system: string; user: string }
): Promise<{ text: string; provider: string } | null> {
  const info = getConfiguredAiProviderInfo();
  if (!info.configured || info.provider === "none") {
    return null;
  }

  if (info.provider === "gemini") {
    const apiKey =
      process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(info.model)}:generateContent?key=${encodeURIComponent(apiKey!)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: prompt.system }] },
          contents: [{ role: "user", parts: [{ text: prompt.user }] }],
          generationConfig: {
            temperature: 0.92,
            maxOutputTokens: 180,
          },
        }),
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) {
      throw new Error(`Gemini API HTTP ${res.status}`);
    }
    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text =
      json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join(" ") ??
      "";
    return { text, provider: "gemini" };
  }

  const endpoint =
    info.provider === "vercel_ai_gateway"
      ? "https://ai-gateway.vercel.sh/v1/chat/completions"
      : "https://api.openai.com/v1/chat/completions";
  const bearer =
    info.provider === "vercel_ai_gateway"
      ? process.env.AI_GATEWAY_API_KEY
      : process.env.OPENAI_API_KEY;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${bearer}`,
    },
    body: JSON.stringify({
      model: info.model,
      temperature: 0.92,
      max_tokens: 180,
      messages: [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    throw new Error(`${info.provider} HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const text = json.choices?.[0]?.message?.content ?? "";
  return { text, provider: info.provider };
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function generateContextualTeluguFallback(
  ctx: TeluguCommentaryContext,
  settings: TeluguCommentarySettings,
  recentHistory: TeluguCommentaryEntry[]
): { text: string; category: TeluguCommentaryCategory } {
  const category = classifyCommentaryCategory(ctx);
  const s = ctx.strikerName;
  const ns = ctx.nonStrikerName;
  const b = ctx.bowlerName;
  const score = `${ctx.teamRuns}/${ctx.teamWickets}`;
  const overLabel = ctx.ball
    ? `${ctx.ball.over_number}.${ctx.ball.ball_in_over}`
    : ctx.oversDisplay;
  const chaseNote =
    ctx.target !== null && ctx.remainingRuns !== null
      ? settings.language_mode === "telugu_only"
        ? ` గెలుపుకు ఇంకా ${ctx.remainingBalls} బంతుల్లో ${ctx.remainingRuns} పరుగులు అవసరం.`
        : ` టార్గెట్ ఛేజ్‌లో ఇంకా ${ctx.remainingBalls} బంతుల్లో ${ctx.remainingRuns} రన్స్ అవసరం.`
      : "";
  const partnerNote =
    ctx.partnershipRuns >= 20
      ? settings.language_mode === "telugu_only"
        ? ` ${s}-${ns} భాగస్వామ్యం ${ctx.partnershipRuns} పరుగులకు చేరింది.`
        : ` ${s}-${ns} పార్ట్‌నర్‌షిప్ ఇప్పుడు ${ctx.partnershipRuns} రన్స్!`
      : "";
  const allowHumour =
    settings.style === "comedy" ||
    (settings.style !== "professional" &&
      settings.comedy_intensity !== "low");

  const pools: Record<TeluguCommentaryCategory, string[]> = {
    six: [
      `${s} బ్యాట్ నుంచి అద్భుతమైన సిక్సర్! ${b} వేసిన బంతిని గాల్లోకి లేపి స్టాండ్స్‌లో పడేశాడు, స్కోరు ${score}.${chaseNote}`,
      allowHumour && settings.player_humour
        ? `అరే! ${s} కొట్టిన షాట్ చూస్తుంటే బౌండరీ దగ్గర ఫీల్డర్ కూడా బంతి వెనుక పరుగెత్తడం మానేసి ఆకాశం వైపు చూస్తున్నాడు — భారీ సిక్స్!`
        : `మెరుపు సిక్సర్! ${s} పూర్తి శక్తితో టైమింగ్ చేయడంతో బంతి బౌండరీ దాటి పోయింది (${overLabel}).`,
      `క్లీన్ హిట్! ${b} బౌలింగ్‌లో ${s} నేరుగా బంతిని లాంగ్-ఆన్ మీదుగా పంపించాడు — అభిమానుల్లో సందడి మొదలైంది!${partnerNote}`,
      `వాహ్ ${s}! పిచ్‌పై కాలు మోపి మరీ కొట్టిన ఈ సిక్సర్ జట్టుకు కొత్త ఉత్సాహాన్ని ఇచ్చింది, ${ctx.battingTeamName} ${score}.`,
      `సూపర్ టైమింగ్! ${s} బంతిని మిడిల్ చేసి స్టాండ్స్ దాటించడంతో ${ctx.battingTeamName} స్కోరు ${score}కు దూసుకెళ్లింది.`,
      `స్టేడియం దద్దరిల్లే సిక్స్! ${b} లెంగ్త్ మిస్ అవ్వగానే ${s} ఏమాత్రం జాలి లేకుండా బంతిని బయటకు పంపించాడు (${overLabel}).`,
    ],
    four: [
      `${s} బ్యాట్ నుంచి క్లాసిక్ బౌండరీ! గ్యాప్‌ను ఖచ్చితంగా చూసి నాలుగు పరుగులు రాబట్టాడు (${overLabel}).`,
      allowHumour && settings.situation_humour
        ? `ఫీల్డర్ బంతిని ఆపడానికి డైవ్ వేశాడు కానీ బంతి మాత్రం "నన్ను ఆపేది లేదు" అన్నట్టు నాలుగు పరుగులకి దూసుకెళ్లింది!`
        : `కవర్స్ మీదుగా పవర్‌ఫుల్ ఫోర్! ${s} ఇప్పుడు ${ctx.strikerStats.runs} పరుగుల వద్ద ఆత్మవిశ్వాసంతో ఆడుతున్నాడు.${chaseNote}`,
      `${b} కాస్త లూజ్ డెలివరీ వేయగానే ${s} ఏమాత్రం వదలకుండా బౌండరీకి పంపించాడు — స్కోరు ${score}.`,
      `బంతి బ్యాట్ మిడిల్‌కు తగిలి బుల్లెట్ లా బౌండరీ లైన్ దాటింది! ${ctx.battingTeamName} ఖాతాలో మరో నాలుగు రన్స్.`,
      `చక్కటి ప్లేస్‌మెంట్! ఫీల్డర్ల మధ్య గ్యాప్ కనిపించగానే ${s} సునాయాసంగా బౌండరీ సాధించాడు (${score}).`,
      `లవ్లీ షాట్! ${s} ఫ్రంట్ ఫుట్ పైకి వచ్చి కొట్టిన స్ట్రెయిట్ డ్రైవ్‌కు నాలుగు పరుగులు వచ్చాయి.${chaseNote}`,
    ],
    wicket: [
      `అయ్యో! కీలక సమయంలో ${s} అవుట్ అయ్యాడు (${ctx.strikerStats.runs} రన్స్). ${b} అద్భుత డెలివరీతో ${ctx.bowlingTeamName} జట్టును మళ్ళీ గేమ్‌లోకి తీసుకొచ్చాడు!`,
      `పెద్ద వికెట్ పడింది! ${b} వేసిన బంతిని అంచనా వేయడంలో ${s} తడబడటంతో పెవిలియన్ దారి పట్టాల్సి వచ్చింది.${chaseNote}`,
      allowHumour
        ? `బ్యాట్స్‌మన్ గారు పెద్ద షాట్ ఆడదామని ప్లాన్ వేశారు కానీ ${b} వేరే స్క్రిప్ట్ రాసి వికెట్ ఎగరగొట్టాడు — డ్రెస్సింగ్ రూమ్‌లో ఒక్కసారిగా సైలెన్స్!`
        : `అద్భుతమైన బౌలింగ్! ${b} క్రమశిక్షణతో వేసిన బంతికి ${s} వికెట్ కోల్పోయాడు, ఇప్పుడు ${ctx.battingTeamName} ${score}.`,
      `మ్యాచ్ మలుపు తిప్పే వికెట్! ${b} ప్లాన్ అద్భుతంగా పనిచేసింది, ${s} ఇన్నింగ్స్ ఇక్కడితో ముగిసింది (${score}).`,
    ],
    run_out: [
      `రన్ అవుట్ డ్రామా! క్రీజ్ లోకి పరుగెత్తే లోపే ఫీల్డింగ్ మెరుపులా పనిచేసి వికెట్లు పడగొట్టింది — బ్యాట్స్‌మన్ నిరాశతో వెనుదిరిగాడు.`,
      allowHumour
        ? `ఇద్దరు బ్యాటర్ల మధ్య చిన్న కమ్యూనికేషన్ గ్యాప్! "నువ్వు రా — లేదు నువ్వు వెళ్ళు" అనే లోపు రన్ అవుట్ అయిపోయింది!`
        : `మిస్ అండర్‌స్టాండింగ్ వల్ల విలువైన వికెట్ కోల్పోవాల్సి వచ్చింది, ${ctx.battingTeamName} స్కోరు ${score}.`,
    ],
    maiden_over: [
      `${b} నుంచి అద్భుతమైన మెయిడెన్ ఓవర్! ఒక్క రన్ కూడా ఇవ్వకుండా బ్యాటర్లపై ఒత్తిడిని పెంచాడు (${ctx.bowlerStats.oversDisplay} ఓవర్లలో ${ctx.bowlerStats.wickets} వికెట్లు).`,
      `బౌలింగ్ మాస్టర్‌క్లాస్! ${b} ఖచ్చితమైన లైన్ అండ్ లెంగ్త్‌తో ఓవర్ మొత్తాన్ని డాట్ బాల్స్‌తో ముగించాడు.`,
    ],
    dot_ball: [
      `మంచి లైన్ అండ్ లెంగ్త్! ${b} వేసిన బంతికి ${s} డిఫెన్స్ ఆడక తప్పలేదు — రన్ లేదు (${overLabel}).`,
      allowHumour && settings.player_humour
        ? `${s} గారు సింగిల్ కోసం పిచ్ సగం దాకా వచ్చి వెనక్కి వెళ్లారు, ${b} ఈ ఓవర్‌లో ఒక్క ఫ్రీ రన్ కూడా ఇవ్వనంటున్నాడు!`
        : `కట్టుదిట్టమైన బౌలింగ్! ${b} స్పీడ్ వేరియేషన్‌తో ${s}ను కట్టడి చేశాడు.${chaseNote}`,
      `డాట్ బాల్! స్కోర్ బోర్డు కదలకపోవడంతో ${ctx.battingTeamName} బ్యాటర్లపై కొంచెం ప్రెజర్ పెరుగుతోంది (${score}).`,
      `టైట్ డెలివరీ! బ్యాట్ ఎడ్జ్ దగ్గరగా వెళ్లినా పరుగు రాకుండా ఆపేశాడు ${b} (${overLabel}).`,
      `బౌలింగ్ సూపర్బ్! ${b} స్టంప్స్ లైన్‌లోనే ఉంచి ${s}కు షాట్ కొట్టే ఛాన్స్ ఇవ్వలేదు.`,
    ],
    single: [
      `సులభంగా సింగిల్ తీసి స్ట్రైక్ రొటేట్ చేసిన ${s} — నాన్-స్ట్రైక్‌లో ఉన్న ${ns}కు ఇప్పుడు బ్యాటింగ్ ఛాన్స్.${partnerNote}`,
      `స్మార్ట్ క్రికెట్! గ్యాప్‌లో నెట్టి ఒక్క రన్ రాబట్టారు, ${ctx.battingTeamName} ${score} (${overLabel}).`,
      `ప్రెజర్ తగ్గించుకోవడానికి చక్కటి సింగిల్! రన్ రేట్ ${ctx.currentRunRate.toFixed(2)} వద్ద కొనసాగుతోంది.`,
      `వికెట్ల మధ్య చురుకైన పరుగుతో స్ట్రైక్ మార్చుకున్నారు — ${s} & ${ns} తెలివిగా ఇన్నింగ్స్ నడిపిస్తున్నారు.`,
    ],
    double: [
      `వెల్ రన్! ${s} మరియు ${ns} మధ్య అద్భుతమైన రన్నింగ్ బిట్వీన్ ది వికెట్స్ — సులువుగా రెండు పరుగులు పూర్తయ్యాయి.`,
      allowHumour
        ? `రెండో రన్ కోసం ${s} చూపించిన స్పీడ్ చూస్తే ఫిట్‌నెస్ టెస్ట్ ఫుల్ మార్కులతో పాసైనట్టే కనిపిస్తోంది — రెండు రన్స్!`
        : `ఫీల్డర్ బంతిని అందుకొనే లోపే ${s} రెండు పరుగులు పూర్తి చేసి స్కోరును ${score}కు తీసుకెళ్లాడు.`,
    ],
    triple: [
      `చాలా చక్కటి రన్నింగ్! బౌండరీ దగ్గర ఫీల్డర్ ఆపినా మూడు పరుగులు రాబట్టిన ${s} & ${ns}.`,
      `మూడు విలువైన పరుగులు! మైదానం విస్తీర్ణాన్ని చక్కగా ఉపయోగించుకున్నారు (${score}).`,
    ],
    wide: [
      `వైడ్ బాల్! ${b} ఆఫ్ స్టంప్ బయటకు వేయడంతో అంపైర్ చేతులు చాచారు — అదనపు రన్ ఖాతాలో చేరింది.`,
      allowHumour
        ? `${b} వేసిన బంతి పిచ్ దాటి సైడ్‌లో వెళ్లింది — ఫ్రీగా వచ్చిన ఎక్స్‌ట్రా రన్ చూసి ${s} చిరునవ్వు నవ్వుతున్నాడు!`
        : `లైన్ తప్పిన బంతి, వైడ్ రూపంలో ${ctx.battingTeamName}కు బోనస్ పరుగు లభించింది.`,
    ],
    no_ball: [
      `అయ్యో, నో బాల్! ${b} ఫ్రంట్ ఫుట్ క్రీజ్ దాటడంతో ఎక్స్‌ట్రా రన్‌తో పాటు ఫ్రీ హిట్ అవకాశం వస్తోంది.`,
      allowHumour
        ? `${b} గారు కొంచెం ఉత్సాహంతో లైన్ దాటేశారు! ఇప్పుడు బ్యాటర్ ${s}కు ఫ్రీ హిట్ బంపర్ ఆఫర్!`
        : `అంపైర్ నో బాల్ సిగ్నల్ ఇచ్చారు — బౌలర్ రిథమ్ సరిచేసుకోవాల్సిన సమయం.`,
    ],
    bye_leg_bye: [
      `బ్యాట్‌కు తగలకపోయినా వికెట్ కీపర్ దాటి వెళ్లడంతో ఎక్స్‌ట్రా పరుగులు ${ctx.battingTeamName} ఖాతాలో చేరాయి.`,
      `ప్యాడ్లకు తగిలి గ్యాప్‌లోకి వెళ్లిన బంతి — తెలివిగా రన్ పూర్తి చేసిన బ్యాటర్లు.`,
    ],
    last_over: [
      `లాస్ట్ ఓవర్ టెన్షన్ పీక్స్‌లో ఉంది! ${b} వేసే ప్రతీ బంతి మ్యాచ్ ఫలితాన్ని మార్చేలా ఉంది (${score}).${chaseNote}`,
      `చివరి ఓవర్ ఉత్కంఠ! స్టేడియంలో అంతా ఊపిరి బిగపట్టి ${s} & ${b} పోరును చూస్తున్నారు.`,
    ],
    last_ball_finish: [
      `లాస్ట్ బాల్ థ్రిల్లర్! చివరి బంతికి ${ctx.battingTeamName} & ${ctx.bowlingTeamName} మధ్య ఉత్కంఠ పరాకాష్ఠకు చేరుకుంది!`,
      `ఎవరూ ఊహించని లాస్ట్ బాల్ ఫినిష్! మైదానంలో ఆటగాళ్లు, ప్రేక్షకుల హర్షధ్వానాలతో వాతావరణం దద్దరిల్లింది.`,
    ],
    match_win: [
      `అద్భుతమైన విజయం! ${ctx.matchSituationHeadline} — జట్టు మొత్తం సమిష్టి కృషితో ఈ మ్యాచ్‌ను సొంతం చేసుకుంది.`,
      `విక్టరీ సెలబ్రేషన్స్ మొదలయ్యాయి! ${ctx.matchSituationHeadline}. మైదానంలో ఆటగాళ్ల ఆనందానికి హద్దుల్లేవు.`,
    ],
    match_loss: [
      `ఆఖరి వరకు పోరాడినా ఫలితం అనుకూలంగా రాలేదు. ${ctx.matchSituationHeadline} — ఓడిన జట్టు ప్రదర్శన కూడా అభినందనీయం.`,
    ],
    general: [
      `${overLabel} వద్ద ఆట ఉత్కంఠభరితంగా సాగుతోంది — ${ctx.battingTeamName} ${score}, ${s} & ${ns} క్రీజ్‌లో నిలకడగా ఆడుతున్నారు.`,
      `${b} మరియు ${s} మధ్య మంచి పోటీ కనిపిస్తోంది — ${ctx.matchSituationHeadline}.`,
    ],
  };

  const candidates = pools[category] ?? pools.general;
  const recentTexts = recentHistory.slice(0, 12).map((h) => h.commentary_text.trim());
  const recentSet = new Set(recentTexts);
  const recentPrefixes = new Set(
    recentTexts.slice(0, 5).map((t) => t.slice(0, 18))
  );
  const seed = hashSeed(
    `${ctx.match.id}:${ctx.innings.id}:${ctx.ball?.sequence_number ?? 0}:${overLabel}:${ctx.teamRuns}:${ctx.teamWickets}`
  );

  for (let offset = 0; offset < candidates.length; offset++) {
    const pick = candidates[(seed + offset) % candidates.length].trim();
    if (!recentSet.has(pick) && !recentPrefixes.has(pick.slice(0, 18))) {
      return { text: pick, category };
    }
  }
  for (let offset = 0; offset < candidates.length; offset++) {
    const pick = candidates[(seed + offset) % candidates.length].trim();
    if (!recentSet.has(pick)) {
      return { text: pick, category };
    }
  }

  return {
    text: `${overLabel} (${score}) వద్ద ${candidates[seed % candidates.length].trim()}`,
    category,
  };
}

export async function generateTeluguCommentary(
  ctx: TeluguCommentaryContext,
  settings: TeluguCommentarySettings,
  recentHistory: TeluguCommentaryEntry[]
): Promise<TeluguGenerationResult> {
  const category = classifyCommentaryCategory(ctx);
  const providerInfo = getConfiguredAiProviderInfo();

  if (providerInfo.configured) {
    try {
      const prompt = buildTeluguCommentaryPrompt(ctx, settings, recentHistory);
      const aiRes = await callConfiguredAiProvider(prompt);
      if (aiRes) {
        const validation = validateGeneratedTeluguText(aiRes.text, recentHistory);
        if (validation.valid) {
          return {
            commentaryText: validation.cleaned,
            category,
            provider: aiRes.provider,
            generationStatus: "success",
            errorMessage: null,
          };
        }
        // Retry once with strict instruction if first AI output failed validation
        const retryPrompt = {
          system: prompt.system,
          user: `${prompt.user}\nIMPORTANT: Write strictly in Telugu script (1-2 unique sentences) different from recent lines.`,
        };
        const retryRes = await callConfiguredAiProvider(retryPrompt);
        const retryVal = validateGeneratedTeluguText(
          retryRes?.text,
          recentHistory
        );
        if (retryRes && retryVal.valid) {
          return {
            commentaryText: retryVal.cleaned,
            category,
            provider: retryRes.provider,
            generationStatus: "success",
            errorMessage: null,
          };
        }
        const fb = generateContextualTeluguFallback(ctx, settings, recentHistory);
        return {
          commentaryText: fb.text,
          category: fb.category,
          provider: "fallback",
          generationStatus: "fallback",
          errorMessage: `AI validation fallback: ${validation.reason ?? "invalid output"}`,
        };
      }
    } catch (err) {
      const fb = generateContextualTeluguFallback(ctx, settings, recentHistory);
      return {
        commentaryText: fb.text,
        category: fb.category,
        provider: "fallback",
        generationStatus: "fallback",
        errorMessage:
          err instanceof Error ? err.message : "AI commentary request failed",
      };
    }
  }

  const fb = generateContextualTeluguFallback(ctx, settings, recentHistory);
  return {
    commentaryText: fb.text,
    category: fb.category,
    provider: "fallback",
    generationStatus: "fallback",
    errorMessage: null,
  };
}
