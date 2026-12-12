import { OWNER_VIDEO_TARGETS } from '../content/ownerVideos'
import { slugifyImageFilename, slugifyVideoFilename } from './utils'
import type { useAdminApp } from './useAdminApp'

type AdminState = ReturnType<typeof useAdminApp>

export default function AdminUploadForm({ admin }: { admin: AdminState }) {
  const {
    busy,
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
    onSubmit,
    logout,
  } = admin

  return (
    <form className="admin-form" onSubmit={onSubmit}>
      <label className="admin-field">
        <span>GitHub Personal Access Token</span>
        <input
          type="password"
          autoComplete="off"
          value={pat}
          onChange={(e) => onPatChange(e.target.value)}
          placeholder="github_pat_… או ghp_…"
          disabled={busy}
        />
      </label>

      <fieldset className="admin-field admin-fieldset" disabled={busy}>
        <legend>מה להוסיף?</legend>
        <div className="admin-radios admin-radios--inline">
          <label className="admin-radio">
            <input
              type="radio"
              name="kind"
              value="video"
              checked={kind === 'video'}
              onChange={() => switchKind('video')}
            />
            <span>סרטון</span>
          </label>
          <label className="admin-radio">
            <input
              type="radio"
              name="kind"
              value="article"
              checked={kind === 'article'}
              onChange={() => switchKind('article')}
            />
            <span>מאמר לדף מאמרים</span>
          </label>
        </div>
      </fieldset>

      {kind === 'video' ? (
        <fieldset className="admin-field admin-fieldset" disabled={busy}>
          <legend>לאיזה דף להוסיף את הסרטון?</legend>
          <div className="admin-radios">
            {OWNER_VIDEO_TARGETS.map((opt) => (
              <label key={opt.id} className="admin-radio">
                <input
                  type="radio"
                  name="target"
                  value={opt.id}
                  checked={target === opt.id}
                  onChange={() => setTarget(opt.id)}
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <p className="admin-hint">
          המאמר יתווסף לדף ״מאמרים ומדריכים״. אותה תמונה משמשת גם כתמונה הממוזערת. הכותרת והמקור מופיעים מתחתיה, ולחיצה פותחת את התמונה בגדול.
        </p>
      )}

      <label className="admin-field">
        <span>כותרת (עברית)</span>
        <input
          className="admin-input--rtl"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={kind === 'article' ? 'לדוגמה: על ניצול כלכלי של קשישים' : 'לדוגמה: על החשיבות בעריכת צוואה'}
          disabled={busy}
          required
        />
      </label>

      {kind === 'article' && (
        <label className="admin-field">
          <span>מקור</span>
          <input
            className="admin-input--rtl"
            type="text"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="לדוגמה: דה מרקר"
            disabled={busy}
            required
          />
        </label>
      )}

      {kind === 'video' ? (
        <label className="admin-field">
          <span>קובץ וידאו (MP4, עד 40MB)</span>
          <input
            key={fileKey}
            type="file"
            accept="video/mp4,.mp4"
            disabled={busy}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          {file && (
            <span className="admin-hint">
              {file.name} · {(file.size / (1024 * 1024)).toFixed(1)}MB → {slugifyVideoFilename(file.name)}
            </span>
          )}
        </label>
      ) : (
        <label className="admin-field">
          <span>תמונת המאמר (JPG, PNG או WEBP, עד 10MB)</span>
          <input
            key={fileKey}
            type="file"
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            disabled={busy}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          {file && (
            <span className="admin-hint">
              {file.name} · {(file.size / (1024 * 1024)).toFixed(1)}MB → {slugifyImageFilename(file.name)}
            </span>
          )}
          {previewUrl && <img className="admin-preview" src={previewUrl} alt="" />}
        </label>
      )}

      <div className="admin-actions">
        <button type="submit" className="admin-btn" disabled={busy}>
          {busy ? 'מעלה…' : 'שמירה ל־dev'}
        </button>
        {pat && (
          <button type="button" className="admin-btn admin-btn--ghost" onClick={logout} disabled={busy}>
            נקה טוקן
          </button>
        )}
      </div>
    </form>
  )
}
