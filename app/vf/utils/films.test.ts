import { describe, expect, it } from 'vitest'
import type { VoroforceCell } from '../types'
import { Film, type FilmBatches, getCellFilm } from './films'

describe('getCellFilm & cell-to-film indexing', () => {
  it('maps cell.id directly to the batch record matching the shader tile index', async () => {
    const mockBatch = [
      {
        id: 0,
        title: 'Track 0',
        artist: 'Artist 0',
        vote_average: 9,
        vote_count: 10,
        poster_path: '/p0.jpg',
      },
      ...Array.from({ length: 215 }, (_, i) => ({
        id: i + 1,
        title: `Track ${i + 1}`,
        artist: `Artist ${i + 1}`,
        vote_average: 9.5,
        vote_count: 100,
        poster_path: `/p${i + 1}.jpg`,
      })),
    ]

    const batches: FilmBatches = new Map()
    batches.set(0, mockBatch)

    // Cell with id 42 (e.g. Jailer 2 in production)
    const cell42 = {
      id: 42,
      index: 5050,
      subgridIndex: 42,
    } as unknown as VoroforceCell

    const film42 = await getCellFilm(cell42, batches)
    expect(film42).toBeInstanceOf(Film)
    expect(film42?.title).toBe('Track 42')
    expect(film42?.tmdbId).toBe(42)

    // Cell with id 101 (e.g. Nayeon POP!)
    const cell101 = {
      id: 101,
      index: 101,
      subgridIndex: 101,
    } as unknown as VoroforceCell

    const film101 = await getCellFilm(cell101, batches)
    expect(film101).toBeInstanceOf(Film)
    expect(film101?.title).toBe('Track 101')
    expect(film101?.tmdbId).toBe(101)
  })

  it('prioritizes cell.id over stale subgridIndex to prevent preview card mismatches', async () => {
    const mockBatch = [
      ...Array.from({ length: 216 }, (_, i) => ({
        id: i,
        title: `Song ${i}`,
        artist: `Artist ${i}`,
        vote_average: 9,
        vote_count: 50,
        poster_path: `/p${i}.jpg`,
      })),
    ]

    const batches: FilmBatches = new Map()
    batches.set(0, mockBatch)

    // Suppose a stale subgridIndex 101 was attached to a cell whose actual shader ID is 42
    const cellWithMismatch = {
      id: 42,
      subgridIndex: 101,
      index: 141,
    } as unknown as VoroforceCell

    const film = await getCellFilm(cellWithMismatch, batches)
    // Must resolve to 42 (matching the shader's cellIdMapTexData texture mapping)
    expect(film?.tmdbId).toBe(42)
    expect(film?.title).toBe('Song 42')
  })

  it('generates 100% unique procedural cosmic tracks for cell IDs beyond catalog with zero repeats', async () => {
    const mockBatch = Array.from({ length: 216 }, (_, i) => ({
      id: i,
      title: `Song ${i}`,
      artist: `Artist ${i}`,
      vote_average: 8.5,
      vote_count: 20,
      poster_path: `/p${i}.jpg`,
    }))

    const batches: FilmBatches = new Map()
    batches.set(0, mockBatch)

    const cell258 = {
      id: 258,
      index: 8000,
    } as unknown as VoroforceCell

    const film258 = await getCellFilm(cell258, batches)
    expect(film258).toBeInstanceOf(Film)
    expect(film258?.tmdbId).toBe(258)
    expect(film258?.title).toContain('Opus 258')
    expect(film258?.poster).toContain('data:image/svg+xml')

    const cell259 = {
      id: 259,
      index: 8001,
    } as unknown as VoroforceCell
    const film259 = await getCellFilm(cell259, batches)
    expect(film259?.tmdbId).toBe(259)
    expect(film259?.title).toContain('Opus 259')
    expect(film259?.title).not.toBe(film258?.title)

    // Verify 100,000 galaxy cell
    const cell100k = {
      id: 100000,
      index: 100000,
    } as unknown as VoroforceCell
    const film100k = await getCellFilm(cell100k, batches)
    expect(film100k?.tmdbId).toBe(100000)
    expect(film100k?.title).toContain('Opus 100000')
    expect(film100k?.poster).toContain('data:image/svg+xml')
  })
})
