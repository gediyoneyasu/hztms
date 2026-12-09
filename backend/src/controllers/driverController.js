const Schedule = require('../models/Schedule');
const Route = require('../models/Route');
const Complaint = require('../models/Complaint');
const LostItem = require('../models/LostItem');
const FoundItem = require('../models/FoundItem');
const Announcement = require('../models/Announcement');

const getDriverDashboard = async (req, res) => {
  try {
    const driver = req.user;
    const [allSchedules, routes, myReports, myLostItems, announcements] = await Promise.all([
      Schedule.find().populate('assignedDriverId', 'name phone licenseNumber email').sort({ createdAt: -1 }),
      Route.find().sort({ createdAt: -1 }),
      Complaint.find({ userEmail: driver.email.toLowerCase() }).sort({ createdAt: -1 }),
      LostItem.find({ userEmail: driver.email.toLowerCase() }).sort({ createdAt: -1 }),
      Announcement.find().sort({ createdAt: -1 }).limit(10),
    ]);

    const assignedTrips = allSchedules.filter((s) => {
      const idMatch = s.assignedDriverId && String(s.assignedDriverId._id || s.assignedDriverId) === String(driver._id);
      const busMatch = driver.assignedBusId && s.busId && s.busId.toLowerCase() === driver.assignedBusId.toLowerCase();
      const routeMatch = driver.assignedRoute && s.to && s.to.toLowerCase().includes(driver.assignedRoute.toLowerCase());
      return idMatch || busMatch || routeMatch;
    });

    const assignedRoutes = driver.assignedRoute
      ? routes.filter((r) => r.to.toLowerCase().includes(driver.assignedRoute.toLowerCase()))
      : [];

    res.json({
      assignedTrips,
      allSchedules,
      assignedRoutes,
      allRoutes: routes,
      myReports,
      myLostItems,
      announcements,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

module.exports = { getDriverDashboard };
