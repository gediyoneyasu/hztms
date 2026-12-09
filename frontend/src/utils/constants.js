const PRODUCTION_API = 'https://hztms-backend.onrender.com/api';
const LOCAL_API = 'http://localhost:5000/api';

function resolveApiUrl() {
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  const onLocalhost = host === 'localhost' || host === '127.0.0.1';
  const configured = import.meta.env.VITE_API_URL;

  if (onLocalhost) return configured || LOCAL_API;
  if (configured && !String(configured).includes('localhost')) return configured;
  return PRODUCTION_API;
}

export const API_URL = resolveApiUrl();
export const BACKEND_ORIGIN = API_URL.replace(/\/api\/?$/, '');
export const LOGO_URL = 'https://res.cloudinary.com/doynbjtn0/image/upload/v1796675985/4b867ec0-8d99-4ebe-85e9-7406f9a17825.png';
export const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=800&q=80';

export function resolveImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  let url = rawUrl.trim();
  if (!url) return '';
  if (url.startsWith('data:') || url.startsWith('blob:')) return url;

  // Convert Google Drive share links to direct image links
  const driveFileMatch = url.match(/drive\.google\.com\/file\/d\/([^/]+)/i);
  if (driveFileMatch) {
    return `https://drive.google.com/uc?export=view&id=${driveFileMatch[1]}`;
  }
  const driveOpenMatch = url.match(/drive\.google\.com\/open\?id=([^&]+)/i);
  if (driveOpenMatch) {
    return `https://drive.google.com/uc?export=view&id=${driveOpenMatch[1]}`;
  }

  // Relative backend upload paths
  if (url.startsWith('/uploads/') || url.startsWith('/api/uploads/')) {
    return `${BACKEND_ORIGIN}${url}`;
  }

  // Rewrite localhost URLs when viewed from another device / production domain
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  const onLocalhost = host === 'localhost' || host === '127.0.0.1';
  if (!onLocalhost && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(url)) {
    url = url.replace(/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i, BACKEND_ORIGIN);
  }

  // Upgrade http:// to https:// when running on https:// (prevents mixed-content blocking)
  if (typeof window !== 'undefined' && window.location.protocol === 'https:' && url.startsWith('http://')) {
    url = `https://${url.slice(7)}`;
  }

  return url;
}

export const ROUTE_OPTIONS = ['Hossana', 'Addis Ababa', 'Hawassa', 'Wolkite', 'Butajira'];

export function getDashboardPathByRole(role) {
  switch (role) {
    case 'Admin':
      return '/admin';
    case 'Driver':
      return '/driver-dashboard';
    case 'LostFoundOfficer':
      return '/lost-found-dashboard';
    case 'TicketOfficer':
      return '/ticket-officer-dashboard';
    case 'ComplaintOfficer':
      return '/complaint-officer-dashboard';
    default:
      return '/dashboard';
  }
}
