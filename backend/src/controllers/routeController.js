const Route = require('../models/Route');
const { notifyAllUsers } = require('../services/notificationService');

const getRoutes = async (req, res) => {
  try {
    const { q } = req.query;
    const routes = await Route.find().sort({ createdAt: -1 });
    if (!q) return res.json(routes);

    const term = q.trim().toLowerCase();
    const filtered = routes.filter((r) =>
      [r.from, r.from_am, r.to, r.to_am, r.description_en, r.description_am]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(term))
    );
    res.json(filtered);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

const createRoute = async (req, res) => {
  try {
    const route = await Route.create(req.body);
    await notifyAllUsers({
      type: 'system',
      title_en: `New Route Added: ${route.from || 'Hossana'} → ${route.to}`,
      title_am: `አዲስ መስመር ተጨምሯል፡ ${route.from_am || route.from || 'ሆሳና'} → ${route.to_am || route.to}`,
      message_en: `Fare: ETB ${route.price} · Duration: ${route.duration}${route.distance ? ` · Distance: ${route.distance}` : ''}`,
      message_am: `ታሪፍ፡ ${route.price} ብር · ቆይታ፡ ${route.duration}`,
      status: 'info',
      relatedId: route._id.toString(),
      link: '/routes',
    });
    res.status(201).json(route);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

const updateRoute = async (req, res) => {
  try {
    const updated = await Route.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!updated) return res.status(404).json({ message: 'Route not found' });
    res.json(updated);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

const deleteRoute = async (req, res) => {
  try {
    await Route.findByIdAndDelete(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

module.exports = { getRoutes, createRoute, updateRoute, deleteRoute };
