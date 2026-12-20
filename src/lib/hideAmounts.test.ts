import { describe, expect, it } from 'vitest'
import { HIDDEN_AMOUNT, readAmountsHidden, saveAmountsHidden, shownMoney, toggleLabel } from './hideAmounts'
import { changeLine, chartGeometry, pointLabel } from './netWorthChart'

const today = '2026-11-26'

describe('hiding amounts', () => {
  it('shows an amount as dots when amounts are hidden, and as dollars otherwise', () => {
    expect(shownMoney(268_400.5, false)).toBe('$268,400.50')
    expect(shownMoney(268_400.5, true)).toBe('••••')
    expect(shownMoney(-12_000, true)).toBe(HIDDEN_AMOUNT)
  })

  it('hides the change line’s amount (in words, not dots read aloud) but keeps its direction, percentage and day', () => {
    expect(changeLine({ amount: 12_400, percent: 0.015, since: '2026-10-26' }, today, true)).toBe(
      'Up, amount hidden (1.5%) since Oct 26',
    )
    expect(changeLine({ amount: -4_000, percent: null, since: '2026-10-26' }, today, true)).toBe(
      'Down, amount hidden since Oct 26',
    )
    expect(changeLine({ amount: 0, percent: 0, since: '2026-10-26' }, today, true)).toBe('No change since Oct 26')
  })

  it('hides the readout’s Net worth but keeps its day', () => {
    expect(pointLabel({ date: '2026-11-24', netWorth: 812_400 }, today, true)).toBe('Tue, Nov 24 · ••••')
  })

  it('hides every gridline’s amount but keeps where the gridlines go', () => {
    const line = [
      { date: '2026-01-01', netWorth: 100_000 },
      { date: '2026-11-26', netWorth: 160_000 },
    ]
    const size = { width: 100, height: 100 }
    const shown = chartGeometry(line, size)
    const hidden = chartGeometry(line, size, { hidden: true })
    expect(hidden.ticks.map((t) => t.label)).toEqual(shown.ticks.map(() => '••••'))
    expect(hidden.ticks.map((t) => t.y)).toEqual(shown.ticks.map((t) => t.y))
    expect(hidden.points).toEqual(shown.points)
  })
})

describe('the remembered choice', () => {
  const memory = () => {
    const items = new Map<string, string>()
    return {
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => void items.set(k, v),
      removeItem: (k: string) => void items.delete(k),
    }
  }

  it('opens showing amounts unless they were last hidden on this device', () => {
    const storage = memory()
    expect(readAmountsHidden(() => storage)).toBe(false)
    saveAmountsHidden(true, () => storage)
    expect(readAmountsHidden(() => storage)).toBe(true)
    saveAmountsHidden(false, () => storage)
    expect(readAmountsHidden(() => storage)).toBe(false)
  })

  it('still works when the browser won’t store it', () => {
    const blocked = () => {
      throw new Error('SecurityError')
    }
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
      removeItem: () => {
        throw new Error('QuotaExceededError')
      },
    }
    expect(readAmountsHidden(blocked)).toBe(false)
    expect(() => saveAmountsHidden(true, blocked)).not.toThrow()
    expect(() => saveAmountsHidden(true, () => full)).not.toThrow()
    expect(() => saveAmountsHidden(false, () => full)).not.toThrow()
  })

  it('labels the button with what a tap will do', () => {
    expect(toggleLabel(false)).toBe('Hide amounts')
    expect(toggleLabel(true)).toBe('Show amounts')
  })
})
