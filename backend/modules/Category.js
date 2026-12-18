import mongoose from 'mongoose';

export default mongoose.model('Category', new mongoose.Schema({
    name: {
        type: String,
        required: true,
        unique: true
    },
    description: String
}, {
    timestamps: true
}));