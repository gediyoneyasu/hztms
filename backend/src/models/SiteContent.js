const mongoose = require('mongoose');

const siteContentSchema = new mongoose.Schema({
  key: { type: String, unique: true, default: 'main' },
  heroSlides: [
    {
      url: { type: String, required: true },
      caption_en: { type: String, default: '' },
      caption_am: { type: String, default: '' }
    }
  ],
  heroBadge_en: { type: String, default: 'Reliable Transport' },
  heroBadge_am: { type: String, default: 'አስተማማኝ ትራንስፖርት' },
  heroTitle1_en: { type: String, default: 'Where Journeys' },
  heroTitle1_am: { type: String, default: 'ጉዞዎች የሚገናኙበት' },
  heroTitle2_en: { type: String, default: 'Meet' },
  heroTitle2_am: { type: String, default: 'ቦታ' },
  heroTitleHighlight_en: { type: String, default: 'Precision' },
  heroTitleHighlight_am: { type: String, default: 'ትክክለኛነት' },
  heroSub_en: { type: String, default: 'We turn travel plans into seamless experiences through modern booking.' },
  heroSub_am: { type: String, default: 'የጉዞ እቅዶችን በዘመናዊ ቦታ ማስያዝ ወደ ምቹ ተሞክሮ እንለውጣለን።' },

  // About page content managed by admin
  aboutTitle_en: { type: String, default: 'About HZTMS' },
  aboutTitle_am: { type: String, default: 'ስለ HZTMS' },
  aboutSub_en: { type: String, default: 'Your trusted partner for bus travel in Hadiya Zone.' },
  aboutSub_am: { type: String, default: 'በሀዲያ ዞን ለአውቶቡስ ጉዞ የሚታመን አጋርዎ።' },
  aboutBody1_en: { type: String, default: 'HZTMS (Hadiyaa Zone Transport Management System) is dedicated to modernizing bus travel from Hossana to major cities and towns like Addis Ababa, Hawassa, Shone, Wolkite, and Butajira.' },
  aboutBody1_am: { type: String, default: 'HZTMS (የሀዲያ ዞን ትራንስፖርት አስተዳደር ሲስተም) ከሆሳና ወደ አዲስ አበባ፣ ሀዋሳ፣ ሾኔ፣ ወልቂጤ እና ቡታጅራ የሚደረጉ ጉዞዎችን ዘመናዊ ለማድረግ ቁርጠኛ ነው።' },
  aboutBody2_en: { type: String, default: 'We connect passengers with safe, reliable, and punctual transport services, ensuring a smooth journey from online or walk-in booking to final arrival.' },
  aboutBody2_am: { type: String, default: 'ተሳፋሪዎችን ከኦንላይን ወይም በአካል ቦታ ማስያዝ እስከ መድረሻ ድረስ ለስላሳ ጉዞ ከአስተማማኝ እና ወቅታዊ የትራንስፖርት አገልግሎቶች ጋር እናገናኛለን።' },
  aboutMission_en: { type: String, default: 'To provide safe, transparent, digital-first public transportation scheduling, ticketing, and passenger care across Hadiya Zone.' },
  aboutMission_am: { type: String, default: 'በመላው ሀዲያ ዞን ደህንነቱ የተጠበቀ፣ ግልጽ እና ዘመናዊ የህዝብ ትራንስፖርት መርሃ ግብር፣ ቲኬት አሰጣጥ እና የተሳፋሪ እንክብካቤ መስጠት።' },
  aboutVision_en: { type: String, default: 'To become Ethiopia’s model regional smart bus terminal connecting communities with precision and comfort.' },
  aboutVision_am: { type: String, default: 'ማህበረሰቦችን በትክክለኛነት እና በምቾት የሚያገናኝ የኢትዮጵያ ሞዴል ስማርት የአውቶቡስ ጣቢያ መሆን።' },
  aboutImage: { type: String, default: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=1200&q=80' },
  terminalAddress_en: { type: String, default: 'Hossana Central Bus Station, Hadiya Zone, Ethiopia' },
  terminalAddress_am: { type: String, default: 'ሆሳና ዋና አውቶቡስ ጣቢያ፣ ሀዲያ ዞን፣ ኢትዮጵያ' },
  terminalPhone: { type: String, default: '+251 46 000 0000' },
  terminalEmail: { type: String, default: 'info@hztms.et' },
  operatingHours_en: { type: String, default: 'Daily 05:30 AM – 08:00 PM' },
  operatingHours_am: { type: String, default: 'በየቀኑ ከጠዋቱ 11:30 – ምሽቱ 2:00' },
  yearsOfService: { type: Number, default: 15 },
  aboutHighlights: [
    {
      icon: { type: String, default: '🛡️' },
      title_en: { type: String, default: 'Safe & Regulated Fleet' },
      title_am: { type: String, default: 'ደህንነቱ የተጠበቀ ጉዞ' },
      desc_en: { type: String, default: 'All departures are inspected and dispatched directly from Hossana Central Terminal.' },
      desc_am: { type: String, default: 'ሁሉም ጉዞዎች በሆሳና ዋና ጣቢያ ተፈትሸው እና ተረጋግጠው ይነሳሉ።' }
    },
    {
      icon: { type: String, default: '📱' },
      title_en: { type: String, default: 'Digital & Walk-in Ticketing' },
      title_am: { type: String, default: 'ዲጂታል እና በአካል ቲኬት' },
      desc_en: { type: String, default: 'Book online with QR e-tickets or visit our station counter for instant printed confirmation.' },
      desc_am: { type: String, default: 'በQR ኢ-ቲኬት በኦንላይን ይያዙ ወይም በጣቢያችን በአካል የታተመ ቲኬት ያግኙ።' }
    },
    {
      icon: { type: String, default: '🔍' },
      title_en: { type: String, default: 'Dedicated Passenger Care' },
      title_am: { type: String, default: 'የተሳፋሪ ድጋፍ አገልግሎት' },
      desc_en: { type: String, default: 'Integrated Lost & Found office, complaint tracking, and 24/7 bilingual assistant.' },
      desc_am: { type: String, default: 'የጠፋና የተገኘ እቃ ቢሮ፣ የቅሬታ ክትትል እና የሁለት ቋንቋ ድጋፍ አገልግሎት።' }
    }
  ]
}, { timestamps: true });

module.exports = mongoose.model('SiteContent', siteContentSchema);
