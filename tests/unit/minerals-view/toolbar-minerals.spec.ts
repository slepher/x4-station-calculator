// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { useProductionToolbarPresenter } from '@/components/empire/presenters/useProductionToolbarPresenter'
import { useBlueprintProductionStore } from '@/store/useBlueprintProductionStore'
import { useGameDataStore } from '@/store/useGameDataStore'
import { MINERAL_IDS } from '@/store/logic/mineralDependencies'
import { changeLanguage } from '@/i18n'
import { buildLocalizedWaresMap } from '@/store/logic/useGameData'
import wares from '@/assets/x4_game_data/8.0-Diplomacy/data/wares.json'

describe('mineral toolbar presenter', () => {
  it('defaults to six, toggles all, restores and reacts to real game translations with stable IDs', async () => {
    const game = useGameDataStore()
    game.waresMap = Object.fromEntries(wares.filter(w => MINERAL_IDS.some(id => id === w.id)).map(w => [w.id, w])) as any
    game.localizedWaresMap = buildLocalizedWaresMap(Object.values(game.waresMap), true, w => w.id)
    game.isReady = true
    const store = useBlueprintProductionStore()
    store.createEmpire('E', 'A')
    const presenter = useProductionToolbarPresenter(store)
    await changeLanguage('en')
    await nextTick()
    expect(presenter.props.selectedMineralCount.value).toBe(6)
    expect(presenter.props.availableMinerals.value.map(m => m.label)).toEqual(['Ore', 'Silicon', 'Ice', 'Hydrogen', 'Helium', 'Methane'])
    MINERAL_IDS.forEach(id => presenter.emits.toggleMineral(id))
    expect(presenter.props.selectedMineralCount.value).toBe(0)
    expect(store.stationState!.missingMinerals).toEqual([...MINERAL_IDS])
    presenter.emits.toggleMineral('ore')
    expect(presenter.props.selectedMineralCount.value).toBe(1)
    await changeLanguage('zh-CN')
    await nextTick()
    await nextTick()
    expect(presenter.props.availableMinerals.value.map(m => m.label)).toEqual(['金属矿石', '硅', '冰', '氢', '氦', '甲烷'])
    expect(presenter.props.availableMinerals.value.map(m => m.id)).toEqual([...MINERAL_IDS])
    expect(presenter.props.availableMinerals.value[0]!.selected).toBe(true)
    expect(store.stationState!.missingMinerals).toEqual(MINERAL_IDS.filter(id => id !== 'ore'))
    MINERAL_IDS.filter(id => id !== 'ore').forEach(id => presenter.emits.toggleMineral(id))
    expect(presenter.props.selectedMineralCount.value).toBe(6)
    await changeLanguage('en')
  })
})
