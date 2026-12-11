const mongoose = require('mongoose');

const WhatsAppSessionSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true,
    },
    data: {
      type: String,
      required: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('WhatsAppSession', WhatsAppSessionSchema);
