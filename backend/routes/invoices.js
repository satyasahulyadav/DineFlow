import { Router } from 'express';
import mongoose from 'mongoose';
import Invoice from '../modules/Invoice.js';
import Order from '../modules/Order.js';
import { auth, allow, ownerRestaurant } from '../middleware/auth.js';

const r = Router();

r.use(auth);

r.get('/', async (q, s, next) => {
    if (q.user.role === 'restaurant_owner') {
        return ownerRestaurant(q, s, next);
    }
    return next();
}, async (q, s) => {
    if (!['customer', 'restaurant_owner'].includes(q.user.role)) {
        return s.status(403).json({ message: 'Forbidden for this role' });
    }

    try {
        const query = q.user.role === 'restaurant_owner'
            ? { restaurant: q.restaurant._id }
            : { customer: q.user._id };
        return s.json(
            await Invoice.find(query)
                .populate('order', 'createdAt status')
                .sort('-createdAt')
        );
    } catch (error) {
        console.error('Could not load invoices:', error.message);
        return s.status(500).json({ message: 'Could not load invoices.' });
    }
});

r.post('/orders/:orderId', allow('restaurant_owner'), ownerRestaurant, async (q, s) => {
    if (!mongoose.isValidObjectId(q.params.orderId)) {
        return s.status(400).json({ message: 'Order ID is invalid.' });
    }

    try {
        const order = await Order.findOne({
            _id: q.params.orderId,
            restaurant: q.restaurant._id
        }).populate('customer', 'name email');
        if (!order) return s.status(404).json({ message: 'Order not found in your restaurant.' });

        const existingInvoice = await Invoice.findOne({ order: order._id });
        if (existingInvoice) return s.json(existingInvoice);

        const issuedAt = new Date();
        const datePart = issuedAt.toISOString().slice(0, 10).replace(/-/g, '');
        const invoiceNumber = `INV-${String(q.restaurant._id).slice(-6).toUpperCase()}-${datePart}-${String(order._id).slice(-6).toUpperCase()}`;
        const items = order.items.map(item => ({
            name: item.name,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            lineTotal: Number((item.quantity * item.unitPrice).toFixed(2))
        }));
        const invoice = await Invoice.create({
            restaurant: q.restaurant._id,
            order: order._id,
            customer: order.customer._id,
            invoiceNumber,
            restaurantName: q.restaurant.name,
            customerName: order.customer.name,
            items,
            subtotal: order.total,
            taxAmount: 0,
            total: order.total,
            paymentStatus: order.paymentStatus,
            paymentMethod: order.paymentMethod
        });
        return s.status(201).json(invoice);
    } catch (error) {
        if (error.code === 11000) {
            const existingInvoice = await Invoice.findOne({ order: q.params.orderId });
            if (existingInvoice) return s.json(existingInvoice);
        }
        console.error('Could not create invoice:', error.message);
        return s.status(500).json({ message: 'Could not create invoice.' });
    }
});

export default r;
