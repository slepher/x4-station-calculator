import { describe, expect, it } from 'vitest'
import { migrateEmpireStateToCurrent } from '@/store/logic/stateMigrations'

const lookup = { modulesMap: {} }
function input(version: number, extra = {}) {
  const station = { id: 'station', name: 'A', type: 'industrial', count: 2, modules: [], settings: { sunlight: 80 }, lastUpdated: 42, lockedWares: ['a'], warePriority: { a: 2 }, ...extra }
  if (version === 1) return { version, list: [station] } as any
  return { version, activeId: 'empire', list: [{ id: 'empire', name: 'E', sectors: [], stations: [station] }] } as any
}
const stationOf = (state: any) => state.list[0].stations[0]

describe('mineral V6 normalization', () => {
  it.each([1, 2, 3, 4, 5, 6, 99])('normalizes supported V%s entry and retains valid new fields', version => {
    const result = migrateEmpireStateToCurrent(input(version, { minerals: ['Ore'], missingMinerals: ['ore', 'ore', null, 'methane', 'Ore', 'bad'] }), lookup).state
    const station = stationOf(result)
    expect(result.version).toBe(6)
    expect(station.missingMinerals).toEqual(['ore', 'methane'])
    expect(station).not.toHaveProperty('minerals')
    expect(station).toMatchObject({ id: 'station', name: 'A', count: 2, modules: [], settings: { sunlight: 80 }, lastUpdated: 42, lockedWares: ['a'], warePriority: { a: 2 } })
    const repeated = migrateEmpireStateToCurrent(result, lookup).state
    expect(stationOf(repeated).missingMinerals).toEqual(station.missingMinerals)
    if (version !== 4) expect(repeated).toEqual(result)
  })

  it.each([undefined, null, 'ore', {}, 7])('defaults missing or invalid new field %s to all selected', missingMinerals => {
    const result = migrateEmpireStateToCurrent(input(5, { minerals: ['Ore', 'Methane'], missingMinerals }), lookup).state
    expect(stationOf(result).missingMinerals).toEqual([])
    expect(stationOf(result)).not.toHaveProperty('minerals')
  })
})
