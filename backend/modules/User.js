// 1. Import Mongoose
import mongoose from 'mongoose';

// 2. Create User schema
const schema = new mongoose.Schema({

    // 3. Store user name
    name: {
        type: String,
        required: true
    },

    // 4. Store user email
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true
    },

    deliveryAddress: {
        type: String,
        trim: true,
        minlength: 5,
        maxlength: 300
    },

    // 5. Store encrypted password hash
    passwordHash: {
        type: String,
        required: true
    },

    passwordResetTokenHash: {
        type: String,
        select: false
    },

    passwordResetExpires: {
        type: Date,
        select: false
    },

    // 6. Store user role
    role: {
        type: String,
        enum: ['customer', 'restaurant_owner', 'admin'],
        default: 'customer'
    },

    accountStatus: {
        type: String,
        enum: ['pending', 'active', 'suspended'],
        default: 'active'
    },

    restaurantName: {
        type: String,
        trim: true,
        maxlength: 120
    },

    restaurantId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Restaurant',
        index: true
    }

}, {
    // 7. Automatically generate createdAt and updatedAt
    timestamps: true
});

// 8. Create and export User model
export default mongoose.model('User', schema);