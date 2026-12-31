import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

// jsdom has none of these.
window.matchMedia = vi.fn((query: string) => ({ matches: query.includes('reduce') }) as MediaQueryList)
Element.prototype.scrollTo = (() => Promise.resolve()) as unknown as Element['scrollTo']
URL.createObjectURL = () => 'blob:test'
URL.revokeObjectURL = () => {}
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true
}
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false
}

beforeEach(() => {
  localStorage.clear()
  indexedDB.deleteDatabase('woofflip-demo')
  location.hash = ''
})
afterEach(cleanup)
