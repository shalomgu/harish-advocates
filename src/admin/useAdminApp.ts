import { useEffect, useState, type FormEvent } from 'react'
import { OWNER_VIDEO_TARGETS } from '../content/ownerVideos'
import type { OwnerVideoTarget } from '../content/pages'
import { commitOwnerArticle, commitOwnerVideo } from './commitContent'
import { promoteOwnerContentViaPr } from './promoteContent'
import {
  clearStoredPat,
  githubConfig,
  isArticleImage,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  readStoredPat,
  slugifyImageFilename,
  slugifyVideoFilename,
  storePat,
} from './utils'

export type Phase = 'idle' | 'working' | 'done' | 'error'
export type ContentKind = 'video' | 'article'

export function useAdminApp() {
  const { owner, repo, branch, mainBranch } = githubConfig()
  const [pat, setPat] = useState(() => readStoredPat())
  const [kind, setKind] = useState<ContentKind>('video')
  const [target, setTarget] = useState<OwnerVideoTarget>('infoVideos')
  const [title, setTitle] = useState('')
  const [source, setSource] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [fileKey, setFileKey] = useState(0)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [status, setStatus] = useState('')
  const [resultUrl, setResultUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!file || kind !== 'article') {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file, kind])

  function onPatChange(value: string) {
    setPat(value)
    if (value.trim()) storePat(value.trim())
    else clearStoredPat()
  }

  function switchKind(next: ContentKind) {
    setKind(next)
    setFile(null)
    setFileKey((k) => k + 1)
  }

  function logout() {
    clearStoredPat()
    setPat('')
    setPhase('idle')
    setStatus('')
    setResultUrl(null)
  }

  function clearFile() {
    setTitle('')
    setSource('')
    setFile(null)
    setFileKey((k) => k + 1)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setResultUrl(null)

    const token = pat.trim()
    if (!token) {
      setPhase('error')
      setStatus('יש להדביק Personal Access Token.')
      return
    }
    const label = title.trim()
    if (!label) {
      setPhase('error')
      setStatus('יש להזין כותרת בעברית.')
      return
    }
    const publication = source.trim()
    if (kind === 'article' && !publication) {
      setPhase('error')
      setStatus('יש להזין מקור (לדוגמה: דה מרקר).')
      return
    }
    if (!file) {
      setPhase('error')
      setStatus(kind === 'article' ? 'יש לבחור תמונה של המאמר.' : 'יש לבחור קובץ MP4.')
      return
    }

    if (kind === 'article') {
      await submitArticle(token, label, publication, file)
      return
    }
    await submitVideo(token, label, file)
  }

  async function submitVideo(token: string, label: string, video: File) {
    if (!video.name.toLowerCase().endsWith('.mp4') && video.type !== 'video/mp4') {
      setPhase('error')
      setStatus('מותר להעלות קבצי MP4 בלבד.')
      return
    }
    if (video.size > MAX_VIDEO_BYTES) {
      setPhase('error')
      setStatus(`הקובץ גדול מדי (מקסימום ${MAX_VIDEO_BYTES / (1024 * 1024)}MB).`)
      return
    }

    const filename = slugifyVideoFilename(video.name)
    const targetLabel = OWNER_VIDEO_TARGETS.find((t) => t.id === target)?.label ?? target
    setPhase('working')
    setStatus('מתחילים…')

    try {
      const result = await commitOwnerVideo({
        pat: token,
        title: label,
        file: video,
        filename,
        target,
        onProgress: setStatus,
      })
      setPhase('done')
      setStatus(
        `נשמר ב־${branch} לדף ״${targetLabel}״: ${result.filename}. בדקו באתר ה־dev, ואז השתמשו ב״פרסום ל־main״.`,
      )
      setResultUrl(result.htmlUrl ?? null)
      clearFile()
    } catch (err) {
      setPhase('error')
      setStatus(err instanceof Error ? err.message : 'שגיאה לא צפויה.')
    }
  }

  async function submitArticle(token: string, label: string, publication: string, image: File) {
    if (!isArticleImage(image)) {
      setPhase('error')
      setStatus('מותר להעלות תמונות JPG, PNG או WEBP בלבד.')
      return
    }
    if (image.size > MAX_IMAGE_BYTES) {
      setPhase('error')
      setStatus(`התמונה גדולה מדי (מקסימום ${MAX_IMAGE_BYTES / (1024 * 1024)}MB).`)
      return
    }

    const filename = slugifyImageFilename(image.name)
    setPhase('working')
    setStatus('מתחילים…')

    try {
      const result = await commitOwnerArticle({
        pat: token,
        title: label,
        source: publication,
        file: image,
        filename,
        onProgress: setStatus,
      })
      setPhase('done')
      setStatus(
        `נשמר ב־${branch} לדף מאמרים: ${result.filename}. בדקו באתר ה־dev, ואז השתמשו ב״פרסום ל־main״.`,
      )
      setResultUrl(result.htmlUrl ?? null)
      clearFile()
    } catch (err) {
      setPhase('error')
      setStatus(err instanceof Error ? err.message : 'שגיאה לא צפויה.')
    }
  }

  async function onPromoteToMain() {
    setResultUrl(null)
    const token = pat.trim()
    if (!token) {
      setPhase('error')
      setStatus('יש להדביק Personal Access Token.')
      return
    }
    if (
      !window.confirm(
        `ליצור Pull Request ל־${mainBranch} עם הסרטונים והמאמרים מ־${branch}?\n(רק קבצי התוכן + JSON — לא כל ענף ${branch})`,
      )
    ) {
      return
    }

    setPhase('working')
    setStatus('מתחילים פרסום…')
    try {
      const result = await promoteOwnerContentViaPr({
        pat: token,
        onProgress: setStatus,
      })
      setPhase('done')
      setStatus(
        `נפתח PR #${result.prNumber} ל־${mainBranch} (${result.fileCount} סרטונים, ${result.articleCount} מאמרים). אשרו את ה־PR ב־GitHub כדי לפרסם לפרודקשן.`,
      )
      setResultUrl(result.prUrl)
    } catch (err) {
      setPhase('error')
      setStatus(err instanceof Error ? err.message : 'שגיאה לא צפויה.')
    }
  }

  return {
    owner,
    repo,
    branch,
    mainBranch,
    pat,
    onPatChange,
    kind,
    switchKind,
    target,
    setTarget,
    title,
    setTitle,
    source,
    setSource,
    file,
    setFile,
    fileKey,
    previewUrl,
    phase,
    status,
    resultUrl,
    busy: phase === 'working',
    onSubmit,
    onPromoteToMain,
    logout,
  }
}
