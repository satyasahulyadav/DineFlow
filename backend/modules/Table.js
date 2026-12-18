// 1. Import Mongoose
import mongoose from 'mongoose';

// 2. Create Table model and define its schema
const schema = new mongoose.Schema({

    // 3. Store table number
    number: {
        type: Number,
        required: true
    },

    // 4. Store number of seats
    seats: {
        type: Number,
        required: true,
        min: 1
    },

    // 5. Store table status
    status: {
        type: String,
        enum: ['available', 'occupied', 'reserved'],
        default: 'available'
    },

    restaurant: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Restaurant',
        index: true
    }

}, {
    // 6. Automatically generate createdAt and updatedAt
    timestamps: true
});

schema.index({ restaurant: 1, number: 1 }, { unique: true });

export default mongoose.model('Table', schema);