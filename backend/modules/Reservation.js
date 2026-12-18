// 1. Import Mongoose
import mongoose from 'mongoose';

// 2. Create Reservation model and define its schema
export default mongoose.model('Reservation', new mongoose.Schema({

    restaurant: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Restaurant',
        index: true
    },

    // 3. Reference to customer
    customer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },

    // 4. Reference to restaurant table
    table: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Table'
    },

    // 5. Store reservation date and time
    date: {
        type: Date,
        required: true
    },

    durationHours: {
        type: Number,
        min: 0.5,
        max: 12,
        default: 2
    },

    endsAt: Date,

    // 6. Store number of people
    partySize: {
        type: Number,
        required: true,
        min: 1
    },

    // 7. Store reservation status
    status: {
        type: String,
        enum: ['pending', 'confirmed', 'cancelled', 'completed'],
        default: 'pending'
    },

    // 8. Store additional customer notes
    notes: String

}, {
    // 9. Automatically generate createdAt and updatedAt
    timestamps: true
}));
