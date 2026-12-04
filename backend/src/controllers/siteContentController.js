const SiteContent = require('../models/SiteContent');
const Booking = require('../models/Booking');
const Schedule = require('../models/Schedule');
const Route = require('../models/Route');
const User = require('../models/User');

const DEFAULT_SLIDES = [
  {
    url: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=1200&q=80',
    caption_en: 'Modern Coach Fleet at Hossana Terminal',
    caption_am: 'በሆሳና ጣቢያ ዘመናዊ አውቶቡሶች'
  },
  {
    url: 'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?auto=format&fit=crop&w=1200&q=80',
    caption_en: 'Safe Intercity Travel Across Ethiopia',
    caption_am: 'በመላው ኢትዮጵያ አስተማማኝ የከተማ ለከተማ ጉዞ'
  },
  {
    url: 'https://images.unsplash.com/photo-1464219789935-c2d9d9aba644?auto=format&fit=crop&w=1200&q=80',
    caption_en: 'Punctual Departures Every Day',
    caption_am: 'በየቀኑ ወቅታዊ የጉዞ መነሻዎች'
  },
  {
    url: 'https://images.unsplash.com/photo-1494515843206-f3117d3f51b7?auto=format&fit=crop&w=1200&q=80',
    caption_en: 'Comfortable Seating & Easy Ticketing',
    caption_am: 'ምቹ መቀመጫ እና ቀላል የቲኬት አገልግሎት'
  }
];

async function ensureSiteContent() {
  let content = await SiteContent.findOne({ key: 'main' });
  if (!content) {
    content = await SiteContent.create({
      key: 'main',
      heroSlides: DEFAULT_SLIDES,
    });
  } else if (!content.heroSlides || content.heroSlides.length === 0) {
    content.heroSlides = DEFAULT_SLIDES;
    await content.save();
  }
  return content;
}

const getSiteContent = async (req, res) => {
  try {
    const content = await ensureSiteContent();

    const [
      confirmedBookings,
      totalBookings,
      schedulesCount,
      routesCount,
      usersCount,
      seatAgg
    ] = await Promise.all([
      Booking.countDocuments({ status: 'Confirmed' }),
      Booking.countDocuments({ status: { $ne: 'Cancelled' } }),
      Schedule.countDocuments(),
      Route.countDocuments(),
      User.countDocuments({ role: 'Passenger' }),
      Booking.aggregate([
        { $match: { status: { $ne: 'Cancelled' } } },
        { $group: { _id: null, totalSeats: { $sum: '$seats' } } }
      ])
    ]);

    const bookedSeats = seatAgg[0]?.totalSeats || 0;

    const stats = {
      tripsCompleted: confirmedBookings + schedulesCount,
      happyPassengers: bookedSeats + usersCount,
      activeRoutes: routesCount,
      activeSchedules: schedulesCount,
      totalBookings,
      registeredUsers: usersCount,
      yearsOfService: content.yearsOfService || 15,
    };

    res.json({ content, stats });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const updateSiteContent = async (req, res) => {
  try {
    let content = await ensureSiteContent();
    const updatable = [
      'heroSlides',
      'heroBadge_en', 'heroBadge_am',
      'heroTitle1_en', 'heroTitle1_am',
      'heroTitle2_en', 'heroTitle2_am',
      'heroTitleHighlight_en', 'heroTitleHighlight_am',
      'heroSub_en', 'heroSub_am',
      'aboutTitle_en', 'aboutTitle_am',
      'aboutSub_en', 'aboutSub_am',
      'aboutBody1_en', 'aboutBody1_am',
      'aboutBody2_en', 'aboutBody2_am',
      'aboutMission_en', 'aboutMission_am',
      'aboutVision_en', 'aboutVision_am',
      'aboutImage',
      'terminalAddress_en', 'terminalAddress_am',
      'terminalPhone', 'terminalEmail',
      'operatingHours_en', 'operatingHours_am',
      'yearsOfService',
      'aboutHighlights'
    ];

    for (const key of updatable) {
      if (req.body[key] !== undefined) {
        content[key] = req.body[key];
      }
    }

    await content.save();
    res.json(content);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

module.exports = { getSiteContent, updateSiteContent, ensureSiteContent };
