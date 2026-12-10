import { useState, useRef, useEffect, useCallback } from 'react';
import jsQR from 'jsqr';
import { QRCodeSVG } from 'qrcode.react';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import { API_URL } from '../../../utils/constants.js';
import Modal from '../../../components/ui/Modal/Modal.jsx';

export default function TicketScannerPanel({ token, myScans = [], onScanned }) {
  const { lang } = useLanguage();
  const am = lang === 'am';

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraErr, setCameraErr] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [scanResult, setScanResult] = useState(null);
  const [showGeneratedModal, setShowGeneratedModal] = useState(false);

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const verifyWithBackend = useCallback(async ({ qrData = '', ticketCode = '' }) => {
    setCameraErr('');
    setVerifying(true);
    try {
      const res = await fetch(`${API_URL}/driver/scan-ticket`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ qrData, ticketCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Verification failed');
      setScanResult(data);
      if (onScanned) onScanned();
    } catch (err) {
      setCameraErr(err.message);
    } finally {
      setVerifying(false);
    }
  }, [token, onScanned]);

  const tickScan = useCallback(function scanLoop() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;

    if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imgData.data, imgData.width, imgData.height, { inversionAttempts: 'dontInvert' });
      if (code?.data) {
        stopCamera();
        verifyWithBackend({ qrData: code.data });
        return;
      }
    }
    rafRef.current = requestAnimationFrame(scanLoop);
  }, [stopCamera, verifyWithBackend]);

  const startCamera = async () => {
    setCameraErr('');
    setScanResult(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraErr(
        am
          ? 'ይህ አሳሽ የካሜራ መዳረሻን አይደግፍም። እባክዎ የQR ምስል ይጫኑ ወይም የቲኬት ኮዱን በእጅ ያስገቡ።'
          : 'Camera access is not supported in this browser. Please upload a QR image or enter the Ticket ID manually.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(async () => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          rafRef.current = requestAnimationFrame(tickScan);
        }
      }, 60);
    } catch (err) {
      setCameraErr(
        am
          ? `ካሜራ መክፈት አልተቻለም (${err.message}). እባክዎ ፈቃድ ይስጡ ወይም የቲኬት ምስል ይጫኑ።`
          : `Could not open camera (${err.message}). Please allow camera permission or upload a QR image.`
      );
    }
  };

  const handleQrImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraErr('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current || document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imgData.data, imgData.width, imgData.height);
        if (decoded?.data) {
          verifyWithBackend({ qrData: decoded.data });
        } else {
          setCameraErr(am ? 'በዚህ ምስል ውስጥ QR ኮድ አልተገኘም።' : 'No readable QR code found in the selected image.');
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleManualVerify = (e) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    verifyWithBackend({ ticketCode: manualCode.trim() });
  };

  const statusBannerStyle = (status) => {
    if (status === 'Valid') {
      return { background: '#ecfdf5', color: '#065f46', border: '1px solid #6ee7b7' };
    }
    if (status === 'Already Used') {
      return { background: '#fffbeb', color: '#92400e', border: '1px solid #fcd34d' };
    }
    return { background: '#fef2f2', color: '#991b1b', border: '1px solid #fca5a5' };
  };

  const ticket = scanResult?.ticket;
  const isPaid = ticket?.paymentStatus === 'Paid';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="role-two-col">
        {/* LEFT: CAMERA SCANNER & UPLOAD / MANUAL FALLBACK */}
        <div className="card role-card">
          <h3>📷 {am ? 'የቲኬት QR ኮድ ስካነር' : 'Ticket QR Scanner & Verification'}</h3>
          <p className="muted" style={{ fontSize: 13, marginBottom: 14 }}>
            {am
              ? 'የተሳፋሪውን ኢ-ቲኬት QR ኮድ በካሜራ ይቃኙ፤ ትክክለኛነቱ ከዳታቤዝ ጋር ይረጋገጣል።'
              : 'Open your device camera to scan a passenger QR ticket. Verification is performed directly against MongoDB records.'}
          </p>

          {cameraErr && <div className="booking-error">{cameraErr}</div>}

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
            {!cameraActive ? (
              <button type="button" className="btn btn-primary" onClick={startCamera} disabled={verifying}>
                📷 {am ? 'ካሜራ ክፈት እና ስካን ጀምር' : 'Open Camera & Scan QR'}
              </button>
            ) : (
              <button type="button" className="btn btn-outline" style={{ borderColor: '#dc2626', color: '#b91c1c' }} onClick={stopCamera}>
                ⏹ {am ? 'ካሜራ አቁም' : 'Stop Camera'}
              </button>
            )}
            <label className="btn btn-outline" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              🖼️ {am ? 'የQR ምስል ጫን' : 'Scan QR Image'}
              <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleQrImageUpload} />
            </label>
          </div>

          <div
            style={{
              width: '100%',
              minHeight: cameraActive ? 260 : 120,
              borderRadius: 12,
              background: '#0f172a',
              color: '#94a3b8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              marginBottom: 14,
              position: 'relative',
            }}
          >
            <video
              ref={videoRef}
              playsInline
              muted
              style={{ width: '100%', maxHeight: 320, objectFit: 'cover', display: cameraActive ? 'block' : 'none' }}
            />
            {!cameraActive && (
              <div style={{ textAlign: 'center', padding: 18, fontSize: 13 }}>
                {verifying
                  ? (am ? 'ቲኬቱ ከዳታቤዝ ጋር በመረጋገጥ ላይ...' : 'Verifying ticket against database...')
                  : (am ? 'ካሜራው ዝግጁ ነው — ለመቃኘት "ካሜራ ክፈት"ን ይጫኑ' : 'Camera preview ready — click "Open Camera & Scan QR"')}
              </div>
            )}
            <canvas ref={canvasRef} style={{ display: 'none' }} />
          </div>

          <form onSubmit={handleManualVerify} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              className="field"
              style={{ flex: '1 1 200px' }}
              placeholder={am ? 'ወይም የቲኬት / የግብይት መለያ ያስገቡ (HZ-XXXXXX)' : 'Or enter Ticket / Transaction ID (HZ-XXXXXX)'}
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value.toUpperCase())}
            />
            <button type="submit" className="btn btn-outline" disabled={verifying}>
              {am ? 'አረጋግጥ' : 'Verify Code'}
            </button>
          </form>
        </div>

        {/* RIGHT: VERIFICATION RESULT & 10 REGISTERED TICKET FIELDS */}
        <div className="card role-card">
          <h3>🛡️ {am ? 'የማረጋገጫ ውጤት እና የቲኬት መረጃ' : 'Verification Result & Ticket Details'}</h3>

          {!scanResult ? (
            <p className="muted">
              {am
                ? 'ቲኬት ሲያነቡ ትክክለኛ (Valid)፣ ልክ ያልሆነ (Invalid)፣ ቀድሞ ጥቅም ላይ የዋለ (Already Used) ወይም የተሰረዘ (Cancelled) መሆኑ እዚህ ይታያል።'
                : 'Scan a passenger QR ticket or enter a Ticket ID to verify if it is Valid, Invalid, Already Used, or Cancelled.'}
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ ...statusBannerStyle(scanResult.verificationStatus), padding: '12px 14px', borderRadius: 10 }}>
                <div style={{ fontSize: 18, fontWeight: 800 }}>
                  {scanResult.verificationStatus === 'Valid' && '✅ VALID TICKET'}
                  {scanResult.verificationStatus === 'Invalid' && '❌ INVALID TICKET'}
                  {scanResult.verificationStatus === 'Already Used' && '⚠️ ALREADY USED'}
                  {scanResult.verificationStatus === 'Cancelled' && '🚫 CANCELLED TICKET'}
                </div>
                <div style={{ fontSize: 13.5, marginTop: 4 }}>{scanResult.reason}</div>
              </div>

              {ticket && (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 13.5, lineHeight: 1.55, padding: '10px 12px', borderRadius: 10, background: 'var(--bg-soft, #f8fafc)', border: '1px solid var(--border, #e2e8f0)' }}>
                    <div><b>1. {am ? 'የቲኬት መለያ:' : 'Ticket ID:'}</b> <code>{ticket.ticketCode}</code></div>
                    <div><b>2. {am ? 'የተሳፋሪ ስም:' : 'Passenger Name:'}</b> {ticket.passengerName}</div>
                    <div><b>3. {am ? 'መነሻ ቦታ:' : 'Departure Location:'}</b> {ticket.scheduleId?.from || 'Hossana'}</div>
                    <div><b>4. {am ? 'መድረሻ:' : 'Destination:'}</b> {ticket.scheduleId?.to || '—'}</div>
                    <div><b>5. {am ? 'የጉዞ ቀን:' : 'Travel Date:'}</b> {ticket.travelDate || '—'}</div>
                    <div><b>6. {am ? 'የመነሻ ሰዓት:' : 'Departure Time:'}</b> {ticket.scheduleId?.departure || '—'}</div>
                    <div><b>7. {am ? 'የመቀመጫ ቁጥር:' : 'Seat Number:'}</b> {ticket.seatLabels?.length ? ticket.seatLabels.join(', ') : ticket.seats}</div>
                    <div><b>8. {am ? 'የአውቶቡስ ቁጥር:' : 'Bus Number:'}</b> {ticket.scheduleId?.busId || '—'}</div>
                    <div>
                      <b>9. {am ? 'የክፍያ ሁኔታ:' : 'Payment Status:'}</b>{' '}
                      <span className={`st ${isPaid ? 'Confirmed' : 'Pending'}`}>
                        {isPaid ? 'PAID' : 'UNPAID'}
                      </span>
                    </div>
                    <div><b>10. {am ? 'የተፈጠረበት ቀን እና ሰዓት:' : 'Generated At:'}</b> {new Date(ticket.createdAt).toLocaleString()}</div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setShowGeneratedModal(true)}
                  >
                    🎫 {am ? 'የተዘጋጀውን ቲኬት እይ' : 'View Generated Ticket'}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* RECENT SCANS LOG */}
      <div className="card role-card">
        <h3>📋 {am ? 'የቅርብ ጊዜ የቲኬት ፍተሻዎች' : 'Recent Ticket Scan Log'}</h3>
        {(!myScans || myScans.length === 0) ? (
          <p className="muted">{am ? 'እስካሁን የተቃኘ ቲኬት የለም።' : 'No tickets scanned yet.'}</p>
        ) : (
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>{am ? 'የቲኬት መለያ' : 'Ticket ID'}</th>
                  <th>{am ? 'ድርጊት' : 'Scan Result'}</th>
                  <th>{am ? 'ዝርዝር' : 'Details'}</th>
                  <th>{am ? 'ሁኔታ' : 'Status'}</th>
                  <th>{am ? 'ጊዜ' : 'Scanned At'}</th>
                </tr>
              </thead>
              <tbody>
                {myScans.map((s) => (
                  <tr key={s._id}>
                    <td><b>{s.relatedId || '—'}</b></td>
                    <td>{(am && s.actionTitle_am) ? s.actionTitle_am : s.actionTitle_en}</td>
                    <td><small className="muted">{s.details_en}</small></td>
                    <td>
                      <span className={`st ${s.status === 'Valid' ? 'Confirmed' : s.status === 'Already Used' ? 'Pending' : 'Cancelled'}`}>
                        {s.status}
                      </span>
                    </td>
                    <td><small>{new Date(s.createdAt).toLocaleString()}</small></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* VIEW GENERATED TICKET MODAL (PROMINENT PAID/UNPAID AT TOP + GENERATION DATE & TIME) */}
      <Modal open={showGeneratedModal && !!ticket} onClose={() => setShowGeneratedModal(false)}>
        {ticket && (
          <div>
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 10,
                textAlign: 'center',
                fontWeight: 900,
                fontSize: 18,
                letterSpacing: '0.08em',
                marginBottom: 14,
                background: isPaid ? '#16a34a' : '#dc2626',
                color: '#ffffff',
              }}
            >
              {isPaid ? '✅ PAID' : '⚠️ UNPAID'}
            </div>

            <div style={{ border: '2px dashed var(--border)', borderRadius: 12, padding: 18, marginBottom: 14, lineHeight: 1.7 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                <b style={{ fontSize: 17 }}>HZTMS OFFICIAL E-TICKET</b>
                <code>{ticket.ticketCode}</code>
              </div>
              <div><b>{am ? 'የተፈጠረበት ቀን እና ሰዓት:' : 'Ticket Generated Date & Time:'}</b> {new Date(ticket.createdAt).toLocaleString()}</div>
              <div><b>{am ? 'የግብይት መለያ:' : 'Transaction ID:'}</b> <code>{ticket.transactionId || `TXN-${String(ticket.ticketCode || '').replace(/^HZ-/i, '')}`}</code></div>
              <div><b>{am ? 'ተሳፋሪ:' : 'Passenger Name:'}</b> {ticket.passengerName} ({ticket.phone})</div>
              <div><b>{am ? 'መስመር:' : 'Route:'}</b> {ticket.scheduleId?.from || 'Hossana'} → {ticket.scheduleId?.to || '—'}</div>
              <div><b>{am ? 'አውቶቡስ / መነሻ ሰዓት:' : 'Bus / Departure:'}</b> {ticket.scheduleId?.busId || '—'} · {ticket.scheduleId?.departure || '—'}</div>
              <div><b>{am ? 'የጉዞ ቀን:' : 'Travel Date:'}</b> {ticket.travelDate || '—'}</div>
              <div><b>{am ? 'መቀመጫዎች:' : 'Seat(s):'}</b> {ticket.seatLabels?.length ? ticket.seatLabels.join(', ') : ticket.seats}</div>
              <div><b>{am ? 'ክፍያ:' : 'Payment Method & Amount:'}</b> {ticket.paymentMethod || 'Telebirr'} · <b>ETB {ticket.totalPrice || 0}</b></div>
              <div><b>{am ? 'የቲኬት ሁኔታ:' : 'Booking Status:'}</b> {ticket.status} {ticket.isUsed ? '(USED)' : ''}</div>

              <div style={{ marginTop: 14, display: 'flex', justifyContent: 'center' }}>
                <QRCodeSVG
                  value={`HZTMS|${ticket.ticketCode}|${ticket.transactionId || ''}|${ticket.passengerName}|${ticket.travelDate || ''}`}
                  size={150}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-primary no-print" onClick={() => window.print()}>
                🖨️ {am ? 'አትም' : 'Print Ticket'}
              </button>
              <button type="button" className="btn btn-outline no-print" onClick={() => setShowGeneratedModal(false)}>
                {am ? 'ዝጋ' : 'Close'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
