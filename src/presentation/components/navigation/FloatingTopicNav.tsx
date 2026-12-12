import { Link } from 'react-router-dom';
import { topics } from '../../../data/static/topics';

interface FloatingTopicNavProps {
  currentFile: string;
}

export function FloatingTopicNav({ currentFile }: Readonly<FloatingTopicNavProps>) {
  const idx = topics.findIndex(t => t.file === currentFile);

  if (idx === -1) return null;

  const prev = idx > 0 ? topics[idx - 1] : null;
  const next = idx < topics.length - 1 ? topics[idx + 1] : null;

  return (
    <>
      {prev && (
        <Link to={`/pages/${prev.file}`} className="floating-nav-btn prev" aria-label={`Previous topic: ${prev.title}`} title={`Previous: ${prev.title}`}>
          <div className="floating-nav-circle">
            <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"></polyline></svg>
          </div>
          <span className="floating-nav-label"><span className="floating-nav-label-prefix">Previous</span><span className="floating-nav-label-title">{prev.title}</span></span>
        </Link>
      )}
      {next ? (
        <Link to={`/pages/${next.file}`} className="floating-nav-btn next" aria-label={`Next topic: ${next.title}`} title={`Next: ${next.title}`}>
          <div className="floating-nav-circle">
            <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>
          </div>
          <span className="floating-nav-label"><span className="floating-nav-label-prefix">Next</span><span className="floating-nav-label-title">{next.title}</span></span>
        </Link>
      ) : (
        <Link to="/" className="floating-nav-btn next" aria-label="Finish and back to index" title="Finish and back to index">
          <div className="floating-nav-circle">
            <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>
          </div>
          <span className="floating-nav-label"><span className="floating-nav-label-prefix">Finish</span><span className="floating-nav-label-title">Back to Index</span></span>
        </Link>
      )}
    </>
  );
}
