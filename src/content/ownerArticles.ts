// Owner-added image articles (admin UI) for the מאמרים ומדריכים page.
import { asset } from './shared'
import type { OwnerArticlesFile, TipArticle } from './pages'
import ownerArticlesJson from './owner-articles.json'

function normalize(raw: unknown): OwnerArticlesFile {
  const data = (raw ?? {}) as Partial<OwnerArticlesFile>
  const articles = Array.isArray(data.articles) ? data.articles : []
  return {
    articles: articles.flatMap((item) => {
      if (!item || typeof item !== 'object') return []
      const title = typeof item.title === 'string' ? item.title.trim() : ''
      const file = typeof item.file === 'string' ? item.file.trim() : ''
      const source = typeof item.source === 'string' ? item.source.trim() : ''
      if (!title || !file) return []
      return [source ? { title, file, source } : { title, file }]
    }),
  }
}

const data = normalize(ownerArticlesJson)

export function getOwnerArticles(): TipArticle[] {
  return data.articles.map((item) => {
    const url = asset(`articles/${item.file}`)
    return {
      title: item.title,
      thumbnail: url,
      images: [url],
      ...(item.source ? { source: item.source } : {}),
    }
  })
}

/** Hardcoded articles first, owner uploads after them. */
export function mergeOwnerArticles<T extends { items: TipArticle[] }>(base: T): T {
  const extra = getOwnerArticles()
  if (extra.length === 0) return base
  return { ...base, items: [...base.items, ...extra] }
}

export function emptyOwnerArticlesFile(): OwnerArticlesFile {
  return { articles: [] }
}

export function parseOwnerArticlesFile(raw: unknown): OwnerArticlesFile {
  return normalize(raw)
}
