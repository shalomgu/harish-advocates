export const VIDEO_DIR = 'public/assets/videos'
export const VIDEOS_JSON_PATH = 'src/content/owner-videos.json'
export const LEGACY_JSON_PATH = 'src/content/articles-videos.json'
export const ARTICLE_DIR = 'public/assets/articles'
export const ARTICLES_JSON_PATH = 'src/content/owner-articles.json'

type GhJson = Record<string, unknown>

export function authHeaders(pat: string): HeadersInit {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${pat.trim()}`,
    'X-GitHub-Api-Version': '2022-11-28',
  }
}

export async function readGhError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { message?: string }
    if (body.message) return body.message
  } catch {
    /* ignore */
  }
  return res.statusText || `HTTP ${res.status}`
}

export function authError(detail: string, step: string): Error {
  return new Error(
    `אימות/הרשאה נכשלו (${step}): ${detail}. בדקו: PAT בתוקף, גישה ל־repo, Contents Read and write, ו־Pull requests Read and write (לפרסום ל־main).`,
  )
}

export async function gh<T = GhJson>(
  pat: string,
  path: string,
  init: RequestInit = {},
  step = path,
): Promise<T> {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      ...authHeaders(pat),
      ...(init.headers ?? {}),
    },
  })
  if (!res.ok) {
    const detail = await readGhError(res)
    if (res.status === 401 || res.status === 403) {
      throw authError(detail, step)
    }
    if (res.status === 404) {
      throw new Error(`לא נמצא ב־GitHub (${step}): ${path} — ${detail}`)
    }
    if (res.status === 409) {
      throw new Error('הענף השתנה במקביל — נסו שוב.')
    }
    if (res.status === 422) {
      throw new Error(
        `GitHub דחה את העדכון (${step}): ${detail}. אם הענף מוגן (branch protection), ייתכן שנדרשת הרשאת bypass או מיזוג דרך PR.`,
      )
    }
    throw new Error(`שגיאת GitHub (${res.status}, ${step}): ${detail}`)
  }
  if (res.status === 204) return {} as T
  return (await res.json()) as T
}

export function decodeBase64Utf8(b64: string): string {
  const binary = atob(b64.replace(/\n/g, ''))
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

export async function fetchJsonFile(
  pat: string,
  owner: string,
  repo: string,
  branch: string,
  path: string,
): Promise<{ ok: true; content: string } | { ok: false; status: number; detail: string }> {
  const res = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${branch}`,
    { headers: authHeaders(pat) },
  )
  if (res.ok) {
    const meta = (await res.json()) as { content: string }
    return { ok: true, content: meta.content }
  }
  return { ok: false, status: res.status, detail: await readGhError(res) }
}
