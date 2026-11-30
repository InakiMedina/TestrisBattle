// Ligas por elo. Deben coincidir con shared/constants/league.constants.ts
// (el backend no puede importar código de shared en ejecución, solo tipos).
const LEAGUES: ReadonlyArray<{ name: string; minElo: number }> = [
  { name: 'Dust', minElo: 0 },
  { name: 'Ocean', minElo: 700 },
  { name: 'Crimson', minElo: 1300 },
  { name: 'Emerald', minElo: 1800 },
  { name: 'Nebula', minElo: 2100 },
  { name: 'Gold', minElo: 2300 },
  { name: 'Diamond', minElo: 2450 },
];

/** Nombre de la liga que corresponde a un elo (por ejemplo "Ocean"). */
export function getLeagueNameByElo(elo: number): string {
  let league = LEAGUES[0]!.name;
  for (const range of LEAGUES) {
    if (elo >= range.minElo) league = range.name;
  }
  return league;
}
