// Story 2.3 — the /tags page's pins (the people-page.test.ts pattern): the
// page lives outside src/ (vitest's include is src/**/*.test.{ts,tsx}), so the
// pin file lives at the src/ root and reaches across. FUNCTIONAL pins: the
// Assembly resolver and the four composed queries (tags listing ×2, member
// counts, register size) are stub-injected (vi.mock, resolved-module-id based
// — the page's '@/features/tags/queries' and the board's '../queries' are the
// same module), everything else renders for real. The live-browser check
// remains the other half (the AD-10 crawl auto-covers /tags).
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { ReactElement } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AssemblyContext } from '@/core/assembly'
import { AssemblyError } from '@/core/assembly'

const CTX: AssemblyContext = {
  assemblyId: '507f1f77bcf86cd799439011',
  code: 'TAGS-PAGE-A',
  name: 'Assembly A',
  level: 'assembly',
}

const FOLDER_ID = '507f1f77bcf86cd799439021'
const TAG_A = '507f1f77bcf86cd799439031'
const TAG_B = '507f1f77bcf86cd799439032'

const holder = vi.hoisted(() => ({
  resolveAssemblyContext: vi.fn(),
  listTagFolders: vi.fn(),
  listTags: vi.fn(),
  tagMemberCounts: vi.fn(),
  countPeople: vi.fn(),
}))

vi.mock('@/core/assembly', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/core/assembly')>()
  return { ...actual, resolveAssemblyContext: holder.resolveAssemblyContext }
})

vi.mock('@/features/tags/queries', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/tags/queries')>()
  return {
    ...actual,
    listTagFolders: holder.listTagFolders,
    listTags: holder.listTags,
  }
})

vi.mock('@/features/people/queries', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/people/queries')>()
  return {
    ...actual,
    tagMemberCounts: holder.tagMemberCounts,
    countPeople: holder.countPeople,
  }
})

vi.mock('@/core/auth', () => ({
  auth: { api: { getSession: vi.fn() } },
  handler: vi.fn(),
}))
vi.mock('next/headers', () => ({ headers: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
// The page's connection() marks the boundary dynamic (request-time); in the
// unit world there is no request scope, so it resolves as a no-op stub.
vi.mock('next/server', () => ({ connection: vi.fn() }))

const { TagsBoardSection, default: TagsPage } = await import('../app/(shell)/tags/page')

const PAGE_FILE = fileURLToPath(new URL('../app/(shell)/tags/page.tsx', import.meta.url))

const FOLDERS = [
  { id: FOLDER_ID, name: 'Attendance', tagCount: 52 },
  { id: '507f1f77bcf86cd799439022', name: 'Serving', tagCount: 0 },
]

const TAGS = [
  { id: TAG_A, name: 'Member', color: 'indigo-700' as const, folderId: FOLDER_ID, memberCount: 1842 },
  { id: TAG_B, name: 'Greeter', color: 'gold' as const, folderId: null, memberCount: 0 },
]

function board(overrides: { tags?: typeof TAGS; totalTags?: number } = {}) {
  return {
    folders: FOLDERS,
    tags: overrides.tags ?? TAGS,
    totalTags: overrides.totalTags ?? 2,
    totalPeople: 2384,
  }
}

async function renderBoardAsync(): Promise<string> {
  return renderToStaticMarkup(await TagsBoardSection())
}

beforeEach(() => {
  vi.clearAllMocks()
  holder.resolveAssemblyContext.mockResolvedValue(CTX)
  holder.listTagFolders.mockResolvedValue(FOLDERS)
  holder.listTags.mockResolvedValue(TAGS)
  holder.tagMemberCounts.mockResolvedValue(new Map([[TAG_A, 1842]]))
  holder.countPeople.mockResolvedValue(2384)
})

describe('/tags — the board (happy path, screen-tags.png)', () => {
  it('renders the header: title + the "N tags · M people" subtitle + the gold CTA', async () => {
    const markup = await renderBoardAsync()
    expect(markup).toContain('>Tags<')
    expect(markup).toContain('2 tags · 2,384 people')
    expect(markup).toContain('+ New Tag')
    expect(markup).toContain('bg-gold')
  })

  it('the sidebar lists FOLDERS, the virtual "All tags" aggregate and the folder counts', async () => {
    const markup = await renderBoardAsync()
    expect(markup).toContain('Folders')
    expect(markup).toContain('All tags')
    expect(markup).toContain('Attendance')
    expect(markup).toContain('52')
    expect(markup).toContain('Serving')
    // The foot's secondary folder-create affordance.
    expect(markup).toContain('+ New folder')
    // Every folder row carries its pencil (the rename/delete overlay trigger).
    expect(markup.match(/data-folder-edit-trigger/g)?.length).toBe(2)
  })

  it('the card grid renders pills with the token classes, live counts and the pencil', async () => {
    const markup = await renderBoardAsync()
    // Pills: dark ink on light fills (gold), white on dark fills (indigo-700).
    expect(markup).toContain('>Member</span>')
    expect(markup).toContain('bg-indigo-700 text-white')
    expect(markup).toContain('>Greeter</span>')
    expect(markup).toContain('bg-gold text-ink-900')
    // The derived live counts: the aggregation's 1,842 and the fresh tag's 0.
    expect(markup).toContain('1,842 people')
    expect(markup).toContain('0 people')
    // The cards' designed pencil is the only per-card affordance.
    expect(markup.match(/data-tag-edit-trigger/g)?.length).toBe(2)
  })

  it('the counts pluralize honestly at 1 — never "1 tags" / "1 people"', async () => {
    holder.listTags.mockResolvedValue([
      { id: TAG_A, name: 'Member', color: 'indigo-700' as const, folderId: null, memberCount: 1 },
    ])
    holder.tagMemberCounts.mockResolvedValue(new Map([[TAG_A, 1]]))
    holder.countPeople.mockResolvedValue(1)
    const markup = await renderBoardAsync()
    // The subtitle's "1 tag · 1 person" and the card's "1 person" (the
    // conditional pluralization — the tagFolderReferencedRefusal precedent).
    expect(markup).toContain('1 tag · 1 person')
    expect(markup).toContain('>1 person</p>')
    expect(markup).not.toContain('1 tags')
    expect(markup).not.toContain('1 people')
  })

  it('the TAG ACTIONS card renders as static copy (selection behavior is 2.8\'s)', async () => {
    const markup = await renderBoardAsync()
    expect(markup).toContain('Tag actions')
    expect(markup).toContain(
      'Select any tags to email, text, export, or add people in bulk — the fastest way to move your whole church.',
    )
  })

  it('the member counts merge from the people aggregation (composed at the app layer)', async () => {
    await renderBoardAsync()
    expect(holder.listTagFolders).toHaveBeenCalledWith(CTX)
    expect(holder.listTags).toHaveBeenCalledWith(CTX)
    expect(holder.tagMemberCounts).toHaveBeenCalledWith(CTX)
    expect(holder.countPeople).toHaveBeenCalledWith(CTX)
  })
})

describe('/tags — the empty vocabulary (I/O matrix "Empty tag list")', () => {
  it('the grid shows the honest empty card and the sidebar shows All tags only', async () => {
    holder.listTags.mockResolvedValue([])
    holder.listTagFolders.mockResolvedValue([])
    holder.tagMemberCounts.mockResolvedValue(new Map())
    const markup = await renderBoardAsync()
    expect(markup).toContain('No tags yet')
    expect(markup).toContain('+ New Tag button')
    expect(markup).toContain('All tags')
    expect(markup).toContain('0 tags · 2,384 people')
    // No folder rows, no cards, no pencils.
    expect(markup).not.toContain('data-tag-edit-trigger')
    expect(markup).not.toContain('data-folder-edit-trigger')
  })
})

describe('/tags — Assembly unseeded (spec I/O matrix)', () => {
  it('the resolver\'s AssemblyError renders as an honest error card carrying the seed command', async () => {
    holder.resolveAssemblyContext.mockRejectedValueOnce(
      new AssemblyError(
        'ASSEMBLY_ID "X" does not match any assembly in the "assemblies" collection — seed one with `pnpm seed:assembly --name <name> --code <CODE>`.',
      ),
    )
    const markup = await renderBoardAsync()
    expect(markup).toContain('role="alert"')
    expect(markup).toContain('pnpm seed:assembly')
    expect(markup).not.toContain('data-tag-edit-trigger')
    expect(holder.listTags).not.toHaveBeenCalled()
  })
})

describe('/tags — structural pins (the spec Never rules + cacheComponents)', () => {
  const source = readFileSync(PAGE_FILE, 'utf8')

  it('the page is a SERVER component — the board\'s runtime access sits behind Suspense', () => {
    // No 'use client' anywhere in the page: the overlays are client components
    // mounted FROM the board, the page itself stays server-side.
    expect(source).not.toContain("'use client'")
    expect(source).not.toContain('"use client"')
    expect(source).toContain('<Suspense')
    // The boundary is marked dynamic (request-time) — the deterministic half
    // of the dead-URI build gate (people-page.test.ts:281's 'await searchParams'
    // twin): WITHOUT it Next prerenders the Mongo reads at build time and the
    // driver's internal clock trips the cacheComponents unstable-value gate.
    expect(source).toContain('await connection()')
  })

  it('the default export is a thin Suspense shell — the boundary is the cacheComponents contract', () => {
    // cacheComponents: runtime data outside <Suspense> blocks prerendering
    // (the dead-URI build gate). The default export touches no runtime data.
    const defaultExport = source.slice(source.indexOf('export default function TagsPage'))
    expect(defaultExport).not.toBe('')
    expect(defaultExport).not.toContain('resolveAssemblyContext')
    expect(defaultExport).not.toContain('listTags')
    expect(defaultExport).not.toContain('tagMemberCounts')
    const shell = TagsPage() as unknown as ReactElement<{ fallback: ReactElement }>
    expect(shell.props.fallback, 'the fallback is non-empty markup (static-shell validation)').toBeTruthy()
  })
})
