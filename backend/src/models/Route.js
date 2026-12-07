const mongoose = require('mongoose');

const routeSchema = new mongoose.Schema({
  from: { type: String, required: true, default: 'Hossana' },
  from_am: { type: String, default: 'ሆሳና' },
  to: { type: String, required: true },
  to_am: { type: String, default: '' },
  price: { type: Number, required: true },
  duration: { type: String, required: true },
  distance: { type: String, default: '' },
  frequency: { type: String, required: true },
  frequency_am: { type: String, default: '' },
  description_en: { type: String, default: '' },
  description_am: { type: String, default: '' },
  isPopular: { type: Boolean, default: true },
  image: { type: String, default: '' }
}, { timestamps: true });

module.exports = mongoose.model('Route', routeSchema);
