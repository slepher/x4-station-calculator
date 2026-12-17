/**
 * @vitest-environment jsdom
 */
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import MapStationPanel from '@/components/map/MapStationPanel.vue'

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string) => key
  })
}))

describe('MapStationPanel custom drag', () => {
  it('starts dragging after pointer movement exceeds the threshold and ends on mouseup', async () => {
    const wrapper = mount(MapStationPanel, {
      props: {
        open: true,
        items: [{
          id: 'station-1',
          kind: 'station',
          name: 'Alpha Station',
          icon: 'factory',
          groupId: 'g1',
          groupName: 'Group 1'
        }]
      }
    })

    const item = wrapper.get('[data-testid="station-item-station-1"]')
    await item.trigger('mousedown', {
      button: 0,
      clientX: 100,
      clientY: 120
    })

    window.dispatchEvent(new MouseEvent('mousemove', {
      bubbles: true,
      clientX: 102,
      clientY: 122
    }))
    expect(wrapper.emitted('drag-start')).toBeFalsy()

    window.dispatchEvent(new MouseEvent('mousemove', {
      bubbles: true,
      clientX: 110,
      clientY: 130
    }))
    expect(wrapper.emitted('drag-start')).toEqual([[
      expect.objectContaining({
        id: 'station-1',
        kind: 'station'
      })
    ]])

    window.dispatchEvent(new MouseEvent('mouseup', {
      bubbles: true,
      clientX: 110,
      clientY: 130
    }))
    expect(wrapper.emitted('drag-end')).toEqual([[]])
    wrapper.unmount()
  })

  it('clears a drag on pointerup without mouseup and ends each drag only once', async () => {
    const wrapper = mount(MapStationPanel, {
      props: {
        open: true,
        items: [{ id: 'station-1', kind: 'station', name: 'Alpha', icon: 'factory', groupId: 'g1', groupName: 'Group 1' }]
      }
    })
    const button = document.createElement('button')
    button.disabled = true
    button.addEventListener('pointerup', (event) => event.stopPropagation())
    document.body.append(button)
    try {
      const item = wrapper.get('[data-testid="station-item-station-1"]')
      await item.trigger('mousedown', { button: 0, clientX: 100, clientY: 120 })
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 110, clientY: 130 }))
      await wrapper.vm.$nextTick()
      expect(item.classes()).toContain('map-station-panel__item--dragging')

      // Chrome emits pointerup but suppresses mouseup over disabled buttons.
      button.dispatchEvent(new Event('pointerup', { bubbles: true }))
      await wrapper.vm.$nextTick()
      expect(item.classes()).not.toContain('map-station-panel__item--dragging')
      expect(wrapper.emitted('drag-end')).toEqual([[]])
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 120, clientY: 140 }))
      window.dispatchEvent(new MouseEvent('mouseup'))
      expect(wrapper.emitted('drag-start')).toHaveLength(1)
      expect(wrapper.emitted('drag-end')).toHaveLength(1)

      await item.trigger('mousedown', { button: 0, clientX: 100, clientY: 120 })
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 110, clientY: 130 }))
      button.dispatchEvent(new Event('pointerup', { bubbles: true }))
      expect(wrapper.emitted('drag-start')).toHaveLength(2)
      expect(wrapper.emitted('drag-end')).toHaveLength(2)
    } finally {
      wrapper.unmount()
      button.remove()
    }
  })
})
