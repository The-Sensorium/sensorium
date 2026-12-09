import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getCurrentPosition, reverseGeocode } from './geo'

describe('getCurrentPosition', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('resolves the coordinates from the geolocation API', async () => {
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (cb: PositionCallback) =>
          cb({
            coords: { latitude: 38.7223, longitude: -9.1393 },
          } as GeolocationPosition),
      },
    })
    await expect(getCurrentPosition()).resolves.toEqual({ lat: 38.7223, lng: -9.1393 })
  })

  it('rejects when geolocation is unsupported', async () => {
    vi.stubGlobal('navigator', {})
    await expect(getCurrentPosition()).rejects.toThrow(
      'Geolocation is not supported by your browser.',
    )
  })

  it('rejects with a permission-denied message', async () => {
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (_cb: PositionCallback, err: PositionErrorCallback) =>
          err({
            code: 1,
            message: 'denied',
            PERMISSION_DENIED: 1,
            POSITION_UNAVAILABLE: 2,
          } as GeolocationPositionError),
      },
    })
    await expect(getCurrentPosition()).rejects.toThrow('Location permission was denied.')
  })

  it('rejects with an unavailable message', async () => {
    const getCurrentPositionMock = vi.fn(
      (_cb: PositionCallback, err: PositionErrorCallback) =>
        err({
          code: 2,
          message: 'unavailable',
          PERMISSION_DENIED: 1,
          POSITION_UNAVAILABLE: 2,
        } as GeolocationPositionError),
    )
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: getCurrentPositionMock } })
    await expect(getCurrentPosition()).rejects.toThrow(
      'Your location is currently unavailable.',
    )
    expect(getCurrentPositionMock).toHaveBeenCalledTimes(2)
  })

  it('rejects with a fallback message for other errors', async () => {
    const getCurrentPositionMock = vi.fn(
      (_cb: PositionCallback, err: PositionErrorCallback) =>
        err({
          code: 3,
          message: 'timeout',
          PERMISSION_DENIED: 1,
          POSITION_UNAVAILABLE: 2,
        } as GeolocationPositionError),
    )
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: getCurrentPositionMock } })
    await expect(getCurrentPosition()).rejects.toThrow('Unable to determine your location.')
    expect(getCurrentPositionMock).toHaveBeenCalledTimes(2)
  })

  it('retries with low accuracy after a transient unavailable error', async () => {
    const getCurrentPositionMock = vi
      .fn()
      .mockImplementationOnce(
        (_cb: PositionCallback, err: PositionErrorCallback, opts?: PositionOptions) => {
          expect(opts?.enableHighAccuracy).toBe(true)
          err({ code: 2 } as GeolocationPositionError)
        },
      )
      .mockImplementationOnce(
        (cb: PositionCallback, _err: PositionErrorCallback, opts?: PositionOptions) => {
          expect(opts?.enableHighAccuracy).toBe(false)
          cb({ coords: { latitude: 38.7223, longitude: -9.1393 } } as GeolocationPosition)
        },
      )
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: getCurrentPositionMock } })
    await expect(getCurrentPosition()).resolves.toEqual({ lat: 38.7223, lng: -9.1393 })
    expect(getCurrentPositionMock).toHaveBeenCalledTimes(2)
  })

  it('does not retry when permission is denied', async () => {
    const getCurrentPositionMock = vi.fn(
      (_cb: PositionCallback, err: PositionErrorCallback) =>
        err({ code: 1 } as GeolocationPositionError),
    )
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: getCurrentPositionMock } })
    await expect(getCurrentPosition()).rejects.toThrow('Location permission was denied.')
    expect(getCurrentPositionMock).toHaveBeenCalledTimes(1)
  })

  it('retries with low accuracy after a timeout', async () => {
    const getCurrentPositionMock = vi
      .fn()
      .mockImplementationOnce(
        (_cb: PositionCallback, err: PositionErrorCallback, opts?: PositionOptions) => {
          expect(opts?.enableHighAccuracy).toBe(true)
          err({ code: 3 } as GeolocationPositionError)
        },
      )
      .mockImplementationOnce(
        (cb: PositionCallback, _err: PositionErrorCallback, opts?: PositionOptions) => {
          expect(opts?.enableHighAccuracy).toBe(false)
          cb({ coords: { latitude: 1, longitude: 2 } } as GeolocationPosition)
        },
      )
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: getCurrentPositionMock } })
    await expect(getCurrentPosition()).resolves.toEqual({ lat: 1, lng: 2 })
    expect(getCurrentPositionMock).toHaveBeenCalledTimes(2)
  })
})

describe('reverseGeocode', () => {
  const defaultFetch = vi.fn()

  beforeEach(() => {
    defaultFetch.mockReset()
    vi.stubGlobal('fetch', defaultFetch)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('falls back to the coordinates slug when every source fails', async () => {
    defaultFetch.mockRejectedValue(new Error('network'))
    await expect(reverseGeocode({ lat: 38.7223, lng: -9.1393 })).resolves.toEqual({
      slug: '38-72-9-14',
      label: '38.72, -9.14',
      countryCode: null,
    })
  })

  it('does not call the configured endpoint when unset', async () => {
    defaultFetch.mockRejectedValue(new Error('network'))
    await reverseGeocode({ lat: 1, lng: 2 })
    expect(defaultFetch).toHaveBeenCalledTimes(1)
    expect(String(defaultFetch.mock.calls[0][0])).toContain('bigdatacloud')
  })

  it('defaults to Your area when the response carries no label', async () => {
    defaultFetch.mockResolvedValue({ ok: true, json: async () => ({}) } as Response)
    await expect(reverseGeocode({ lat: 1.234, lng: 5.678 })).resolves.toEqual({
      slug: 'your-area',
      label: 'Your area',
      countryCode: null,
    })
  })

  it('slugifies into a URL-safe key', async () => {
    defaultFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ locality: 'São Paulo!' }),
    } as Response)
    await expect(reverseGeocode({ lat: 1, lng: 2 })).resolves.toEqual({
      slug: 's-o-paulo',
      label: 'São Paulo!',
      countryCode: null,
    })
  })

  it('returns the BigDataCloud country code uppercased', async () => {
    defaultFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ locality: 'Lisbon', countryCode: 'pt' }),
    } as Response)
    await expect(reverseGeocode({ lat: 38.7, lng: -9.1 })).resolves.toEqual({
      slug: 'lisbon',
      label: 'Lisbon',
      countryCode: 'PT',
    })
  })

  it('returns null country for invalid codes', async () => {
    defaultFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ locality: 'Nowhere', countryCode: 'PTT' }),
    } as Response)
    await expect(reverseGeocode({ lat: 0, lng: 0 })).resolves.toEqual({
      slug: 'nowhere',
      label: 'Nowhere',
      countryCode: null,
    })
  })
})

describe('reverseGeocode with a configured endpoint', () => {
  it('prefers the configured endpoint when it responds', async () => {
    vi.resetModules()
    vi.stubEnv('VITE_GEOCODING_ENDPOINT', 'https://geo.example.test')
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ city: 'Lisbon' }),
    } as Response)
    vi.stubGlobal('fetch', fetchMock)
    const { reverseGeocode } = await import('./geo')
    await expect(reverseGeocode({ lat: 1, lng: 2 })).resolves.toEqual({
      slug: 'lisbon',
      label: 'Lisbon',
      countryCode: null,
    })
    expect(fetchMock).toHaveBeenCalledWith('https://geo.example.test?latitude=1&longitude=2')
  })

  it('falls through to BigDataCloud when the configured endpoint fails', async () => {
    vi.resetModules()
    vi.stubEnv('VITE_GEOCODING_ENDPOINT', 'https://geo.example.test')
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ city: 'Porto', countryName: 'Portugal' }),
      } as Response)
    vi.stubGlobal('fetch', fetchMock)
    const { reverseGeocode } = await import('./geo')
    await expect(reverseGeocode({ lat: 1, lng: 2 })).resolves.toEqual({
      slug: 'porto',
      label: 'Porto',
      countryCode: null,
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })
})

describe('geo extra coverage', () => {
  const defaultFetch = vi.fn()

  beforeEach(() => {
    defaultFetch.mockReset()
    vi.stubGlobal('fetch', defaultFetch)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('falls back to coordinates when BigDataCloud responds non-ok', async () => {
    defaultFetch.mockResolvedValue({ ok: false } as Response)
    await expect(reverseGeocode({ lat: 10.5, lng: -20.25 })).resolves.toEqual({
      slug: '10-50-20-25',
      label: '10.50, -20.25',
      countryCode: null,
    })
  })

  it('prefers the BigDataCloud principal subdivision and country name', async () => {
    defaultFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ principalSubdivision: 'Algarve' }),
    } as Response)
    await expect(reverseGeocode({ lat: 1, lng: 2 })).resolves.toMatchObject({
      label: 'Algarve',
      slug: 'algarve',
    })

    defaultFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ countryName: 'Portugal' }),
    } as Response)
    await expect(reverseGeocode({ lat: 1, lng: 2 })).resolves.toMatchObject({
      label: 'Portugal',
      slug: 'portugal',
    })
  })

  it('accepts the country_code alias and trims/cases it', async () => {
    defaultFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ city: 'Porto', country_code: ' pt ' }),
    } as Response)
    await expect(reverseGeocode({ lat: 1, lng: 2 })).resolves.toMatchObject({ countryCode: 'PT' })
  })

  it('rejects non-string or malformed country codes', async () => {
    defaultFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ city: 'X', countryCode: 3 }),
    } as Response)
    await expect(reverseGeocode({ lat: 1, lng: 2 })).resolves.toMatchObject({ countryCode: null })

    defaultFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ city: 'X', countryIso: 'p' }),
    } as Response)
    await expect(reverseGeocode({ lat: 1, lng: 2 })).resolves.toMatchObject({ countryCode: null })
  })

  it('rejects with a fallback message for an unknown geolocation code without retrying', async () => {
    const getCurrentPositionMock = vi.fn(
      (_cb: PositionCallback, err: PositionErrorCallback) => err({ code: 0 } as GeolocationPositionError),
    )
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: getCurrentPositionMock } })
    await expect(getCurrentPosition()).rejects.toThrow('Unable to determine your location.')
    expect(getCurrentPositionMock).toHaveBeenCalledTimes(1)
  })

  it('falls through when the configured endpoint returns non-ok', async () => {
    vi.resetModules()
    vi.stubEnv('VITE_GEOCODING_ENDPOINT', 'https://geo.example.test')
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ city: 'Braga', country_code: 'pt' }),
      } as Response)
    vi.stubGlobal('fetch', fetchMock)
    const { reverseGeocode } = await import('./geo')
    await expect(reverseGeocode({ lat: 3, lng: 4 })).resolves.toEqual({
      slug: 'braga',
      label: 'Braga',
      countryCode: 'PT',
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
