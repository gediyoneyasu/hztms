import { useState, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext.jsx';
import Modal from '../../components/ui/Modal/Modal.jsx';
import { API_URL, resolveImageUrl } from '../../utils/constants.js';
import './Announcements.css';

export default function Announcements() {
  const { lang } = useLanguage();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [zoomImage, setZoomImage] = useState('');

  useEffect(() => {
    fetch(`${API_URL}/announcements`)
      .then((res) => res.json())
      .then((data) => {
        setItems(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="wrap s">
        {lang === 'am' ? 'በመጫን ላይ...' : 'Loading...'}
      </div>
    );
  }

  return (
    <>
      <div className="banner">
        <div className="wrap">
          <h1>{lang === 'am' ? 'የጣቢያ ማስታወቂያዎች' : 'Station Announcements'}</h1>
          <p>
            {lang === 'am'
              ? 'ከሆሳና አውቶቡስ ጣቢያ አስተዳደር የቀጥታ ዝመናዎች።'
              : 'Live updates and visual notices from Hossana Bus Station management.'}
          </p>
        </div>
      </div>

      <section className="s wrap">
        {items.length === 0 ? (
          <p className="muted">{lang === 'am' ? 'እስካሁን ማስታወቂያ የለም።' : 'No announcements yet.'}</p>
        ) : (
          <div className="grid">
            {items.map((a) => {
              const title = lang === 'am' && a.title_am ? a.title_am : a.title_en || a.title;
              const body = lang === 'am' && a.body_am ? a.body_am : a.body_en || a.body;
              return (
                <article key={a._id} className="card lift ann-card">
                  {a.image && (
                    <img
                      className="ann-photo"
                      src={resolveImageUrl(a.image)}
                      alt={title}
                      style={{ cursor: 'pointer' }}
                      onClick={() => setZoomImage(resolveImageUrl(a.image))}
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                    />
                  )}
                  <div className="eyebrow" style={{ marginTop: a.image ? 0 : 20 }}>{a.date}</div>
                  <h3>{title}</h3>
                  <p className="muted">{body}</p>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <Modal open={!!zoomImage} onClose={() => setZoomImage('')}>
        {zoomImage && (
          <img
            src={zoomImage}
            alt="Announcement"
            style={{ width: '100%', maxHeight: '75vh', objectFit: 'contain', borderRadius: 10 }}
          />
        )}
      </Modal>
    </>
  );
}
