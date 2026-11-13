import type { WareProductionFlow } from '@/types/production-flow'
import type { X4Module } from '@/types/x4'

export const MINERAL_IDS = ['ore', 'silicon', 'ice', 'hydrogen', 'helium', 'methane'] as const
export type MineralId = typeof MINERAL_IDS[number]

export function isMineralId(value: unknown): value is MineralId {
  return typeof value === 'string' && MINERAL_IDS.some(id => id === value)
}

export function normalizeMissingMinerals(value: unknown): MineralId[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter(isMineralId))]
}

export function getSectorMissingMinerals(resources: readonly { ware: string }[] | undefined): MineralId[] {
  if (resources === undefined) return []
  const present = new Set(resources.map(resource => resource.ware))
  return MINERAL_IDS.filter(id => !present.has(id))
}

export function getMineralDependentWares(
  flows: readonly WareProductionFlow[],
  missingMinerals: readonly string[],
  lockedWares: readonly string[],
  resolveLockedProducer?: (wareId: string) => X4Module | undefined
): Set<string> {
  const modules = new Map<string, { inputs: Set<string>; outputs: Set<string> }>()
  for (const flow of flows) {
    for (const contribution of flow.contributions) {
      if (contribution.class !== 'module' || contribution.count <= 0 || contribution.amount === 0) continue
      let recipe = modules.get(contribution.id)
      if (!recipe) {
        recipe = { inputs: new Set(), outputs: new Set() }
        modules.set(contribution.id, recipe)
      }
      if (contribution.type === 'production') recipe.outputs.add(flow.wareId)
      else recipe.inputs.add(flow.wareId)
    }
  }
  const locked = new Set(lockedWares)
  const downstream = new Map<string, Set<string>>()
  for (const recipe of modules.values()) {
    for (const input of recipe.inputs) {
      if (locked.has(input) && !isMineralId(input)) continue
      let outputs = downstream.get(input)
      if (!outputs) {
        outputs = new Set()
        downstream.set(input, outputs)
      }
      for (const output of recipe.outputs) {
        outputs.add(output)
      }
    }
  }
  const affected = new Set<string>(missingMinerals)
  for (const ware of affected) {
    for (const output of downstream.get(ware) ?? []) affected.add(output)
  }
  if (resolveLockedProducer === undefined || missingMinerals.length === 0) return affected

  const upstream = new Map<string, Set<string>>()
  for (const recipe of modules.values()) {
    for (const output of recipe.outputs) {
      let inputs = upstream.get(output)
      if (inputs === undefined) {
        inputs = new Set()
        upstream.set(output, inputs)
      }
      for (const input of recipe.inputs) inputs.add(input)
    }
  }
  const missing = new Set(missingMinerals)
  const dependsOnMissing = (wareId: string, root: string, visited: Set<string>): boolean => {
    if (missing.has(wareId)) return true
    if (visited.has(wareId) || (wareId !== root && locked.has(wareId))) return false
    visited.add(wareId)
    const actualInputs = upstream.get(wareId)
    if (actualInputs !== undefined) {
      return [...actualInputs].some(input => dependsOnMissing(input, root, visited))
    }
    const producer = resolveLockedProducer(wareId)
    if (producer === undefined) return false
    return Object.entries(producer.inputs).some(([input, amount]) =>
      amount > 0 && dependsOnMissing(input, root, visited)
    )
  }
  for (const flow of flows) {
    if (!locked.has(flow.wareId) || isMineralId(flow.wareId) || affected.has(flow.wareId)) continue
    const consumedByModule = flow.contributions.some(contribution =>
      contribution.class === 'module' && contribution.type === 'consumption'
      && contribution.count > 0 && contribution.amount < 0
    )
    if (consumedByModule && dependsOnMissing(flow.wareId, flow.wareId, new Set())) {
      affected.add(flow.wareId)
    }
  }
  return affected
}
