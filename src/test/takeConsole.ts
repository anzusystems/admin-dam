import { chai, onTestFinished, vi } from 'vitest'

type ConsoleMethod = 'log' | 'info' | 'warn' | 'error' | 'debug'
type Take = () => unknown[][]

const taken = new Map<ConsoleMethod, Take>()

// For a test that expects a console message. What the test writes with the method is kept, not printed, and each
// call of the returned take hands over the calls written since the last one, for the test to check exactly. A call
// the test did not take fails it, as the console guard (setup.ts) would, and the console is back once the test ends,
// passed or failed. Asked again within the test, it returns the same take.
export const takeConsole = (method: ConsoleMethod): Take => {
  const existing = taken.get(method)
  if (existing) return existing
  const written: unknown[][] = []
  const spy = vi.spyOn(console, method).mockImplementation((...args: unknown[]) => void written.push(args))
  const take = () => written.splice(0)
  taken.set(method, take)
  onTestFinished(() => {
    taken.delete(method)
    spy.mockRestore()
    if (written.length === 0) return
    const text = (arg: unknown) =>
      typeof arg === 'string' ? arg : arg instanceof Error ? String(arg) : chai.util.inspect(arg)
    const calls = written.map((args) => args.map(text))
    throw new Error(
      `The test did not take what it wrote to console.${method}:\n${calls.map((call) => call.join(' ')).join('\n')}`
    )
  })

  return take
}
