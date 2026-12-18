import mongoose from 'mongoose';

const schema = new mongoose.Schema({
    restaurant: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Restaurant',
        required: true,
        index: true
    },
    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 120
    },
    unit: {
        type: String,
        required: true,
        trim: true,
        maxlength: 24
    },
    quantity: {
        type: Number,
        required: true,
        min: 0,
        default: 0
    },
    lowStockAt: {
        type: Number,
        min: 0,
        default: 0
    },
    unitCost: {
        type: Number,
        min: 0,
        default: 0
    },
    supplier: {
        type: String,
        trim: true,
        maxlength: 120
    }
}, {
    timestamps: true
});

schema.index({ restaurant: 1, name: 1 }, { unique: true });

export default mongoose.model('InventoryItem', schema);
