
const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
  name: { type: String, required: true },
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  quantity: {
    type: Number,
    required: true,
    min: 1
  },
  size: {
    type: String,
    required: true
  },
  color: {
    type: String,
    required: true
  },
  price: {
    type: Number,
    required: true,
    min: 0
  }
});

const orderSchema = new mongoose.Schema({
  checkoutKey: { type: String },
  subtotal: { type: Number, min: 0, required: true },
  shipping: { type: Number, min: 0, required: true },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  items: {
    type: [orderItemSchema],
    required: true,
    validate: {
      validator: function(items) {
        return items.length > 0;
      },
      message: 'El pedido debe contener al menos un producto'
    }
  },
  total: {
    type: Number,
    required: true,
    min: 0
  },
  status: {
    type: String,
    enum: ['pendiente', 'confirmado', 'enviado', 'entregado'],
    default: 'pendiente'
  },
  shippingAddress: {
    street: String,
    number: String,
    neighborhood: String,
    postalCode: String,
    state: String,
    phone: String
  },
  paymentMethod: {
    type: String,
    enum: ['tarjeta', 'paypal', 'simulado'],
    default: 'simulado'
  }
}, {
  timestamps: true
});

// Partial index permits historic orders without an idempotency key.
orderSchema.index({ userId: 1, checkoutKey: 1 }, {
  unique: true, partialFilterExpression: { checkoutKey: { $type: 'string' } }
});
module.exports = mongoose.model('Order', orderSchema);

