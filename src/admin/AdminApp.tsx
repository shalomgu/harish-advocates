import AdminUploadForm from './AdminUploadForm'
import { useAdminApp } from './useAdminApp'

export default function AdminApp() {
  const admin = useAdminApp()
  const { owner, repo, branch, mainBranch, phase, status, resultUrl, busy, pat, onPromoteToMain } = admin

  return (
    <div className="admin">
      <header className="admin-header">
        <h1>הוספת תוכן לאתר</h1>
        <p className="admin-meta">
          העלאה ל־<code>{branch}</code> · פרסום דרך PR ל־<code>{mainBranch}</code> ב־
          <code>
            {owner}/{repo}
          </code>
        </p>
      </header>

      <AdminUploadForm admin={admin} />

      <section className="admin-promote">
        <h2>פרסום לפרודקשן</h2>
        <p className="admin-hint">אחרי שבדקתם באתר הפיתוח, פרסמו את הסרטונים והמאמרים לפרודקשן.</p>
        <button
          type="button"
          className="admin-btn admin-btn--promote"
          onClick={onPromoteToMain}
          disabled={busy || !pat.trim()}
        >
          פרסום ל־main (יצירת <strong>Pull Request</strong>)
        </button>
      </section>

      {status && (
        <p
          className={`admin-status${phase === 'error' ? ' is-error' : phase === 'done' ? ' is-ok' : ''}`}
          role="status"
        >
          {status}
          {resultUrl && (
            <>
              {' '}
              <a href={resultUrl} target="_blank" rel="noreferrer">
                פתיחה ב־GitHub
              </a>
            </>
          )}
        </p>
      )}
    </div>
  )
}
