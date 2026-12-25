export type MovementPeriod = '7d' | '10d' | '30d'
export type MovementBar = { day: string; received: number; issued: number }

/** Sample stock movement for the Home chart. */
export const movementDataByPeriod: Record<MovementPeriod, MovementBar[]> = {
  '10d': [
    { day: 'OCT 13', received: 1050, issued: 1720 },
    { day: 'OCT 14', received: 1510, issued: 1980 },
    { day: 'OCT 15', received: 1290, issued: 1020 },
    { day: 'OCT 16', received: 1980, issued: 1650 },
    { day: 'OCT 17', received: 1700, issued: 1790 },
    { day: 'OCT 18', received: 2260, issued: 1960 },
    { day: 'OCT 19', received: 2060, issued: 1390 },
    { day: 'OCT 20', received: 2640, issued: 2210 },
    { day: 'OCT 21', received: 2380, issued: 1750 },
    { day: 'OCT 22', received: 2500, issued: 2010 },
  ],
  '7d': [
    { day: 'OCT 16', received: 1980, issued: 1650 },
    { day: 'OCT 17', received: 1700, issued: 1790 },
    { day: 'OCT 18', received: 2260, issued: 1960 },
    { day: 'OCT 19', received: 2060, issued: 1390 },
    { day: 'OCT 20', received: 2640, issued: 2210 },
    { day: 'OCT 21', received: 2380, issued: 1750 },
    { day: 'OCT 22', received: 2500, issued: 2010 },
  ],
  '30d': [
    { day: 'WK 1', received: 2150, issued: 1840 },
    { day: 'WK 2', received: 2480, issued: 2090 },
    { day: 'WK 3', received: 2310, issued: 1950 },
    { day: 'WK 4', received: 2790, issued: 2360 },
  ],
}
