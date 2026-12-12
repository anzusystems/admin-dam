import type { ApiErrorLogger } from '@anzusystems/common-admin'
import { onTestFinished } from 'vitest'

interface Library {
  setApiErrorLogger: (logger: ApiErrorLogger | null) => void
  defaultApiErrorLogger: ApiErrorLogger
}

/*
 * The library writes each failed request it reports to the console (`Api error: <url>`), and a test that writes
 * there fails. Here the reports are kept until the case takes them to check them, and the case fails on those it
 * did not take, as it would on the console. A case that loads its modules anew passes the library it loaded.
 * Returns the take: the addresses reported since the last one.
 */
export const reportApiErrors = (library: Library) => {
  const urls: string[] = []
  library.setApiErrorLogger((_error, { url }) => {
    urls.push(url ?? '')
  })
  // Weakly: a case that starts the application again must not keep the library it left (`uploadUi.test.ts`).
  const reporting = new WeakRef(library)
  onTestFinished(() => {
    const held = reporting.deref()
    held?.setApiErrorLogger(held.defaultApiErrorLogger)
    if (urls.length) throw new Error(`The test did not take the failed requests it reported:\n${urls.join('\n')}`)
  })

  return () => urls.splice(0)
}
