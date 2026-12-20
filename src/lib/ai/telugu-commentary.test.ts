import { describe, expect, it, vi, afterEach } from "vitest";
import {
  DEFAULT_TELUGU_SETTINGS,
  buildTeluguCommentaryPrompt,
  classifyCommentaryCategory,
  generateContextualTeluguFallback,
  generateTeluguCommentary,
  isMatchCommentaryEnabled,
  validateGeneratedTeluguText,
  type TeluguCommentaryContext,
} from "./telugu-commentary";
import type {
  BallEvent,
  Match,
  MatchInnings,
  TeluguCommentaryEntry,
  TeluguCommentarySettings,
} from "@/types/cricket";

function makeSettings(
  overrides: Partial<TeluguCommentarySettings> = {}
): TeluguCommentarySettings {
  return {
    id: "settings-global",
    updated_at: "2026-12-20T00:00:00Z",
    ...DEFAULT_TELUGU_SETTINGS,
    ...overrides,
  };
}

function makeBaseContext(
  ballOverrides: Partial<BallEvent> = {},
  ctxOverrides: Partial<TeluguCommentaryContext> = {}
): TeluguCommentaryContext {
  const match = {
    id: "match-1",
    tournament_id: null,
    match_name: "Team Yellow vs Team Blue",
    team_a_id: "team-y",
    team_b_id: "team-b",
    match_date: "2026-12-20T10:00:00Z",
    venue: "ECLAT Ground",
    players_per_team: 11,
    innings_per_team: 1,
    overs_per_innings: 10,
    status: "live",
    current_innings_number: 1,
    winner_team_id: null,
    result_summary: null,
    win_margin_type: null,
    win_margin_value: null,
    player_of_match_id: null,
    toss_winner_id: "team-y",
    toss_decision: "bat",
    batting_first_team_id: "team-y",
    bowling_first_team_id: "team-b",
    is_published: true,
  } as Match;

  const innings = {
    id: "inn-1",
    match_id: "match-1",
    innings_number: 1,
    batting_team_id: "team-y",
    bowling_team_id: "team-b",
    total_runs: 42,
    wickets: 1,
    legal_balls: 18,
    overs_display: "3.0",
    overs_limit: 10,
    extras_total: 2,
    extras_wides: 2,
    extras_no_balls: 0,
    extras_byes: 0,
    extras_leg_byes: 0,
    extras_penalty: 0,
    target_runs: null,
    striker_id: "p1",
    non_striker_id: "p2",
    current_bowler_id: "p3",
    previous_bowler_id: null,
    status: "live",
  } as MatchInnings;

  const ball = {
    id: "ball-1",
    match_id: "match-1",
    innings_id: "inn-1",
    sequence_number: 1,
    over_number: 3,
    ball_in_over: 1,
    is_legal_delivery: true,
    striker_id: "p1",
    non_striker_id: "p2",
    bowler_id: "p3",
    runs_off_bat: 0,
    extra_type: null,
    extra_runs: 0,
    secondary_extra_type: null,
    secondary_extra_runs: 0,
    total_runs: 0,
    is_boundary_four: false,
    is_boundary_six: false,
    is_wicket: false,
    dismissal_type: null,
    dismissed_player_id: null,
    fielder_id: null,
    lbw_review: null,
    commentary: "Dot ball",
    client_submission_id: null,
    is_undone: false,
    ...ballOverrides,
  } as BallEvent;

  return {
    match,
    innings,
    ball,
    strikerName: "Madhava Reddy",
    strikerStats: {
      runs: 24,
      balls: 12,
      fours: 2,
      sixes: 2,
      strikeRate: 200,
    },
    nonStrikerName: "Naresh Reddy",
    nonStrikerStats: { runs: 14, balls: 6 },
    bowlerName: "Ramakrishna",
    bowlerStats: {
      oversDisplay: "1.1",
      maidens: 0,
      runsConceded: 12,
      wickets: 1,
      economy: 10.29,
    },
    battingTeamName: "Team Yellow",
    bowlingTeamName: "Team Blue",
    teamRuns: 42,
    teamWickets: 1,
    oversDisplay: "3.1",
    oversLimit: 10,
    currentRunRate: 13.26,
    requiredRunRate: null,
    target: null,
    remainingRuns: null,
    remainingBalls: 41,
    partnershipRuns: 30,
    partnershipBalls: 14,
    previousBallsSummary: ["1", "4", "0"],
    previousOverSummary: "Over 2: 11 runs, 0 wkts",
    justCompletedMaidenOver: false,
    isFinalOver: false,
    isLastBallFinish: false,
    matchSituationHeadline: "Team Yellow 42/1 (3.1/10 ov)",
    tournamentImportance: "ECLAT Annual Day Final",
    ...ctxOverrides,
  };
}

describe("AI Telugu Cricket Commentary Engine", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("classifies all cricket events accurately", () => {
    expect(
      classifyCommentaryCategory(
        makeBaseContext({ runs_off_bat: 6, total_runs: 6, is_boundary_six: true })
      )
    ).toBe("six");

    expect(
      classifyCommentaryCategory(
        makeBaseContext({ runs_off_bat: 4, total_runs: 4, is_boundary_four: true })
      )
    ).toBe("four");

    expect(
      classifyCommentaryCategory(
        makeBaseContext({ is_wicket: true, dismissal_type: "caught" })
      )
    ).toBe("wicket");

    expect(
      classifyCommentaryCategory(
        makeBaseContext({ is_wicket: true, dismissal_type: "run_out" })
      )
    ).toBe("run_out");

    expect(
      classifyCommentaryCategory(
        makeBaseContext({}, { justCompletedMaidenOver: true })
      )
    ).toBe("maiden_over");

    expect(
      classifyCommentaryCategory(
        makeBaseContext({ extra_type: "wide", extra_runs: 1, total_runs: 1 })
      )
    ).toBe("wide");

    expect(
      classifyCommentaryCategory(
        makeBaseContext({ extra_type: "no_ball", extra_runs: 1, total_runs: 1 })
      )
    ).toBe("no_ball");

    expect(
      classifyCommentaryCategory(
        makeBaseContext({}, { isLastBallFinish: true })
      )
    ).toBe("last_ball_finish");

    expect(
      classifyCommentaryCategory(
        makeBaseContext({}, { outcomeType: "match_win" })
      )
    ).toBe("match_win");
  });

  it("respects master global and per-match ON/OFF toggles", () => {
    const offGlobal = makeSettings({ is_enabled: false });
    expect(isMatchCommentaryEnabled(offGlobal, "match-1")).toBe(false);

    const disabledOne = makeSettings({ disabled_match_ids: ["match-1"] });
    expect(isMatchCommentaryEnabled(disabledOne, "match-1")).toBe(false);
    expect(isMatchCommentaryEnabled(disabledOne, "match-2")).toBe(true);

    const selectedOnly = makeSettings({
      match_filter_mode: "selected",
      selected_match_ids: ["match-2"],
    });
    expect(isMatchCommentaryEnabled(selectedOnly, "match-1")).toBe(false);
    expect(isMatchCommentaryEnabled(selectedOnly, "match-2")).toBe(true);
  });

  it("prevents consecutive duplicate commentary across balls", () => {
    const settings = makeSettings({ style: "balanced" });
    const history: TeluguCommentaryEntry[] = [];

    for (let i = 1; i <= 4; i++) {
      const ctx = makeBaseContext({
        id: `ball-${i}`,
        ball_in_over: i,
        runs_off_bat: 6,
        total_runs: 6,
        is_boundary_six: true,
      });
      const out = generateContextualTeluguFallback(ctx, settings, history);
      expect(out.text).toMatch(/[\u0C00-\u0C7F]/);
      expect(history.some((h) => h.commentary_text === out.text)).toBe(false);
      history.unshift({
        id: `hist-${i}`,
        match_id: "match-1",
        innings_id: "inn-1",
        innings_number: 1,
        over_number: 3,
        ball_number: i,
        ball_event_id: `ball-${i}`,
        event_key: `ball:ball-${i}`,
        striker_id: "p1",
        bowler_id: "p3",
        striker_name: "Madhava Reddy",
        bowler_name: "Ramakrishna",
        category: out.category,
        commentary_text: out.text,
        style_used: "balanced",
        language_mode: "telugu_english",
        provider: "fallback",
        generation_status: "fallback",
        error_message: null,
        created_at: new Date().toISOString(),
      });
    }
  });

  it("validates Telugu output and rejects empty or duplicate text", () => {
    const recent = [
      { commentary_text: "అద్భుతమైన సిక్సర్ కొట్టాడు!" },
    ] as TeluguCommentaryEntry[];

    expect(validateGeneratedTeluguText("Nice shot", recent).valid).toBe(false);
    expect(
      validateGeneratedTeluguText("అద్భుతమైన సిక్సర్ కొట్టాడు!", recent).valid
    ).toBe(false);
    expect(
      validateGeneratedTeluguText(
        "మధు కవర్ డ్రైవ్ తో అద్భుతమైన ఫోర్ కొట్టాడు!",
        recent
      ).valid
    ).toBe(true);
  });

  it("builds full-context anti-repetition prompts and falls back cleanly on AI API failure", async () => {
    const settings = makeSettings({ style: "comedy", comedy_intensity: "high" });
    const ctx = makeBaseContext({ runs_off_bat: 4, total_runs: 4, is_boundary_four: true });
    const prompt = buildTeluguCommentaryPrompt(ctx, settings, []);
    expect(prompt.user).toContain("Madhava Reddy");
    expect(prompt.user).toContain("Ramakrishna");
    expect(prompt.user).toContain("Current Partnership: 30 runs");

    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("Simulated Gemini outage"))
    );

    const res = await generateTeluguCommentary(ctx, settings, []);
    expect(res.generationStatus).toBe("fallback");
    expect(res.errorMessage).toContain("Simulated Gemini outage");
    expect(res.commentaryText).toMatch(/[\u0C00-\u0C7F]/);
  });
});
