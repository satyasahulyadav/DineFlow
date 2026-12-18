import { Router } from 'express';
import Restaurant from '../modules/Restaurant.js';
import { auth, allow, ownerRestaurant } from '../middleware/auth.js';

const r = Router();

r.get('/', async (_q, s) => {
    try {
        return s.json(
            await Restaurant.find({ status: 'active' })
                .select('name')
                .sort('name')
        );
    } catch (error) {
        console.error('Could not load restaurants:', error.message);
        return s.status(500).json({ message: 'Could not load restaurants.' });
    }
});

r.get('/mine', auth, allow('restaurant_owner'), ownerRestaurant, (q, s) =>
    s.json(q.restaurant)
);

r.patch('/mine', auth, allow('restaurant_owner'), ownerRestaurant, async (q, s) => {
    const name = typeof q.body?.name === 'string' ? q.body.name.trim() : '';
    if (!name || name.length > 120) {
        return s.status(400).json({ message: 'Restaurant name must be between 1 and 120 characters.' });
    }

    try {
        q.restaurant.name = name;
        await q.restaurant.save();
        q.user.restaurantName = name;
        await q.user.save();
        return s.json(q.restaurant);
    } catch (error) {
        console.error('Could not update restaurant profile:', error.message);
        return s.status(400).json({ message: 'Could not update restaurant profile.' });
    }
});

export default r;
