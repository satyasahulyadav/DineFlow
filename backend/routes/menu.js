// 1. Import Router from Express
import { Router } from 'express';
import mongoose from 'mongoose';

// 2. Import MenuItem model
import MenuItem from '../modules/Menultem.js';

// 3. Import Category model
import Category from '../modules/Category.js';
import Restaurant from '../modules/Restaurant.js';

// 4. Import authentication and authorization middleware
import { auth, allow, ownerRestaurant } from '../middleware/auth.js';

// 5. Create Express router
const r = Router();

// 6. GET ALL CATEGORIES
r.get('/categories', async (_q, s) =>

    // Find all categories and sort them by name
    s.json(await Category.find().sort('name'))

);


// 7. ADD NEW CATEGORY
r.post('/categories', auth, allow('admin'), async (q, s) => {
    try {

        // Create a new category using request body
        s.status(201).json(await Category.create(q.body));

    } catch (e) {

        // Handle errors
        s.status(400).json({ message: e.message });
    }
});

r.patch('/categories/:id', auth, allow('admin'), async (q, s) => {
    try {
        const category = await Category.findByIdAndUpdate(
            q.params.id,
            { name: q.body?.name, description: q.body?.description },
            { new: true, runValidators: true }
        );
        if (!category) return s.status(404).json({ message: 'Category not found.' });
        return s.json(category);
    } catch (e) {
        return s.status(400).json({ message: e.message });
    }
});

r.delete('/categories/:id', auth, allow('admin'), async (q, s) => {
    try {
        const category = await Category.findByIdAndDelete(q.params.id);
        if (!category) return s.status(404).json({ message: 'Category not found.' });
        return s.json({ message: 'Master category deleted.' });
    } catch (e) {
        return s.status(400).json({ message: e.message });
    }
});


// 8. GET ALL AVAILABLE MENU ITEMS
r.get('/', async (q, s) => {
    const restaurantId = String(q.query.restaurantId || '');
    if (!mongoose.isValidObjectId(restaurantId)) return s.json([]);
    try {
        const restaurantIsActive = await Restaurant.exists({ _id: restaurantId, status: 'active' });
        if (!restaurantIsActive) return s.json([]);
        const filter = { restaurant: restaurantId, available: true };
        if (q.query.category) filter.category = q.query.category;
        return s.json(await MenuItem.find(filter).populate('category'));
    } catch (error) {
        console.error('Could not load restaurant menu:', error.message);
        return s.status(500).json({ message: 'Could not load the restaurant menu.' });
    }
});

r.get('/manage', auth, allow('restaurant_owner'), ownerRestaurant, async (q, s) => {
    try {
        return s.json(await MenuItem.find({ restaurant: q.restaurant._id }).populate('category').sort('name'));
    } catch (error) {
        console.error('Could not load restaurant menu:', error.message);
        return s.status(500).json({ message: 'Could not load the restaurant menu.' });
    }
});


// 9. ADD NEW MENU ITEM
r.post('/', auth, allow('restaurant_owner'), ownerRestaurant, async (q, s) => {
    try {

        // Create a new menu item
        const item = await MenuItem.create({
            name: q.body?.name,
            description: q.body?.description,
            category: q.body?.category,
            foodType: q.body?.foodType,
            foodSubcategory: q.body?.foodSubcategory,
            price: q.body?.price,
            imageUrl: q.body?.imageUrl,
            available: q.body?.available,
            restaurant: q.restaurant._id
        });
        await item.populate('category');
        s.status(201).json(item);

    } catch (e) {

        // Handle errors
        s.status(400).json({ message: e.message });
    }
});


// 10. UPDATE MENU ITEM
r.patch('/:id', auth, allow('restaurant_owner'), ownerRestaurant, async (q, s) => {
    try {
        const item = await MenuItem.findByIdAndUpdate(
            { _id: q.params.id, restaurant: q.restaurant._id },
            q.body,
            {
                new: true,
                runValidators: true
            }
        );
        if (!item) return s.status(404).json({ message: 'Menu item not found.' });
        await item.populate('category');
        return s.json(item);

    } catch (e) {

        // Handle errors
        s.status(400).json({ message: e.message });
    }
});


// 11. DELETE MENU ITEM
r.delete('/:id', auth, allow('restaurant_owner'), ownerRestaurant, async (q, s) => {

    // Find menu item by ID and delete it
    const item = await MenuItem.findOneAndDelete({
        _id: q.params.id,
        restaurant: q.restaurant._id
    });
    if (!item) return s.status(404).json({ message: 'Menu item not found.' });

    // Send deletion success message
    return s.json({ message: 'Menu item deleted' });

});


// 12. Export router
export default r;