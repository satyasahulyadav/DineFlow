import { Router } from 'express';
import mongoose from 'mongoose';
import User from '../modules/User.js';
import Order from '../modules/Order.js';
import Category from '../modules/Category.js';
import Restaurant from '../modules/Restaurant.js';
import MenuItem from '../modules/Menultem.js';
import Table from '../modules/Table.js';
import Reservation from '../modules/Reservation.js';
import PaymentAttempt from '../modules/PaymentAttempt.js';
import { auth, allow } from '../middleware/auth.js';

const r = Router();

r.use(auth, allow('admin'));

r.get('/users', async (_q, s) => {
    try {
        const users = await User.find({ role: { $ne: 'admin' } })
            .select('name email role accountStatus restaurantName restaurantId createdAt')
            .sort('-createdAt');
        return s.json(users);
    } catch (error) {
        console.error('Could not load platform users:', error.message);
        return s.status(500).json({ message: 'Could not load platform users.' });
    }
});

r.patch('/users/:id/status', async (q, s) => {
    const { action } = q.body || {};
    if (!['approve-owner', 'reject-owner', 'suspend', 'activate'].includes(action)) {
        return s.status(400).json({ message: 'Choose a valid account action.' });
    }

    if (!mongoose.isValidObjectId(q.params.id)) {
        return s.status(400).json({ message: 'User ID is invalid.' });
    }

    try {
        const user = await User.findById(q.params.id);
        if (!user || user.role === 'admin') {
            return s.status(404).json({ message: 'Platform user not found.' });
        }

        if (action === 'approve-owner' || action === 'reject-owner') {
            if (user.accountStatus !== 'pending' || !user.restaurantName) {
                return s.status(409).json({ message: 'This account has no pending owner application.' });
            }
            if (action === 'approve-owner') {
                const isFirstRestaurant = !(await Restaurant.exists({}));
                const restaurant = await Restaurant.create({
                    name: user.restaurantName,
                    owner: user._id
                });
                const legacyModels = [MenuItem, Table, Reservation, Order, PaymentAttempt];
                try {
                    if (isFirstRestaurant) {
                        const tableIndexes = await Table.collection.indexes();
                        const globalNumberIndex = tableIndexes.find(index =>
                            Object.keys(index.key).length === 1 && index.key.number === 1
                        );
                        if (globalNumberIndex) {
                            await Table.collection.dropIndex(globalNumberIndex.name);
                        }
                        await Table.createIndexes();
                        for (const model of legacyModels) {
                            await model.updateMany(
                                { restaurant: null },
                                { $set: { restaurant: restaurant._id } }
                            );
                        }
                    }
                    user.role = 'restaurant_owner';
                    user.accountStatus = 'active';
                    user.restaurantId = restaurant._id;
                    await user.save();
                } catch (error) {
                    if (isFirstRestaurant) {
                        for (const model of legacyModels) {
                            try {
                                await model.updateMany(
                                    { restaurant: restaurant._id },
                                    { $unset: { restaurant: 1 } }
                                );
                            } catch (rollbackError) {
                                console.error('Could not roll back legacy restaurant assignment:', rollbackError.message);
                            }
                        }
                    }
                    await Restaurant.deleteOne({ _id: restaurant._id });
                    throw error;
                }
            } else {
                user.role = 'customer';
                user.accountStatus = 'active';
                user.restaurantName = undefined;
            }
        } else {
            if (user.accountStatus === 'pending') {
                return s.status(409).json({ message: 'Review the owner application before changing its status.' });
            }
            user.accountStatus = action === 'suspend' ? 'suspended' : 'active';
        }

        await user.save();
        return s.json({
            id: user._id,
            name: user.name,
            email: user.email,
            role: user.role,
            accountStatus: user.accountStatus,
            restaurantName: user.restaurantName || '',
            restaurantId: user.restaurantId || ''
        });
    } catch (error) {
        console.error('Could not update platform account:', error.message);
        return s.status(500).json({ message: 'Could not update this account.' });
    }
});

r.get('/summary', async (_q, s) => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const startOfNextDay = new Date(startOfDay);
    startOfNextDay.setDate(startOfNextDay.getDate() + 1);
    const startOfThirtyDays = new Date(startOfDay);
    startOfThirtyDays.setDate(startOfThirtyDays.getDate() - 29);

    try {
        const [userCounts, categoryCount, sales = {}, monthlySales = {}] = await Promise.all([
            User.aggregate([
                { $match: { role: { $ne: 'admin' } } },
                {
                    $group: {
                        _id: null,
                        customers: { $sum: { $cond: [{ $eq: ['$role', 'customer'] }, 1, 0] } },
                        owners: { $sum: { $cond: [{ $eq: ['$role', 'restaurant_owner'] }, 1, 0] } },
                        pendingOwners: {
                            $sum: {
                                $cond: [
                                    { $and: [{ $eq: ['$accountStatus', 'pending'] }, { $ne: ['$restaurantName', null] }] },
                                    1,
                                    0
                                ]
                            }
                        },
                        suspended: { $sum: { $cond: [{ $eq: ['$accountStatus', 'suspended'] }, 1, 0] } }
                    }
                }
            ]),
            Category.countDocuments(),
            Order.aggregate([
                { $match: { createdAt: { $gte: startOfDay, $lt: startOfNextDay } } },
                {
                    $facet: {
                        orders: [
                            { $match: { status: { $ne: 'cancelled' } } },
                            { $count: 'count' }
                        ],
                        collections: [
                            { $match: { paymentStatus: 'paid' } },
                            { $group: { _id: null, total: { $sum: '$total' } } }
                        ]
                    }
                }
            ]),
            Order.aggregate([
                { $match: { createdAt: { $gte: startOfThirtyDays, $lt: startOfNextDay } } },
                {
                    $facet: {
                        orders: [
                            { $match: { status: { $ne: 'cancelled' } } },
                            { $count: 'count' }
                        ],
                        collections: [
                            { $match: { paymentStatus: 'paid' } },
                            { $group: { _id: null, total: { $sum: '$total' } } }
                        ]
                    }
                }
            ])
        ]);

        return s.json({
            date: startOfDay.toISOString().slice(0, 10),
            customers: userCounts[0]?.customers || 0,
            owners: userCounts[0]?.owners || 0,
            pendingOwners: userCounts[0]?.pendingOwners || 0,
            suspendedAccounts: userCounts[0]?.suspended || 0,
            masterCategories: categoryCount,
            orderCount: sales[0]?.orders?.[0]?.count || 0,
            amountCollected: sales[0]?.collections?.[0]?.total || 0,
            ordersLast30Days: monthlySales[0]?.orders?.[0]?.count || 0,
            amountCollectedLast30Days: monthlySales[0]?.collections?.[0]?.total || 0
        });
    } catch (error) {
        console.error('Could not load platform summary:', error.message);
        return s.status(500).json({ message: 'Could not load platform reports.' });
    }
});

export default r;
