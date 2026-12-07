const User = require('../models/User');
const Booking = require('../models/Booking');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { notifyAdmin } = require('../services/notificationService');

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '30d' });
};

const registerUser = async (req, res) => {
  const { name, email, password } = req.body;
  try {
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required' });
    }
    const normalizedEmail = email.trim().toLowerCase();
    const userExists = await User.findOne({ email: normalizedEmail });
    if (userExists) return res.status(400).json({ message: 'User already exists' });

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const allowedSelfRoles = ['Passenger', 'Driver'];
    const role = allowedSelfRoles.includes(req.body.role) ? req.body.role : 'Passenger';
    const user = await User.create({ name: name.trim(), email: normalizedEmail, password: hashedPassword, role });

    await notifyAdmin({
      type: 'user',
      title_en: `New User Registered: ${user.name}`,
      title_am: `አዲስ ተጠቃሚ ተመዝግቧል፡ ${user.name}`,
      message_en: `${user.name} (${user.email}) registered as ${user.role}.`,
      message_am: `${user.name} (${user.email}) እንደ ${user.role} ተመዝግቧል።`,
      status: 'info',
      relatedId: user._id.toString(),
      adminTab: 'users',
    });

    res.status(201).json({
      _id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      token: generateToken(user._id)
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const loginUser = async (req, res) => {
  const { email, password } = req.body;
  try {
    const normalizedEmail = (email || '').trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    if (user && (await bcrypt.compare(password, user.password))) {
      res.json({
        _id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        token: generateToken(user._id)
      });
    } else {
      res.status(401).json({ message: 'Invalid credentials' });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getUsers = async (req, res) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    const bookingStats = await Booking.aggregate([
      { $group: { _id: { $toLower: '$userEmail' }, count: { $sum: 1 } } }
    ]);
    const countsByEmail = new Map(bookingStats.map((b) => [b._id, b.count]));

    const enriched = users.map((u) => {
      const obj = u.toObject();
      return {
        ...obj,
        bookingsCount: countsByEmail.get((obj.email || '').toLowerCase()) || 0,
      };
    });

    res.json(enriched);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateUserRole = async (req, res) => {
  try {
    const { role } = req.body;
    const validRoles = ['Passenger', 'Driver', 'TicketOfficer', 'LostFoundOfficer', 'Admin'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({ message: 'Invalid role' });
    }
    const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true }).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = { registerUser, loginUser, getUsers, updateUserRole };
