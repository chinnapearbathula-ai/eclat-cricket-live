"use client";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import type { FullMatchBundle, PointsTableRow } from "@/types/cricket";
import type { PlayerAggregateStat } from "@/lib/supabase/queries";
import { formatOvers, recomputeInningsState } from "@/lib/cricket/engine";
import { formatMatchDate } from "@/lib/utils";

export function exportScorecardPdf(bundle: FullMatchBundle): void {
  const { match, innings, ballEvents, playersById, teamsById } = bundle;
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });

  // Branded ECLAT Header
  doc.setFillColor(10, 17, 32);
  doc.rect(0, 0, 595, 76, "F");
  doc.setTextColor(212, 175, 55);
  doc.setFontSize(16);
  doc.text("ECLAT ENGINEERING CONSULTANTS", 40, 32);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12);
  doc.text(
    `${match.match_name} — ${match.team_a?.name ?? "Team A"} vs ${match.team_b?.name ?? "Team B"}`,
    40,
    52
  );
  doc.setFontSize(9);
  doc.setTextColor(180, 192, 210);
  doc.text(
    `Venue: ${match.venue} | Date: ${formatMatchDate(match.match_date)} | Format: ${match.overs_per_innings} Overs`,
    40,
    66
  );

  let yPos = 96;

  if (match.result_summary) {
    doc.setTextColor(16, 120, 60);
    doc.setFontSize(11);
    doc.text(`Result: ${match.result_summary}`, 40, yPos);
    yPos += 18;
  }

  for (const inn of innings) {
    const innBalls = ballEvents.filter((b) => b.innings_id === inn.id);
    const computed = recomputeInningsState({
      match,
      innings: inn,
      ballEvents: innBalls,
      playersById,
    });

    const batTeamName =
      teamsById[inn.batting_team_id]?.name ?? inn.batting_team?.name ?? "Batting Team";

    if (yPos > 700) {
      doc.addPage();
      yPos = 40;
    }

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(12);
    doc.text(
      `Innings ${inn.innings_number}: ${batTeamName} — ${computed.totalRuns}/${computed.wickets} (${computed.oversDisplay} ov)`,
      40,
      yPos
    );
    yPos += 8;

    autoTable(doc, {
      startY: yPos,
      head: [["Batter", "Dismissal", "R", "B", "4s", "6s", "SR"]],
      body: computed.battingScorecards.map((b) => [
        playersById[b.player_id]?.full_name ?? "Batter",
        b.dismissal_text,
        String(b.runs),
        String(b.balls_faced),
        String(b.fours),
        String(b.sixes),
        b.strike_rate.toFixed(1),
      ]),
      theme: "grid",
      headStyles: { fillColor: [10, 17, 32], textColor: [212, 175, 55] },
      styles: { fontSize: 8.5, cellPadding: 4 },
      margin: { left: 40, right: 40 },
    });

    const afterBatY =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? yPos + 60;

    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Extras: ${computed.extrasTotal} (wd ${computed.extrasWides}, nb ${computed.extrasNoBalls}, b ${computed.extrasByes}, lb ${computed.extrasLegByes}, pen ${computed.extrasPenalty})`,
      40,
      afterBatY + 14
    );

    autoTable(doc, {
      startY: afterBatY + 22,
      head: [["Bowler", "O", "M", "R", "W", "WD", "NB", "Econ"]],
      body: computed.bowlingScorecards.map((bw) => [
        playersById[bw.player_id]?.full_name ?? "Bowler",
        bw.overs_display,
        String(bw.maidens),
        String(bw.runs_conceded),
        String(bw.wickets),
        String(bw.wides),
        String(bw.no_balls),
        bw.economy.toFixed(2),
      ]),
      theme: "grid",
      headStyles: { fillColor: [24, 35, 56], textColor: [255, 255, 255] },
      styles: { fontSize: 8.5, cellPadding: 4 },
      margin: { left: 40, right: 40 },
    });

    yPos =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? afterBatY + 80) + 24;
  }

  const safeFile = match.match_name.replace(/[^a-z0-9]+/gi, "_").toLowerCase();
  doc.save(`eclat_scorecard_${safeFile}.pdf`);
}

export function exportScorecardExcel(bundle: FullMatchBundle): void {
  const { match, innings, ballEvents, playersById, teamsById } = bundle;
  const wb = XLSX.utils.book_new();

  const summaryRows = [
    ["ECLAT Engineering Consultants — Official Match Scorecard"],
    ["Match", match.match_name],
    ["Teams", `${match.team_a?.name ?? "Team A"} vs ${match.team_b?.name ?? "Team B"}`],
    ["Venue", match.venue],
    ["Date", formatMatchDate(match.match_date)],
    ["Format", `${match.overs_per_innings} Overs, ${match.innings_per_team} Innings/Team`],
    ["Status", match.status.toUpperCase()],
    ["Result", match.result_summary ?? "In Progress / Scheduled"],
    ["Player of the Match", match.player_of_match?.full_name ?? "TBD"],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), "Summary");

  const battingRows: (string | number)[][] = [
    ["Innings", "Team", "Batter", "Dismissal", "Runs", "Balls", "4s", "6s", "Strike Rate"],
  ];
  const bowlingRows: (string | number)[][] = [
    ["Innings", "Team", "Bowler", "Overs", "Maidens", "Runs", "Wickets", "Wides", "No Balls", "Economy"],
  ];
  const ballByBallRows: (string | number)[][] = [
    ["Innings", "Over.Ball", "Bowler", "Striker", "Runs Bat", "Extra", "Total Runs", "Wicket", "Commentary"],
  ];

  for (const inn of innings) {
    const innBalls = ballEvents.filter((b) => b.innings_id === inn.id);
    const computed = recomputeInningsState({
      match,
      innings: inn,
      ballEvents: innBalls,
      playersById,
    });
    const batTeam = teamsById[inn.batting_team_id]?.name ?? "Batting Team";
    const bowlTeam = teamsById[inn.bowling_team_id]?.name ?? "Bowling Team";

    for (const b of computed.battingScorecards) {
      battingRows.push([
        inn.innings_number,
        batTeam,
        playersById[b.player_id]?.full_name ?? "Batter",
        b.dismissal_text,
        b.runs,
        b.balls_faced,
        b.fours,
        b.sixes,
        b.strike_rate,
      ]);
    }

    for (const bw of computed.bowlingScorecards) {
      bowlingRows.push([
        inn.innings_number,
        bowlTeam,
        playersById[bw.player_id]?.full_name ?? "Bowler",
        bw.overs_display,
        bw.maidens,
        bw.runs_conceded,
        bw.wickets,
        bw.wides,
        bw.no_balls,
        bw.economy,
      ]);
    }

    for (const ev of innBalls) {
      ballByBallRows.push([
        inn.innings_number,
        `${ev.over_number}.${ev.ball_in_over}`,
        playersById[ev.bowler_id]?.full_name ?? "Bowler",
        playersById[ev.striker_id]?.full_name ?? "Batter",
        ev.runs_off_bat,
        ev.extra_type ? `${ev.extra_type} (${ev.extra_runs})` : "None",
        ev.total_runs,
        ev.is_wicket ? ev.dismissal_type ?? "Yes" : "No",
        ev.commentary,
      ]);
    }
  }

  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(battingRows), "Batting");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(bowlingRows), "Bowling");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ballByBallRows), "Ball By Ball");

  const safeFile = match.match_name.replace(/[^a-z0-9]+/gi, "_").toLowerCase();
  XLSX.writeFile(wb, `eclat_scorecard_${safeFile}.xlsx`);
}

export function exportPlayerStatsExcel(stats: PlayerAggregateStat[]): void {
  const wb = XLSX.utils.book_new();
  const rows: (string | number)[][] = [
    [
      "Player",
      "Employee ID",
      "Team",
      "Role",
      "Matches",
      "Innings",
      "Runs",
      "Balls",
      "4s",
      "6s",
      "Highest",
      "Average",
      "Strike Rate",
      "Overs",
      "Maidens",
      "Runs Conceded",
      "Wickets",
      "Best",
      "Economy",
      "Catches",
      "Run Outs",
      "Stumpings",
      "POTM Awards",
    ],
  ];

  for (const s of stats) {
    rows.push([
      s.player.full_name,
      s.player.employee_id,
      s.team?.name ?? "Unassigned",
      s.player.playing_role,
      s.matches,
      s.inningsBatted,
      s.runs,
      s.ballsFaced,
      s.fours,
      s.sixes,
      s.highestScore,
      s.average,
      s.strikeRate,
      formatOvers(s.ballsBowled),
      s.maidens,
      s.runsConceded,
      s.wickets,
      s.bestBowling,
      s.economy,
      s.catches,
      s.runOuts,
      s.stumpings,
      s.potmAwards,
    ]);
  }

  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Player Statistics");
  XLSX.writeFile(wb, "eclat_cricket_player_statistics.xlsx");
}

export function exportPointsTableExcel(rowsData: PointsTableRow[]): void {
  const wb = XLSX.utils.book_new();
  const rows: (string | number)[][] = [
    ["Rank", "Team", "Played", "Won", "Lost", "Tied", "No Result", "Net Run Rate", "Points"],
  ];

  rowsData.forEach((row, idx) => {
    rows.push([
      idx + 1,
      row.team?.name ?? "Team",
      row.played,
      row.won,
      row.lost,
      row.tied,
      row.no_result,
      Number(row.net_run_rate),
      row.points,
    ]);
  });

  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Points Table");
  XLSX.writeFile(wb, "eclat_cricket_points_table.xlsx");
}

export function exportMatchResultsExcel(matches: FullMatchBundle["match"][]): void {
  const wb = XLSX.utils.book_new();
  const rows: (string | number)[][] = [
    ["Match Name", "Team A", "Team B", "Date", "Venue", "Format", "Status", "Result", "Player of the Match"],
  ];

  for (const m of matches) {
    rows.push([
      m.match_name,
      m.team_a?.name ?? "Team A",
      m.team_b?.name ?? "Team B",
      formatMatchDate(m.match_date),
      m.venue,
      `${m.overs_per_innings} Overs`,
      m.status.toUpperCase(),
      m.result_summary ?? "Pending",
      m.player_of_match?.full_name ?? "TBD",
    ]);
  }

  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Match Results");
  XLSX.writeFile(wb, "eclat_cricket_match_results.xlsx");
}
