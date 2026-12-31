import type { Spot } from '../backend/types'

/** One press of an arrow, in percent of the photo. */
const STEP = 2
export const ARROWS = {
  ArrowLeft: [-STEP, 0],
  ArrowRight: [STEP, 0],
  ArrowUp: [0, -STEP],
  ArrowDown: [0, STEP],
} as const

/** Middle of an element in percent of the photo it lies on. */
export function placeOf(element: Element): Pick<Spot, 'x' | 'y'> {
  const box = element.getBoundingClientRect()
  const stage = element.closest('.stage')!.getBoundingClientRect()
  return {
    x: ((box.left + box.width / 2 - stage.left) / (stage.width || 1)) * 100,
    y: ((box.top + box.height / 2 - stage.top) / (stage.height || 1)) * 100,
  }
}
