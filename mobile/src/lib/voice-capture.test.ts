import { describe, expect, it } from 'vitest'
import { createStopwatch, levelsFromReadings } from './voice-capture'

describe('levelsFromReadings', () => {
  it.each([-55, -40, -26])('keeps steady noise at %i dB low and lets speech stand out', (noise) => {
    const levels = levelsFromReadings([noise, noise + 1, noise, -6, noise, 0])
    expect(Math.max(levels[0]!, levels[1]!, levels[2]!, levels[4]!)).toBeLessThan(0.1)
    expect(levels[3]).toBeGreaterThan(0.7)
    expect(levels[5]).toBe(1)
  })

  it('still shows speech that never pauses', () => {
    for (const level of levelsFromReadings([-10, -10, -10])) expect(level).toBe(0.5)
  })

  it('shows silence as the smallest bar, and nothing before the first reading', () => {
    expect(levelsFromReadings([-160, -160])).toEqual([0.05, 0.05])
    expect(levelsFromReadings([])).toEqual([])
  })
})

describe('createStopwatch', () => {
  it('leaves pauses out of the elapsed time', () => {
    let now = 1000
    const watch = createStopwatch(() => now)
    expect(watch.elapsedMs()).toBe(0)
    watch.run()
    now += 2000
    watch.run()
    expect(watch.elapsedMs()).toBe(2000)
    watch.hold()
    now += 5000
    watch.hold()
    expect(watch.elapsedMs()).toBe(2000)
    watch.run()
    now += 500
    expect(watch.elapsedMs()).toBe(2500)
  })
})
