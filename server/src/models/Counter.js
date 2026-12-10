const mongoose = require('mongoose');

const CounterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

const Counter = mongoose.model('Counter', CounterSchema);

async function getNextSequence(name, startAt = 1000) {
  const existing = await Counter.findById(name);
  if (!existing) {
    try {
      const created = await Counter.create({ _id: name, seq: startAt + 1 });
      return created.seq;
    } catch (err) {
      // Handle race condition if another request inserted concurrently
      if (err.code !== 11000) throw err;
    }
  }
  const updated = await Counter.findByIdAndUpdate(
    name,
    { $inc: { seq: 1 } },
    { new: true }
  );
  return updated.seq;
}

module.exports = { Counter, getNextSequence };
