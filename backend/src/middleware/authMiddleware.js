const jwt = require('jsonwebtoken');
const User = require('../models/User');

const protect = async (req, res, next) => {
  const authorization = req.headers.authorization || '';
  const [scheme, token] = authorization.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');
    if (!user) return res.status(401).json({ message: 'User account not found' });
    if (user.status === 'Blocked' || user.isBlocked) {
      return res.status(403).json({
        message: user.blockedReason
          ? `Your account has been blocked: ${user.blockedReason}`
          : 'Your account has been blocked by the administrator.',
      });
    }
    if (user.status === 'Suspended') {
      return res.status(403).json({ message: 'Your account has been suspended. Contact administrator.' });
    }
    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired authentication token' });
  }
};

const admin = (req, res, next) => {
  if (req.user?.role !== 'Admin') {
    return res.status(403).json({ message: 'Administrator access required' });
  }
  return next();
};

const authorize = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({ message: `Access denied. Required role: ${roles.join(' or ')}` });
  }
  return next();
};

module.exports = { protect, admin, authorize };
