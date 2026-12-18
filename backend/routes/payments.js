import { Router } from 'express';
import mongoose from 'mongoose';
import Order from '../modules/Order.js';
import PaymentAttempt from '../modules/PaymentAttempt.js';
import { auth, allow, ownerRestaurant } from '../middleware/auth.js';

const r = Router();

r.use(auth);

const verifyOwnerRestaurant = (q, s, next) =>
    q.user.role === 'restaurant_owner'
        ? ownerRestaurant(q, s, next)
        : next();

r.get('/', verifyOwnerRestaurant, async (q, s) => {
    if (!['admin', 'restaurant_owner'].includes(q.user.role)) {
        return s.status(403).json({ message: 'Forbidden for this role' });
    }

    try {
        const restaurantId = q.user.role === 'restaurant_owner'
            ? q.restaurant._id
            : undefined;
        const orderFilter = restaurantId ? { restaurant: restaurantId } : {};
        const attemptFilter = restaurantId ? { restaurant: restaurantId } : {};
        const [orders, attempts] = await Promise.all([
            Order.find(orderFilter)
                .populate('customer', 'name email')
                .select('restaurant customer total paymentStatus paymentMethod status createdAt')
                .sort('-createdAt'),
            PaymentAttempt.find(attemptFilter)
                .select('restaurant customer total currency razorpayOrderId razorpayPaymentId status resultingOrder createdAt')
                .populate('customer', 'name email')
                .sort('-createdAt')
        ]);
        return s.json({ orders, attempts });
    } catch (error) {
        console.error('Could not load payment records:', error.message);
        return s.status(500).json({ message: 'Could not load payment records.' });
    }
});

r.patch('/orders/:orderId', allow('restaurant_owner'), ownerRestaurant, async (q, s) => {
    if (!mongoose.isValidObjectId(q.params.orderId)) {
        return s.status(400).json({ message: 'Order ID is invalid.' });
    }
    const paymentStatus = q.body?.paymentStatus;
    if (!['paid', 'unpaid'].includes(paymentStatus)) {
        return s.status(400).json({ message: 'Payment status must be paid or unpaid.' });
    }

    try {
        const order = await Order.findOne({
            _id: q.params.orderId,
            restaurant: q.restaurant._id
        });
        if (!order) return s.status(404).json({ message: 'Order not found in your restaurant.' });
        if (order.paymentMethod === 'upi' && paymentStatus !== 'paid') {
            return s.status(409).json({ message: 'Online payment status is controlled by payment verification.' });
        }
        order.paymentStatus = paymentStatus;
        await order.save();
        return s.json(order);
    } catch (error) {
        console.error('Could not update payment status:', error.message);
        return s.status(500).json({ message: 'Could not update payment status.' });
    }
});

export default r;
