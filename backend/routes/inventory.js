import { Router } from 'express';
import mongoose from 'mongoose';
import InventoryItem from '../modules/InventoryItem.js';
import { auth, allow, ownerRestaurant } from '../middleware/auth.js';

const r = Router();

r.use(auth, allow('restaurant_owner'), ownerRestaurant);

r.get('/', async (q, s) => {
    try {
        return s.json(
            await InventoryItem.find({ restaurant: q.restaurant._id }).sort('name')
        );
    } catch (error) {
        console.error('Could not load restaurant inventory:', error.message);
        return s.status(500).json({ message: 'Could not load restaurant inventory.' });
    }
});

r.post('/', async (q, s) => {
    try {
        const item = await InventoryItem.create({
            name: q.body?.name,
            unit: q.body?.unit,
            quantity: q.body?.quantity,
            lowStockAt: q.body?.lowStockAt,
            unitCost: q.body?.unitCost,
            supplier: q.body?.supplier,
            restaurant: q.restaurant._id
        });
        return s.status(201).json(item);
    } catch (error) {
        return s.status(400).json({ message: error.code === 11000 ? 'An inventory item with that name already exists.' : error.message });
    }
});

r.patch('/:id', async (q, s) => {
    if (!mongoose.isValidObjectId(q.params.id)) {
        return s.status(400).json({ message: 'Inventory item ID is invalid.' });
    }

    try {
        const item = await InventoryItem.findOneAndUpdate(
            { _id: q.params.id, restaurant: q.restaurant._id },
            {
                name: q.body?.name,
                unit: q.body?.unit,
                quantity: q.body?.quantity,
                lowStockAt: q.body?.lowStockAt,
                unitCost: q.body?.unitCost,
                supplier: q.body?.supplier
            },
            { new: true, runValidators: true }
        );
        if (!item) return s.status(404).json({ message: 'Inventory item not found.' });
        return s.json(item);
    } catch (error) {
        return s.status(400).json({ message: error.code === 11000 ? 'An inventory item with that name already exists.' : error.message });
    }
});

r.delete('/:id', async (q, s) => {
    if (!mongoose.isValidObjectId(q.params.id)) {
        return s.status(400).json({ message: 'Inventory item ID is invalid.' });
    }
    try {
        const item = await InventoryItem.findOneAndDelete({
            _id: q.params.id,
            restaurant: q.restaurant._id
        });
        if (!item) return s.status(404).json({ message: 'Inventory item not found.' });
        return s.json({ message: 'Inventory item deleted.' });
    } catch (error) {
        console.error('Could not delete inventory item:', error.message);
        return s.status(500).json({ message: 'Could not delete inventory item.' });
    }
});

export default r;
