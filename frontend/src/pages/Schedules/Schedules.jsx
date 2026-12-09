import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import Chip from '../../components/ui/Chip/Chip.jsx';
import Modal from '../../components/ui/Modal/Modal.jsx';
import { API_URL, resolveImageUrl } from '../../utils/constants.js';
import './Schedules.css';

export default function Schedules() {
  const { t, lang } = useLanguage();
  const { user } = useAuth();
  const [filter, setFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [schedules, setSchedules] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [previewDoc, setPreviewDoc] = useState(null);

  useEffect(() => {
    Promise.all([
      fetch(`${API_URL}/schedules`).then((res) => res.json()),
      fetch(`${API_URL}/schedules/documents`).then((res) => res.json()).catch(() => []),
    ])
      .then(([sData, dData]) => {
        setSchedules(Array.isArray(sData) ? sData : []);
        setDocuments(Array.isArray(dData) ? dData : []);
      })
      .catch((err) => console.error('Failed to load schedules', err))
      .finally(() => setLoading(false));
  }, []);

  const destinations = useMemo(
    () => ['ALL', ...new Set(schedules.map((s) => s.to).filter(Boolean))],
    [schedules]
  );

  const rows = useMemo(() => {
    return schedules.filter((s) => {
      const matchesCity = filter === 'ALL' || s.to === filter;
      const q = query.trim().toLowerCase();
      const matchesQuery =
        !q ||
        [s.busId, s.from, s.from_am, s.to, s.to_am, s.busType, s.departure]
          .filter(Boolean)
          .some((v) => v.toLowerCase().includes(q));
      return matchesCity && matchesQuery;
    });
  }, [schedules, filter, query]);

  return (
    <>
      <div className="banner">
        <div className="wrap">
          <h1>{t('schedules')}</h1>
          <p>
            {lang === 'am'
              ? 'ከሆሳና አውቶቡስ ጣቢያ የቀጥታ መነሻዎች እና ይፋዊ የመርሃ ግብር ሰነዶች።'
              : 'Live departures and official uploaded timetables from Hossana Bus Station.'}
          </p>
        </div>
      </div>

      <section className="s wrap">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14, marginBottom: 20 }}>
          <div className="chips" style={{ marginBottom: 0 }}>
            {destinations.map((f) => (
              <Chip key={f} active={filter === f} onClick={() => setFilter(f)}>
                {f === 'ALL' ? (lang === 'am' ? 'ሁሉም መስመሮች' : 'All routes') : f}
              </Chip>
            ))}
          </div>
          <input
            className="field"
            style={{ maxWidth: 280, padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border)' }}
            placeholder={lang === 'am' ? 'አውቶቡስ ወይም መድረሻ ፈልግ...' : 'Filter by bus ID or city...'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {loading ? (
          <p className="muted">{lang === 'am' ? 'በመጫን ላይ...' : 'Loading...'}</p>
        ) : rows.length === 0 ? (
          <p className="muted">{t('noData')}</p>
        ) : (
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>{t('colBus')}</th>
                  <th>{t('colRoute')}</th>
                  <th>{t('colDep')}</th>
                  <th>{t('colArr')}</th>
                  <th>{t('colFare')}</th>
                  <th>{t('colStatus')}</th>
                  <th>{t('colAction')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r._id}>
                    <td>
                      <b>{r.busId || r._id}</b>
                      {r.busType && <div style={{ fontSize: 11, color: 'var(--mfg)' }}>{r.busType}</div>}
                    </td>
                    <td>
                      {lang === 'am' && r.from_am ? r.from_am : r.from || 'Hossana'} →{' '}
                      {lang === 'am' && r.to_am ? r.to_am : r.to}
                    </td>
                    <td>{r.departure}</td>
                    <td>{r.arrival}</td>
                    <td className="price">ETB {r.price}</td>
                    <td>
                      <span className={`st ${r.status || 'Available'}`}>{r.status || 'Available'}</span>
                    </td>
                    <td>
                      {r.status === 'Full' || r.status === 'Cancelled' ? (
                        <button type="button" className="btn btn-primary" disabled>
                          {r.status}
                        </button>
                      ) : (
                        <Link
                          to={user?.token
                            ? `/booking?scheduleId=${r._id}`
                            : `/auth?redirect=${encodeURIComponent(`/booking?scheduleId=${r._id}`)}`}
                          className="btn btn-primary"
                        >
                          {user?.token ? t('bookBtn') : `🔒 ${lang === 'am' ? 'ለማስያዝ ይግቡ' : 'Sign In to Book'}`}
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Official Schedule Documents Uploaded by Admin */}
        {documents.length > 0 && (
          <div style={{ marginTop: 50 }}>
            <div className="sh" style={{ alignItems: 'flex-start', textAlign: 'left', marginBottom: 24 }}>
              <div className="eyebrow">{lang === 'am' ? 'ይፋዊ ሰነዶች' : 'OFFICIAL TIMETABLE FILES'}</div>
              <h2>{lang === 'am' ? 'በአስተዳዳሪ የተጫኑ የመርሃ ግብር ሰነዶች እና ምስሎች' : 'Uploaded Schedule Sheets (Images, PDF & Documents)'}</h2>
            </div>

            <div className="grid">
              {documents.map((doc) => {
                const title = lang === 'am' ? (doc.title_am || doc.title_en) : doc.title_en;
                const desc = lang === 'am' ? (doc.description_am || doc.description_en) : doc.description_en;
                const isImage = doc.fileType === 'image';
                const isPdf = doc.fileType === 'pdf';
                const fileHref = resolveImageUrl(doc.fileUrl);
                return (
                  <article key={doc._id} className="card lift" style={{ display: 'flex', flexDirection: 'column' }}>
                    {isImage ? (
                      <img
                        src={fileHref}
                        alt={title}
                        style={{ width: '100%', height: 180, objectFit: 'cover', cursor: 'pointer' }}
                        onClick={() => setPreviewDoc({ ...doc, fileUrl: fileHref })}
                      />
                    ) : (
                      <div style={{ height: 120, background: 'linear-gradient(135deg, #1e293b, #334155)', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 40 }}>
                        {isPdf ? '📕 PDF' : '📄 DOC'}
                      </div>
                    )}
                    <div style={{ padding: 20, display: 'flex', flexDirection: 'column', flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                        <span className="chip">{doc.category}</span>
                        {doc.effectiveDate && <small className="muted">{doc.effectiveDate}</small>}
                      </div>
                      <h3 style={{ fontSize: 18, marginBottom: 6 }}>{title}</h3>
                      {desc && <p className="muted" style={{ fontSize: 13.5, flex: 1, marginBottom: 14 }}>{desc}</p>}
                      <div style={{ display: 'flex', gap: 10, marginTop: 'auto', flexWrap: 'wrap' }}>
                        {(isImage || isPdf) && (
                          <button type="button" className="btn btn-primary" style={{ padding: '8px 16px', fontSize: 13 }} onClick={() => setPreviewDoc({ ...doc, fileUrl: fileHref })}>
                            👁️ {lang === 'am' ? 'ክፈት' : 'Preview'}
                          </button>
                        )}
                        <a
                          href={fileHref}
                          target="_blank"
                          rel="noreferrer"
                          download={doc.fileName}
                          className="btn btn-outline"
                          style={{ padding: '8px 16px', fontSize: 13 }}
                        >
                          ⬇ {lang === 'am' ? 'አውርድ' : 'Download'}
                        </a>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </section>

      <Modal open={!!previewDoc} onClose={() => setPreviewDoc(null)}>
        {previewDoc && (
          <div>
            <h3 style={{ marginBottom: 12 }}>
              {lang === 'am' ? (previewDoc.title_am || previewDoc.title_en) : previewDoc.title_en}
            </h3>
            {previewDoc.fileType === 'image' ? (
              <img
                src={previewDoc.fileUrl}
                alt={previewDoc.title_en}
                style={{ width: '100%', maxHeight: '70vh', objectFit: 'contain', borderRadius: 10 }}
              />
            ) : (
              <iframe
                src={previewDoc.fileUrl}
                title={previewDoc.title_en}
                style={{ width: '100%', height: '65vh', border: '1px solid var(--border)', borderRadius: 10 }}
              />
            )}
            <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <a href={previewDoc.fileUrl} target="_blank" rel="noreferrer" className="btn btn-primary">
                {lang === 'am' ? 'በአዲስ መስኮት ክፈት' : 'Open in New Tab'}
              </a>
              <button type="button" className="btn btn-outline" onClick={() => setPreviewDoc(null)}>
                {t('contactClose')}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
