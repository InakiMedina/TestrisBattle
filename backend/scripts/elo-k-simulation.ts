import {
  calculateEloChange,
  type EloScore,
  type RatedPlayerStats,
} from '../src/services/elo-calculator';

const kFactors = [16, 32, 64];
const scenarios: Array<{
  label: string;
  playerAElo: number;
  playerBElo: number;
  result: EloScore;
}> = [
  { label: 'Equal ratings; A wins', playerAElo: 1000, playerBElo: 1000, result: 1 },
  { label: 'Favorite A wins', playerAElo: 1500, playerBElo: 1000, result: 1 },
  { label: 'Underdog A wins', playerAElo: 1000, playerBElo: 1500, result: 1 },
  { label: 'Equal ratings; draw', playerAElo: 1000, playerBElo: 1000, result: 0.5 },
];

const stats = (elo: number): RatedPlayerStats => ({
  elo,
  score: 0,
  level: 0,
  lines: 0,
});

const formatChange = (change: number): string =>
  change > 0 ? `+${change}` : String(change);

for (const scenario of scenarios) {
  console.log(
    `\n${scenario.label} (Player A: ${scenario.playerAElo}, Player B: ${scenario.playerBElo})`,
  );
  console.log(
    `${'K'.padEnd(8)}${'Player A: new Elo (change)'.padEnd(32)}Player B: new Elo (change)`,
  );

  for (const kFactor of kFactors) {
    const change = calculateEloChange(
      stats(scenario.playerAElo),
      stats(scenario.playerBElo),
      scenario.result,
      kFactor,
    );
    const playerAResult = `${scenario.playerAElo + change.playerA} (${formatChange(change.playerA)})`;
    const playerBResult = `${scenario.playerBElo + change.playerB} (${formatChange(change.playerB)})`;

    console.log(
      `${String(kFactor).padEnd(8)}${playerAResult.padEnd(32)}${playerBResult}`,
    );
  }
}
