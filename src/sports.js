export const sports = {
  tennis: { label: 'Tennis', disciplines: ['singles', 'doubles'] },
  pickleball: { label: 'Pickleball', disciplines: ['doubles', 'singles'] },
  padel: { label: 'Padel', disciplines: ['doubles'] },
}

export const pointTargets = [11, 15, 21]

// Events created before sport selection was introduced are tennis singles.
/** @param {{sport?: string, discipline?: string, pointsToWin?: number}} event */
export function formatOf({ sport = 'tennis', discipline = 'singles', pointsToWin }) {
  if (typeof sport !== 'string' || !Object.hasOwn(sports, sport) ||
      !sports[sport].disciplines.includes(discipline)) {
    throw new Error('Invalid sport or discipline.')
  }
  const pickleball = sport === 'pickleball'
  if (pickleball ? !pointTargets.includes(pointsToWin) : pointsToWin !== undefined) {
    throw new Error('Invalid point target for this sport.')
  }
  return { sport, discipline, doubles: discipline === 'doubles', pickleball, pointsToWin }
}
