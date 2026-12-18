// 1. Import Mongoose
import mongoose from 'mongoose';

// 2. Create order item schema
const line = new mongoose.Schema({

    // 3. Reference to MenuItem
    menuItem: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'MenuItem'
    },

    // 4. Store item name
    name: String,

    // 5. Store item quantity
    quantity: {
        type: Number,
        min: 1,
        max: 5
    },

    // 6. Store price of one item
    unitPrice: {
        type: Number,
        min: 0
    }

}, { _id: false });

// 7. Create and export Order model
export default mongoose.model('Order', new mongoose.Schema({

    restaurant: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Restaurant',
        index: true
    },

    // 8. Reference to customer
    customer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },

    // 9. Reference to restaurant table
    table: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Table'
    },

    deliveryAddress: {
        type: String,
        trim: true,
        maxlength: 300
    },

    // 10. Store multiple order items
    items: [line],

    // 11. Store total order amount
    total: {
        type: Number,
        required: true
    },

    // 12. Store order status
    status: {
        type: String,
        enum: ['pending_confirmation', 'placed', 'accepted', 'preparing', 'ready', 'served', 'delivered', 'cancelled'],
        default: 'placed'
    },

    // 13. Store payment status
    paymentStatus: {
        type: String,
        enum: ['unpaid', 'paid', 'refunded'],
        default: 'unpaid'
    },

    // 14. Store payment method
    paymentMethod: {
        type: String,
        enum: ['cash', 'online', 'upi'],
        default: 'cash'
    },

    razorpayPaymentId: {
        type: String,
        unique: true,
        sparse: true,
        select: false
    }

}, {
    // 15. Automatically generate createdAt and updatedAt
    timestamps: true
}));