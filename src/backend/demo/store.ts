import type { MemeText, NewPhoto, Notice } from '../types'

export type DemoPhoto = Omit<NewPhoto, 'picture' | 'owns' | 'licence'> & {
  id: string
  picture: Blob | null
  remixable: boolean
  addedAt: number
}
export type DemoMeme = MemeText & { id: string; photoId: string; picture?: Blob }

export type DemoState = {
  nick: string | null
  photos: DemoPhoto[]
  memes: DemoMeme[]
  /** Keyed by "photo:id" or "meme:id". */
  votes: Record<string, { liked: boolean; day: string }>
  reported: string[]
  blocked: string[]
  notices: Notice[]
}

export const EMPTY_STATE: DemoState = {
  nick: null,
  photos: [],
  memes: [],
  votes: {},
  reported: [],
  blocked: [],
  notices: [],
}

const DB = 'woofflip-demo'
const STORE = 'state'

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const request = action(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = tx.onerror = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

/** Photos are stored as blobs, which rules out localStorage. */
export function createStore() {
  let memory: DemoState | null = null
  return {
    async read(): Promise<DemoState> {
      if (!memory) {
        // Private windows may refuse the database; the demo then lasts until the tab is closed.
        const saved = await run<DemoState | undefined>('readonly', (s) => s.get('demo')).catch(() => undefined)
        memory ??= { ...structuredClone(EMPTY_STATE), ...saved }
      }
      return memory
    },
    async update(change: (state: DemoState) => void) {
      const state = await this.read()
      change(state)
      await run('readwrite', (s) => s.put(state, 'demo')).catch(() => undefined)
    },
    async clear() {
      memory = structuredClone(EMPTY_STATE)
      await run('readwrite', (s) => s.delete('demo')).catch(() => undefined)
    },
  }
}
