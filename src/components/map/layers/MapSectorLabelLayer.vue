<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { MapSectorPolygonCluster } from '@/composables/useMapSvgSectors'

const props = defineProps<{
  clusterPolygons: MapSectorPolygonCluster[]
  sectorLabelFontSize: number
  mapFontFamily: string
  sectorLabelWeight: (sectorId: string) => number
  sectorLabelFill: (sectorId: string) => string
  viewportWidth: number
  viewportHeight: number
  viewBoxBounds: {
    left: number
    top: number
    width: number
    height: number
  } | null
}>()

const canvasRef = ref<HTMLCanvasElement | null>(null)
let redrawFrame: number | null = null

const effectiveViewBox = computed(() => props.viewBoxBounds || {
  left: 0,
  top: 0,
  width: props.viewportWidth || 1,
  height: props.viewportHeight || 1
})

const queueDraw = () => {
  if (redrawFrame !== null) return
  redrawFrame = requestAnimationFrame(() => {
    redrawFrame = null
    draw()
  })
}

// Viewport changes do not invalidate label geometry or highlighting.
const labels = computed(() => props.clusterPolygons.flatMap(cluster => {
  const single = cluster.sectors.length === 1
  return cluster.sectors.map(sector => ({
    text: sector.label,
    x: sector.sx,
    y: single ? cluster.singleLabelY ?? sector.labelY : sector.labelY,
    size: single ? cluster.singleLabelFontSize ?? props.sectorLabelFontSize : sector.labelFontSize,
    weight: props.sectorLabelWeight(sector.id),
    fill: props.sectorLabelFill(sector.id)
  }))
}))

const draw = () => {
  const canvas = canvasRef.value
  if (!canvas || !props.viewportWidth || !props.viewportHeight) return

  const dpr = window.devicePixelRatio || 1
  const displayWidth = Math.max(1, Math.round(props.viewportWidth))
  const displayHeight = Math.max(1, Math.round(props.viewportHeight))
  const pixelWidth = Math.round(displayWidth * dpr)
  const pixelHeight = Math.round(displayHeight * dpr)

  if (canvas.width !== pixelWidth) canvas.width = pixelWidth
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight
  canvas.style.width = `${displayWidth}px`
  canvas.style.height = `${displayHeight}px`

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.scale(dpr, dpr)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'

  const box = effectiveViewBox.value
  const scaleX = props.viewportWidth / Math.max(1, box.width)
  const scaleY = props.viewportHeight / Math.max(1, box.height)
  let lastSize = 0
  let lastWeight = 0
  let lastFill = ''
  for (const label of labels.value) {
    const x = (label.x - box.left) * scaleX
    const y = (label.y - box.top) * scaleY
    const size = Math.max(8, label.size * scaleY)
    // Leave room for glyphs crossing an edge, including CJK and fallback fonts.
    const margin = (label.text.length + 2) * size
    if (y < -2 * size || y > displayHeight + size || x < -margin || x > displayWidth + margin) continue

    if (lastSize !== size || lastWeight !== label.weight) {
      ctx.font = label.weight + ' ' + size + 'px ' + props.mapFontFamily
      lastSize = size
      lastWeight = label.weight
    }
    if (x < 0 || x > displayWidth || y < 0 || y > displayHeight) {
      const bounds = ctx.measureText(label.text)
      if (x + bounds.actualBoundingBoxRight < -1 || x - bounds.actualBoundingBoxLeft > displayWidth + 1 ||
          y + bounds.actualBoundingBoxDescent < -1 || y - bounds.actualBoundingBoxAscent > displayHeight + 1) continue
    }
    if (lastFill !== label.fill) {
      ctx.fillStyle = label.fill
      lastFill = label.fill
    }
    ctx.fillText(label.text, x, y)
  }
}

watch([labels, effectiveViewBox, () => props.viewportWidth, () => props.viewportHeight, () => props.mapFontFamily], queueDraw)

onMounted(() => {
  queueDraw()
})

onBeforeUnmount(() => {
  if (redrawFrame !== null) cancelAnimationFrame(redrawFrame)
})
</script>

<template>
  <canvas ref="canvasRef" class="sector-label-canvas" aria-hidden="true" />
</template>

<style scoped>
.sector-label-canvas {
  position: absolute;
  inset: 0;
  display: block;
  pointer-events: none;
}
</style>
