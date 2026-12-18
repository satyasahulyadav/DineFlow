import { Router } from 'express';
import mongoose from 'mongoose';
import Table from '../modules/Table.js';
import { auth, allow, ownerRestaurant } from '../middleware/auth.js';

const r = Router();

r.use(auth, allow('restaurant_owner'), ownerRestaurant);

r.get('/', async (q, s) =>
    s.json(await Table.find({ restaurant: q.restaurant._id }).sort('number'))
);

r.post('/', async (q, s) => {
    try {
        const table = await Table.create({
            number: q.body?.number,
            seats: q.body?.seats,
            status: q.body?.status,
            restaurant: q.restaurant._id
        });
        return s.status(201).json(table);
    } catch (e) {
        return s.status(400).json({ message: e.code === 11000 ? 'That table number is already used in your restaurant.' : e.message });
    }
});

r.patch('/:id', async (q, s) => {
    if (!mongoose.isValidObjectId(q.params.id)) {
        return s.status(400).json({ message: 'Table ID is invalid.' });
    }
    try {
        const table = await Table.findOneAndUpdate(
            { _id: q.params.id, restaurant: q.restaurant._id },
            { number: q.body?.number, seats: q.body?.seats, status: q.body?.status },
            { new: true, runValidators: true }
        );
        if (!table) return s.status(404).json({ message: 'Table not found in your restaurant.' });
        return s.json(table);
    } catch (e) {
        return s.status(400).json({ message: e.code === 11000 ? 'That table number is already used in your restaurant.' : e.message });
    }
});

r.delete('/:id', async (q, s) => {
    if (!mongoose.isValidObjectId(q.params.id)) {
        return s.status(400).json({ message: 'Table ID is invalid.' });
    }
    const table = await Table.findOneAndDelete({
        _id: q.params.id,
        restaurant: q.restaurant._id
    });
    if (!table) return s.status(404).json({ message: 'Table not found in your restaurant.' });
    return s.json({ message: 'Table deleted' });
});

export default r;