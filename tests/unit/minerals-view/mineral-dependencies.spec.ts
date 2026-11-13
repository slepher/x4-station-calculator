import { describe, expect, it } from 'vitest'
import { getMineralDependentWares } from '@/store/logic/mineralDependencies'
import type { FlowContribution, WareProductionFlow } from '@/types/production-flow'
import type { X4Module } from '@/types/x4'

function flows(recipes: Array<{ id: string; inputs: string[]; outputs: string[]; count?: number; amount?: number; cls?: FlowContribution['class'] }>): WareProductionFlow[] {
  const byWare = new Map<string, FlowContribution[]>()
  for (const recipe of recipes) {
    for (const type of ['production', 'consumption'] as const) {
      for (const ware of type === 'production' ? recipe.outputs : recipe.inputs) {
        if (!byWare.has(ware)) byWare.set(ware, [])
        byWare.get(ware)!.push({ id: recipe.id, class: recipe.cls ?? 'module', type, count: recipe.count ?? 1, amount: recipe.amount ?? (type === 'production' ? 1 : -10), bonusPercent: 0 })
      }
    }
  }
  return [...byWare].map(([wareId, contributions]) => ({ wareId, contributions, production: 1, consumption: 10, netRate: -9, orderIndex: 0, tier: 0, transportType: 'container', unitVolume: 1 }))
}

const chain = () => flows([
  { id: 'auto-refinery', inputs: ['ore'], outputs: ['metal'] },
  { id: 'factory', inputs: ['metal', 'methane'], outputs: ['hull'] },
  { id: 'unrelated', inputs: ['silicon'], outputs: ['chips'] },
  { id: 'food', inputs: ['ice'], outputs: ['food'] }
])

describe('actual mineral dependency graph', () => {
  it('propagates all active paths including automatic modules, restores only relieved paths', () => {
    expect([...getMineralDependentWares(chain(), ['ore', 'methane'], [])].sort()).toEqual(['hull', 'metal', 'methane', 'ore'])
    expect([...getMineralDependentWares(chain(), ['methane'], [])].sort()).toEqual(['hull', 'methane'])
    expect([...getMineralDependentWares(chain(), [], [])]).toEqual([])
  })
  it('includes locked intermediates themselves but stops propagation through them', () => {
    expect([...getMineralDependentWares(chain(), ['ore'], ['metal'])].sort()).toEqual(['metal', 'ore'])
    expect([...getMineralDependentWares(chain(), ['ore', 'methane'], ['metal'])].sort()).toEqual(['hull', 'metal', 'methane', 'ore'])
    expect([...getMineralDependentWares(chain(), [], ['metal'])]).toEqual([])
    expect([...getMineralDependentWares(chain(), ['ore'], ['ore', 'metal'])].sort()).toEqual(['metal', 'ore'])
  })
  it('uses only selected effective module contributions, not workforce, stations, zero counts or unused recipes', () => {
    const actual = flows([
      { id: 'selected-alternate', inputs: ['energycells'], outputs: ['hull'] },
      { id: 'inactive', inputs: ['ore'], outputs: ['hull'], count: 0 },
      { id: 'zero-rate', inputs: ['ore'], outputs: ['metal'], amount: 0 },
      { id: 'other-station', inputs: ['ore'], outputs: ['hull'], cls: 'station' },
      { id: 'other-sector', inputs: ['ore'], outputs: ['hull'], cls: 'sector' },
      { id: 'workers', inputs: ['food'], outputs: ['hull'], cls: 'workforce' },
      { id: 'idle', inputs: ['ore'], outputs: ['hull'], cls: 'workforce_idle' }
    ])
    expect([...getMineralDependentWares(actual, ['ore'], [])]).toEqual(['ore'])
  })
  it('checks self-produced worker supply despite its net shortage, but never links workforce to other products', () => {
    const active = [...chain(), ...flows([{ id: 'workers', inputs: ['food'], outputs: ['hull'], cls: 'workforce' }])]
    expect([...getMineralDependentWares(active, ['ice'], [])].sort()).toEqual(['food', 'ice'])
    expect([...getMineralDependentWares(active, ['ice'], ['food'])].sort()).toEqual(['food', 'ice'])
    expect([...getMineralDependentWares(flows([{ id: 'workers', inputs: ['food'], outputs: [], cls: 'workforce' }]), ['ice'], [])]).toEqual(['ice'])
  })
  it('terminates cycles and responds to module range changes', () => {
    const active = flows([{ id: 'A', inputs: ['ore', 'b'], outputs: ['a'] }, { id: 'B', inputs: ['a'], outputs: ['b'] }])
    expect([...getMineralDependentWares(active, ['ore'], [])].sort()).toEqual(['a', 'b', 'ore'])
    expect([...getMineralDependentWares(active.filter(f => f.wareId !== 'a'), ['ore'], [])]).toEqual(['ore'])
  })

  it('checks removed locked recipes only for their own name and respects actual upstream recipes and nested locks', () => {
    const active = flows([{ id: 'factory', inputs: ['graphene'], outputs: ['hull'] }])
    const recipes = {
      graphene: { inputs: { refined: 1 } },
      refined: { inputs: { methane: 1 } }
    } as unknown as Record<string, X4Module>
    const resolve = (id: string) => recipes[id]
    expect([...getMineralDependentWares(active, ['methane'], ['graphene'], resolve)].sort()).toEqual(['graphene', 'methane'])
    expect([...getMineralDependentWares(active, ['methane'], [], resolve)]).toEqual(['methane'])
    expect([...getMineralDependentWares(active, ['methane'], ['graphene', 'refined'], resolve)]).toEqual(['methane'])
    const withActualUpstream = [...active, ...flows([{ id: 'actual-refiner', inputs: ['ore'], outputs: ['refined'] }])]
    expect([...getMineralDependentWares(withActualUpstream, ['methane'], ['graphene'], resolve)]).toEqual(['methane'])
    expect([...getMineralDependentWares(withActualUpstream, ['ore'], ['graphene'], resolve)].sort()).toEqual(['graphene', 'ore', 'refined'])
    const workforceOnly = flows([{ id: 'workers', inputs: ['graphene'], outputs: [], cls: 'workforce' }])
    expect([...getMineralDependentWares(workforceOnly, ['methane'], ['graphene'], resolve)]).toEqual(['methane'])
    recipes.refined = { inputs: { graphene: 1 } } as unknown as X4Module
    expect([...getMineralDependentWares(active, ['methane'], ['graphene'], resolve)]).toEqual(['methane'])
    expect([...getMineralDependentWares(active, ['methane'], ['graphene'], () => undefined)]).toEqual(['methane'])
  })
})
