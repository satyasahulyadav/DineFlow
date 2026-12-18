// 1. Import Mongoose
import mongoose from 'mongoose';

// 2. Create MenuItem model and define its schema
export default mongoose.model('MenuItem', new mongoose.Schema({

    // 3. Menu item name
    name: {
        type: String,
        required: true
    },

    // 4. Menu item description
    description: String,

    // 5. Category reference
    category: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Category'
    },

    restaurant: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Restaurant',
        index: true
    },

    foodType: {
        type: String,
        trim: true
    },

    foodSubcategory: {
        type: String,
        trim: true
    },

    // 6. Menu item price
    price: {
        type: Number,
        required: true,
        min: 0
    },

    // 7. Menu item image URL
    imageUrl: String,

    // 8. Availability status
    available: {
        type: Boolean,
        default: true
    }

// 9. Automatically generate createdAt and updatedAt
}, {
    timestamps: true
}));