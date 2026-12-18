import mongoose from 'mongoose';

const itemSchema = new mongoose.Schema({
    menuItem: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'MenuItem',
        required: true
    },
    name: {
        type: String,
        required: true
    },
    quantity: {
        type: Number,
        required: true,
        min: 1,
        max: 5
    },
    unitPrice: {
        type: Number,
        required: true,
        min: 0
    }
}, { _id: false });

const schema = new mongoose.Schema({
    restaurant: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Restaurant',
        index: true
    },
    customer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    items: {
        type: [itemSchema],
        required: true
    },
    total: {
        type: Number,
        required: true,
        min: 0
    },
    deliveryAddress: {
        type: String,
        required: true,
        trim: true,
        minlength: 5,
        maxlength: 300
    },
    currency: {
        type: String,
        required: true,
        default: 'INR'
    },
    razorpayOrderId: {
        type: String,
        required: true,
        unique: true
    },
    razorpayPaymentId: {
        type: String,
        unique: true,
        sparse: true
    },
    status: {
        type: String,
        enum: ['created', 'processing', 'paid'],
        default: 'created'
    },
    resultingOrder: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Order'
    },
    expiresAt: {
        type: Date,
        required: true,
        expires: 0
    }
}, {
    timestamps: true
});

export default mongoose.model('PaymentAttempt', schema);
