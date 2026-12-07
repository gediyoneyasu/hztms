const Route = require('../models/Route');
const Schedule = require('../models/Schedule');
const Announcement = require('../models/Announcement');
const Booking = require('../models/Booking');
const ScheduleDocument = require('../models/ScheduleDocument');
const FoundItem = require('../models/FoundItem');
const { ensureSiteContent } = require('./siteContentController');

function containsAmharic(text = '') {
  return /[\u1200-\u137F]/.test(text);
}

function matchesAny(text, keywords) {
  return keywords.some((kw) => text.includes(kw));
}

const handleChat = async (req, res) => {
  try {
    const rawMessage = (req.body?.message || '').trim();
    const uiLang = req.body?.lang === 'am' ? 'am' : 'en';
    if (!rawMessage) {
      return res.status(400).json({ message: 'Message is required' });
    }

    const isAm = containsAmharic(rawMessage) || (uiLang === 'am' && !/[a-zA-Z]{3,}/.test(rawMessage));
    const lower = rawMessage.toLowerCase();

    const [routes, schedules, announcements, siteContent, docsCount, foundCount] = await Promise.all([
      Route.find(),
      Schedule.find(),
      Announcement.find().sort({ createdAt: -1 }).limit(3),
      ensureSiteContent(),
      ScheduleDocument.countDocuments(),
      FoundItem.countDocuments({ isPublished: true }),
    ]);

    // 1. Ticket Code Lookup (e.g., HZ-ABC123)
    const ticketMatch = rawMessage.match(/\b(HZ-[A-Z0-9]{4,10})\b/i);
    if (ticketMatch) {
      const code = ticketMatch[1].toUpperCase();
      const booking = await Booking.findOne({ ticketCode: code }).populate('scheduleId');
      if (booking) {
        const routeStr = booking.scheduleId
          ? `${booking.scheduleId.from || 'Hossana'} → ${booking.scheduleId.to} (${booking.scheduleId.departure})`
          : 'N/A';
        const reply = isAm
          ? `🎫 የቲኬት ${booking.ticketCode} ሁኔታ፡ **${booking.status}**\n• ተሳፋሪ፡ ${booking.passengerName}\n• መስመር፡ ${routeStr}\n• መቀመጫዎች፡ ${booking.seatLabels?.length ? booking.seatLabels.join(', ') : booking.seats}\n• ክፍያ፡ ${booking.paymentMethod || 'Telebirr'}`
          : `🎫 Ticket **${booking.ticketCode}** Status: **${booking.status}**\n• Passenger: ${booking.passengerName}\n• Route: ${routeStr}\n• Seats: ${booking.seatLabels?.length ? booking.seatLabels.join(', ') : booking.seats}\n• Payment: ${booking.paymentMethod || 'Telebirr'}`;
        return res.json({ reply, lang: isAm ? 'am' : 'en', intent: 'ticket_status' });
      }
      const notFoundReply = isAm
        ? `❌ ቲኬት ${code} በሲስተሙ ውስጥ አልተገኘም። እባክዎ ኮዱን ደግመው ያረጋግጡ።`
        : `❌ No booking found for ticket code ${code}. Please verify your code and try again.`;
      return res.json({ reply: notFoundReply, lang: isAm ? 'am' : 'en', intent: 'ticket_not_found' });
    }

    // 2. Check if user mentions a specific destination or route in DB
    const matchedRoutes = routes.filter((r) => {
      const candidates = [r.to, r.to_am, r.from, r.from_am].filter(Boolean).map((v) => v.toLowerCase());
      return candidates.some((c) => c.length > 2 && lower.includes(c) && c !== 'hossana' && c !== 'ሆሳና');
    });

    const matchedSchedules = schedules.filter((s) => {
      const candidates = [s.to, s.to_am].filter(Boolean).map((v) => v.toLowerCase());
      return candidates.some((c) => c.length > 2 && lower.includes(c));
    });

    if (matchedRoutes.length > 0 || matchedSchedules.length > 0) {
      const lines = [];
      if (isAm) {
        lines.push('🚌 ስለጠየቁት መስመር ከመረጃ ቋታችን የተገኘ ዝርዝር፦');
        matchedRoutes.forEach((r) => {
          const fromTxt = r.from_am || r.from || 'ሆሳና';
          const toTxt = r.to_am || r.to;
          lines.push(
            `• **${fromTxt} → ${toTxt}**: ታሪፍ **${r.price} ብር** | ቆይታ ${r.duration}${r.distance ? ` | ርቀት ${r.distance}` : ''} | ድግግሞሽ ${r.frequency_am || r.frequency}`
          );
        });
        if (matchedSchedules.length > 0) {
          lines.push('\n📅 የቀጥታ መርሃ ግብሮች፦');
          matchedSchedules.slice(0, 4).forEach((s) => {
            lines.push(`• አውቶቡስ ${s.busId}: መነሻ ${s.departure} - መድረሻ ${s.arrival} | ${s.price} ብር (${s.status})`);
          });
        }
        lines.push('\nለማስያዝ "አሁን ያስይዙ" ወይም የመርሃ ግብሮች ገጽን ይጠቀሙ።');
      } else {
        lines.push('🚌 Here are the live details from our database:');
        matchedRoutes.forEach((r) => {
          lines.push(
            `• **${r.from || 'Hossana'} → ${r.to}**: Tariff **ETB ${r.price}** | Duration: ${r.duration}${r.distance ? ` | Distance: ${r.distance}` : ''} | Frequency: ${r.frequency}`
          );
          if (r.description_en) lines.push(`  _${r.description_en}_`);
        });
        if (matchedSchedules.length > 0) {
          lines.push('\n📅 Upcoming Schedules:');
          matchedSchedules.slice(0, 4).forEach((s) => {
            lines.push(`• Bus ${s.busId} (${s.busType || 'Standard'}): Departs ${s.departure}, Arrives ${s.arrival} — ETB ${s.price} [${s.status}]`);
          });
        }
        lines.push('\nYou can reserve directly on the Booking or Schedules page!');
      }
      return res.json({ reply: lines.join('\n'), lang: isAm ? 'am' : 'en', intent: 'route_detail' });
    }

    // 3. Greeting
    if (matchesAny(lower, ['hello', 'hi', 'hey', 'selam', 'good morning', 'good afternoon', 'ሰላም', 'ሀሎ', 'ታዲያስ', 'እንዴት'])) {
      const reply = isAm
        ? `ሰላም! ወደ HZTMS (ሆሳና አውቶቡስ ጣቢያ) ረዳት እንኳን በደህና መጡ።\nስለ **መስመሮች እና ታሪፍ**፣ **የጉዞ ርቀት**፣ **የመርሃ ግብር ሰዓቶች**፣ **የቦታ ማስያዝ ደረጃዎች**፣ **አገልግሎቶች** ወይም **ስለ ድርጅታችን** መጠየቅ ይችላሉ!`
        : `Hello! Welcome to the HZTMS (Hossana Bus Station) Assistant.\nAsk me about **routes & tariffs**, **trip distances**, **bus schedules**, **booking workflow & payments**, **our services** (Lost & Found, Complaints, Walk-in), or **about our company**!`;
      return res.json({ reply, lang: isAm ? 'am' : 'en', intent: 'greeting' });
    }

    // 4. Booking Workflow / Payment / How to book
    if (matchesAny(lower, [
      'book', 'reserve', 'workflow', 'step', 'how to', 'how it works', 'payment', 'pay', 'telebirr', 'chapa', 'cash', 'ticket',
      'ቦታ', 'ማስያዝ', 'እንዴት', 'ደረጃ', 'ክፍያ', 'ቴሌብር', 'ቻፓ', 'ቲኬት', 'መቀመጫ'
    ])) {
      const reply = isAm
        ? `🎫 **የቦታ ማስያዝ የ5 ደረጃ ሂደት (Booking Workflow)**፦\n1️⃣ **መንገድ ይምረጡ**፡ ከሆሳና ወደሚፈልጉት ከተማ ይምረጡ።\n2️⃣ **መርሃ ግብር ይምረጡ**፡ የሚመችዎትን የመነሻ ሰዓት እና አውቶቡስ ይምረጡ።\n3️⃣ **መቀመጫ እና መረጃ ያረጋግጡ**፡ ከአውቶቡሱ ካርታ ላይ መቀመጫ ይምረጡ እና ስም/ስልክ ያስገቡ።\n4️⃣ **የክፍያ ሂደት**፡ በ**Telebirr**፣ በ**Chapa** ወይም በጥሬ ገንዘብ ይክፈሉ።\n5️⃣ **ቲኬት ያግኙ**፡ የQR ኢ-ቲኬትዎን ወዲያውኑ ያግኙ። አስተዳዳሪው ሲያጸድቀው በማሳወቂያ ገጽዎ ላይ ያዩታል!\n\n🚶 በአካል ጣቢያው መጥተው **Walk-in Counter** ላይ በቲኬት ሰራተኛ እርዳታም ማስያዝ እና የታተመ ወረቀት መውሰድ ይችላሉ።`
        : `🎫 **5-Step Booking Workflow**:\n1️⃣ **Choose Route**: Select your departure and destination city.\n2️⃣ **Select Schedule**: Compare departure times, bus types, and prices.\n3️⃣ **Confirm Seat & Details**: Pick your exact seat(s) on the interactive seat map and enter passenger details.\n4️⃣ **Payment Process**: Pay via **Telebirr**, **Chapa**, or **Cash on Board / Counter**.\n5️⃣ **Get Ticket**: Receive your QR E-ticket immediately (and get notified once Admin confirms it!).\n\n🚶 Prefer in-person help? Visit our **Walk-in Booking Desk** at the station where ticket officers issue printed confirmation papers.`;
      return res.json({ reply, lang: isAm ? 'am' : 'en', intent: 'booking_workflow' });
    }

    // 5. Routes, Prices, Tariffs, Distances
    if (matchesAny(lower, [
      'route', 'price', 'fare', 'tariff', 'cost', 'distance', 'km', 'far', 'how much', 'destination', 'city', 'cities',
      'መስመር', 'መንገድ', 'ዋጋ', 'ታሪፍ', 'ርቀት', 'ኪሎ', 'ስንት', 'ከተማ', 'ክፍያ'
    ])) {
      if (routes.length === 0) {
        const reply = isAm
          ? 'በአሁኑ ጊዜ የተመዘገቡ መስመሮች የሉም። እባክዎ የመንገዶች ገጽን በኋላ ይመልከቱ።'
          : 'No routes are currently listed in the database. Please check back soon.';
        return res.json({ reply, lang: isAm ? 'am' : 'en', intent: 'routes_empty' });
      }
      const list = routes.map((r) => {
        if (isAm) {
          return `• **${r.from_am || r.from || 'ሆሳና'} → ${r.to_am || r.to}**: **${r.price} ብር** | ቆይታ ${r.duration}${r.distance ? ` | ርቀት ${r.distance}` : ''} | ${r.frequency_am || r.frequency}`;
        }
        return `• **${r.from || 'Hossana'} → ${r.to}**: **ETB ${r.price}** | ${r.duration}${r.distance ? ` | ${r.distance}` : ''} | ${r.frequency}`;
      }).join('\n');

      const header = isAm
        ? `🗺️ **ሁሉም መስመሮች፣ ታሪፎች እና ርቀቶች (${routes.length})**፦\n`
        : `🗺️ **All Active Routes, Tariffs & Distances (${routes.length})**:\n`;
      return res.json({ reply: header + list, lang: isAm ? 'am' : 'en', intent: 'routes_list' });
    }

    // 6. Schedules / Departures
    if (matchesAny(lower, [
      'schedule', 'time', 'departure', 'arrival', 'bus', 'when', 'today', 'tomorrow', 'timetable',
      'መርሃ', 'ግብር', 'ሰዓት', 'መነሻ', 'መድረሻ', 'መቼ', 'አውቶቡስ', 'ዛሬ', 'ነገ'
    ])) {
      if (schedules.length === 0) {
        const reply = isAm
          ? 'በአሁኑ ጊዜ የተመዘገቡ መርሃ ግብሮች የሉም።'
          : 'No live schedules are currently posted.';
        return res.json({ reply, lang: isAm ? 'am' : 'en', intent: 'schedules_empty' });
      }
      const list = schedules.slice(0, 8).map((s) => {
        if (isAm) {
          return `• **${s.busId}** (${s.from_am || s.from || 'ሆሳና'} → ${s.to_am || s.to}): መነሻ **${s.departure}** - መድረሻ ${s.arrival} | ${s.price} ብር [${s.status}]`;
        }
        return `• **${s.busId}** (${s.from || 'Hossana'} → ${s.to}): **${s.departure}** – ${s.arrival} | ETB ${s.price} [${s.status}]`;
      }).join('\n');
      const extra = docsCount > 0
        ? (isAm ? `\n\n📄 እንዲሁም ${docsCount} ይፋዊ የመርሃ ግብር ሰነዶች በመርሃ ግብሮች ገጽ ላይ ይገኛሉ።` : `\n\n📄 Plus ${docsCount} official uploaded schedule file(s) on the Schedules page.`)
        : '';
      const header = isAm ? '🕒 **የቅርብ ጊዜ የአውቶቡስ መርሃ ግብሮች**፦\n' : '🕒 **Live Bus Schedules**:\n';
      return res.json({ reply: header + list + extra, lang: isAm ? 'am' : 'en', intent: 'schedules_list' });
    }

    // 7. Services (Lost & Found, Complaints, Walk-in)
    if (matchesAny(lower, [
      'service', 'lost', 'found', 'item', 'bag', 'phone', 'complaint', 'complain', 'problem', 'walk-in', 'walk in', 'counter',
      'አገልግሎት', 'የጠፋ', 'የተገኘ', 'እቃ', 'ቅሬታ', 'ችግር', 'በአካል'
    ])) {
      const reply = isAm
        ? `🛎️ **የHZTMS ዋና አገልግሎቶች**፦\n1. **የመቀመጫ ቦታ ማስያዝ**፡ በኦንላይን ቀድመው መቀመጫ ይያዙ።\n2. **በአካል ቦታ ማስያዝ (Walk-in Desk)**፡ በሆሳና ጣቢያ በቲኬት ሰራተኞች እርዳታ ቲኬት ይቆርጡ እና የታተመ የማረጋገጫ ወረቀት ይውሰዱ።\n3. **የጠፋ እና የተገኘ (Lost & Found)**፡ የጠፋ እቃ ያሳውቁ ወይም በአስተዳዳሪው የተለጠፉ የተገኙ እቃዎችን (${foundCount} በመጠባበቅ ላይ) ይመልከቱ እና ይጠይቁ።\n4. **ቅሬታ ማቅረብ**፡ ስለ ጉዞዎ ቅሬታ ያቅርቡ እና የአስተዳዳሪውን ምላሽ በማሳወቂያ እና በዳሽቦርድ ይከታተሉ።`
        : `🛎️ **HZTMS Passenger Services**:\n1. **Online Seat Reservation**: Book trips, select seats, and receive a QR e-ticket.\n2. **Walk-in Counter Booking**: Physical passengers at the station can book with a ticket servant and print an official confirmation paper.\n3. **Lost & Found** (${foundCount} published found items): Report lost belongings, report found items, or claim items posted by Admin.\n4. **Complaints & Feedback**: Submit complaints with your ticket ID and track Admin responses in your Notifications & Dashboard.`;
      return res.json({ reply, lang: isAm ? 'am' : 'en', intent: 'services' });
    }

    // 8. About Company & Contact
    if (matchesAny(lower, [
      'about', 'company', 'who', 'hztms', 'mission', 'vision', 'contact', 'call', 'phone', 'email', 'address', 'where', 'location', 'hour', 'open',
      'ስለ', 'ድርጅት', 'ተቋም', 'አድራሻ', 'ስልክ', 'ኢሜይል', 'የት', 'ሰዓት', 'ክፍት', 'አግኙን'
    ])) {
      const reply = isAm
        ? `🏢 **${siteContent.aboutTitle_am || 'ስለ HZTMS'}**\n${siteContent.aboutBody1_am || ''}\n\n🎯 **ተልዕኮ**፡ ${siteContent.aboutMission_am || ''}\n📍 **አድራሻ**፡ ${siteContent.terminalAddress_am || 'ሆሳና ዋና አውቶቡስ ጣቢያ'}\n📞 **ስልክ**፡ ${siteContent.terminalPhone}\n✉️ **ኢሜይል**፡ ${siteContent.terminalEmail}\n⏰ **የስራ ሰዓት**፡ ${siteContent.operatingHours_am}`
        : `🏢 **${siteContent.aboutTitle_en || 'About HZTMS'}**\n${siteContent.aboutBody1_en || ''}\n\n🎯 **Mission**: ${siteContent.aboutMission_en || ''}\n📍 **Address**: ${siteContent.terminalAddress_en}\n📞 **Phone**: ${siteContent.terminalPhone}\n✉️ **Email**: ${siteContent.terminalEmail}\n⏰ **Operating Hours**: ${siteContent.operatingHours_en}`;
      return res.json({ reply, lang: isAm ? 'am' : 'en', intent: 'about_company' });
    }

    // 9. Announcements / News
    if (matchesAny(lower, ['announcement', 'news', 'notice', 'update', 'holiday', 'ማስታወቂያ', 'ዜና', 'በዓል', 'አዲስ'])) {
      if (announcements.length === 0) {
        return res.json({
          reply: isAm ? 'በአሁኑ ጊዜ ምንም አዲስ ማስታወቂያ የለም።' : 'There are no recent announcements right now.',
          lang: isAm ? 'am' : 'en',
          intent: 'announcements_empty',
        });
      }
      const list = announcements.map((a) => {
        const title = isAm ? (a.title_am || a.title_en || a.title) : (a.title_en || a.title);
        const body = isAm ? (a.body_am || a.body_en || a.body) : (a.body_en || a.body);
        return `• **${title}** (${a.date})\n  ${body}`;
      }).join('\n\n');
      return res.json({
        reply: (isAm ? '📢 **የቅርብ ጊዜ ማስታወቂያዎች**፦\n' : '📢 **Latest Station Announcements**:\n') + list,
        lang: isAm ? 'am' : 'en',
        intent: 'announcements',
      });
    }

    // 10. Smart Default / Helpful Guide
    const fallback = isAm
      ? `ስለ HZTMS በደስታ ልረዳዎ ዝግጁ ነኝ! እነዚህን መጠየቅ ይችላሉ፦\n• "የአዲስ አበባ ዋጋ እና ርቀት ስንት ነው?"\n• "የዛሬ መርሃ ግብሮች"\n• "እንዴት ቦታ ማስያዝ እችላለሁ?"\n• "ስለ አገልግሎቶች እና የጠፋ እቃ"\n• "ስለ ድርጅቱ እና ስልክ ቁጥር"\nወይም የቲኬት ኮድዎን (ለምሳሌ HZ-XXXXXX) ያስገቡ።`
      : `I'm here to help with live info from HZTMS! Try asking:\n• "What is the price and distance to Addis Ababa?"\n• "Show me all routes and tariffs"\n• "Today's bus schedules"\n• "How does the booking workflow and payment work?"\n• "Tell me about your services and company contact"\n• Or enter a ticket code like HZ-XXXXXX to check its status.`;

    res.json({ reply: fallback, lang: isAm ? 'am' : 'en', intent: 'fallback' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

module.exports = { handleChat };
