// Pages open at once the second time: a loader hands back what it read last time, then reads again in
// the background and, if anything changed, has the router run the loaders once more to show it.
// Kept in memory only, so nothing personal stays in the browser once the tab is closed.

type Entry = { data: unknown; at: number; refreshing: boolean }

const entries = new Map<string, Entry>()
// Within this many milliseconds the saved data counts as fresh and isn't read again,
// which also ends the round: the router's second run finds the data just read.
const freshFor = 3_000
let refreshPages: (() => void) | undefined

/** What to call when background reading found something new: the router's revalidate. */
export function onCacheRefreshed(callback: () => void) {
  refreshPages = callback
}

/** `load` gets the navigation's signal the first time and a signal of its own in the background. */
export async function cached<T>(key: string, signal: AbortSignal, load: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const entry = entries.get(key)
  if (!entry) {
    const data = await load(signal)
    entries.set(key, { data, at: Date.now(), refreshing: false })
    return data
  }
  if (Date.now() - entry.at > freshFor && !entry.refreshing) {
    entry.refreshing = true
    void load(AbortSignal.timeout(20_000)).then((data) => {
      if (entries.get(key) !== entry) return
      entries.set(key, { data, at: Date.now(), refreshing: false })
      if (JSON.stringify(data) !== JSON.stringify(entry.data)) refreshPages?.()
    }).catch(() => {
      // Shown as it was; the next visit reads again.
      entry.refreshing = false
    })
  }
  return entry.data as T
}

/** Forget saved pages, all of them or those whose key starts with `prefix`: after a change, or a sign-out. */
export function clearCache(prefix = '') {
  for (const key of entries.keys()) {
    if (key.startsWith(prefix)) entries.delete(key)
  }
}
