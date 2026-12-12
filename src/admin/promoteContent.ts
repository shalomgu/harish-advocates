import { emptyOwnerArticlesFile, parseOwnerArticlesFile } from '../content/ownerArticles'
import { emptyOwnerVideosFile, parseOwnerVideosFile } from '../content/ownerVideos'
import { githubConfig } from './utils'
import {
  ARTICLE_DIR,
  ARTICLES_JSON_PATH,
  VIDEO_DIR,
  VIDEOS_JSON_PATH,
  authError,
  authHeaders,
  decodeBase64Utf8,
  fetchJsonFile,
  gh,
  readGhError,
} from './githubApi'

export type PromoteContentResult = {
  branch: string
  prNumber: number
  prUrl: string
  fileCount: number
  articleCount: number
}

/**
 * Copy owner videos and owner articles from the upload branch (`dev`) onto a
 * new branch based on `main`, then open a PR into `main`.
 */
export async function promoteOwnerContentViaPr(opts: {
  pat: string
  onProgress?: (step: string) => void
}): Promise<PromoteContentResult> {
  const pat = opts.pat.trim()
  const { onProgress } = opts
  const { owner, repo, branch: sourceBranch, mainBranch } = githubConfig()

  onProgress?.(`קוראים את התוכן מ־${sourceBranch}…`)
  const sourceJson = await fetchJsonFile(pat, owner, repo, sourceBranch, VIDEOS_JSON_PATH)
  let ownerVideos = emptyOwnerVideosFile()
  let includeVideosJson = false
  if (sourceJson.ok) {
    ownerVideos = parseOwnerVideosFile(JSON.parse(decodeBase64Utf8(sourceJson.content)))
    includeVideosJson = true
  } else if (sourceJson.status === 401 || sourceJson.status === 403) {
    throw authError(sourceJson.detail, 'קריאת JSON מ־dev')
  } else if (sourceJson.status !== 404) {
    throw new Error(`שגיאה בקריאת JSON מ־${sourceBranch} (${sourceJson.status}).`)
  }

  const articlesSource = await fetchJsonFile(pat, owner, repo, sourceBranch, ARTICLES_JSON_PATH)
  let ownerArticles = emptyOwnerArticlesFile()
  let includeArticlesJson = false
  if (articlesSource.ok) {
    ownerArticles = parseOwnerArticlesFile(JSON.parse(decodeBase64Utf8(articlesSource.content)))
    includeArticlesJson = true
  } else if (articlesSource.status === 401 || articlesSource.status === 403) {
    throw authError(articlesSource.detail, 'קריאת מאמרים מ־dev')
  } else if (articlesSource.status !== 404) {
    throw new Error(`שגיאה בקריאת מאמרים מ־${sourceBranch} (${articlesSource.status}).`)
  }

  const entries = [
    ...ownerVideos.infoVideos,
    ...ownerVideos.articlesVideos,
    ...ownerVideos.radioTvVideos,
    ...ownerVideos.pressVideos,
  ]
  const articleEntries = ownerArticles.articles
  if (entries.length === 0 && articleEntries.length === 0) {
    throw new Error('אין סרטונים או מאמרים לפרסם ל־main. העלו תוכן ל־dev קודם.')
  }

  const uniqueFiles = [...new Set(entries.map((e) => e.file))]
  const uniqueArticleFiles = [...new Set(articleEntries.map((e) => e.file))]
  onProgress?.(
    `אוספים ${uniqueFiles.length} סרטונים ו־${uniqueArticleFiles.length} מאמרים מ־${sourceBranch}…`,
  )

  type TreeEntry = { path: string; mode: '100644'; type: 'blob'; sha: string }
  const treeEntries: TreeEntry[] = []

  if (includeVideosJson) {
    const jsonBlob = await gh<{ sha: string }>(
      pat,
      `/repos/${owner}/${repo}/git/blobs`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: JSON.stringify(ownerVideos, null, 2) + '\n',
          encoding: 'utf-8',
        }),
      },
      'יצירת blob ל־JSON',
    )
    treeEntries.push({ path: VIDEOS_JSON_PATH, mode: '100644', type: 'blob', sha: jsonBlob.sha })
  }

  if (includeArticlesJson) {
    const articlesBlob = await gh<{ sha: string }>(
      pat,
      `/repos/${owner}/${repo}/git/blobs`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: JSON.stringify(ownerArticles, null, 2) + '\n',
          encoding: 'utf-8',
        }),
      },
      'יצירת blob למאמרים',
    )
    treeEntries.push({
      path: ARTICLES_JSON_PATH,
      mode: '100644',
      type: 'blob',
      sha: articlesBlob.sha,
    })
  }

  for (const file of uniqueFiles) {
    const path = `${VIDEO_DIR}/${file}`
    const metaRes = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${sourceBranch}`,
      { headers: authHeaders(pat) },
    )
    if (metaRes.status === 401 || metaRes.status === 403) {
      throw authError(await readGhError(metaRes), `קריאת ${file}`)
    }
    if (!metaRes.ok) {
      throw new Error(`הקובץ ${file} חסר בענף ${sourceBranch} אך רשום ב־JSON.`)
    }
    const meta = (await metaRes.json()) as { sha: string }
    treeEntries.push({ path, mode: '100644', type: 'blob', sha: meta.sha })
  }

  for (const file of uniqueArticleFiles) {
    const path = `${ARTICLE_DIR}/${file}`
    const metaRes = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${sourceBranch}`,
      { headers: authHeaders(pat) },
    )
    if (metaRes.status === 401 || metaRes.status === 403) {
      throw authError(await readGhError(metaRes), `קריאת ${file}`)
    }
    if (!metaRes.ok) {
      throw new Error(`התמונה ${file} חסרה בענף ${sourceBranch} אך רשומה ב־JSON.`)
    }
    const meta = (await metaRes.json()) as { sha: string }
    treeEntries.push({ path, mode: '100644', type: 'blob', sha: meta.sha })
  }

  onProgress?.(`יוצרים ענף מ־${mainBranch}…`)
  const mainRef = await gh<{ object: { sha: string } }>(
    pat,
    `/repos/${owner}/${repo}/git/ref/heads/${mainBranch}`,
    {},
    `קריאת ענף ${mainBranch}`,
  )
  const mainSha = mainRef.object.sha
  const mainCommit = await gh<{ tree: { sha: string } }>(
    pat,
    `/repos/${owner}/${repo}/git/commits/${mainSha}`,
    {},
    `קריאת commit של ${mainBranch}`,
  )

  const promoteBranch = `promote-owner-content-${Date.now()}`
  await gh(
    pat,
    `/repos/${owner}/${repo}/git/refs`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ref: `refs/heads/${promoteBranch}`,
        sha: mainSha,
      }),
    },
    'יצירת ענף לפרסום',
  )

  onProgress?.('כותבים את קבצי הסרטונים לענף החדש…')
  const tree = await gh<{ sha: string }>(
    pat,
    `/repos/${owner}/${repo}/git/trees`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        base_tree: mainCommit.tree.sha,
        tree: treeEntries,
      }),
    },
    'יצירת tree לפרסום',
  )

  const commit = await gh<{ sha: string }>(
    pat,
    `/repos/${owner}/${repo}/git/commits`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `content: promote owner videos and articles from ${sourceBranch}`,
        tree: tree.sha,
        parents: [mainSha],
      }),
    },
    'יצירת commit לפרסום',
  )

  await gh(
    pat,
    `/repos/${owner}/${repo}/git/refs/heads/${promoteBranch}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sha: commit.sha }),
    },
    'עדכון ענף הפרסום',
  )

  onProgress?.('פותחים Pull Request ל־main…')
  const pr = await gh<{ number: number; html_url: string }>(
    pat,
    `/repos/${owner}/${repo}/pulls`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'content: promote owner videos and articles to production',
        head: promoteBranch,
        base: mainBranch,
        body: [
          '## Summary',
          `- Promotes owner videos (${uniqueFiles.length} MP4) and articles (${uniqueArticleFiles.length} image) from \`${sourceBranch}\` to \`${mainBranch}\`.`,
          '- Does **not** merge the rest of \`dev\` — uploaded content only.',
          '',
          '## Test plan',
          '- [ ] Confirm videos and articles appear on the flipbook after production deploy',
        ].join('\n'),
      }),
    },
    'יצירת Pull Request',
  )

  return {
    branch: promoteBranch,
    prNumber: pr.number,
    prUrl: pr.html_url,
    fileCount: uniqueFiles.length,
    articleCount: uniqueArticleFiles.length,
  }
}
