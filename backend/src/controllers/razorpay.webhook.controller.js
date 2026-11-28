import crypto from "crypto";
import { Order } from "../models/order.model.js";
import {
    claimPaidOrder,
    fulfillPaidOrder,
} from "../services/orderConfirmation.service.js";

const isValidSignature = (rawBody, signature, secret) => {
    const expected = Buffer.from(
        crypto.createHmac("sha256", secret).update(rawBody).digest("hex")
    );
    const received = Buffer.from(String(signature || ""));
    return (
        expected.length === received.length &&
        crypto.timingSafeEqual(expected, received)
    );
};

// req.body is the raw Buffer: this route must come before express.json()
export const handleRazorpayWebhook = async (req, res) => {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) {
        console.error("RAZORPAY_WEBHOOK_SECRET is not set");
        return res.sendStatus(500);
    }
    if (
        !Buffer.isBuffer(req.body) ||
        !isValidSignature(req.body, req.get("x-razorpay-signature"), secret)
    ) {
        console.warn("Razorpay webhook: invalid signature");
        return res.sendStatus(400);
    }

    try {
        const event = JSON.parse(req.body.toString("utf8"));
        if (!["payment.captured", "order.paid"].includes(event.event)) {
            return res.sendStatus(200);
        }

        const payment = event.payload?.payment?.entity;
        if (payment?.status !== "captured" || !payment.order_id) {
            return res.sendStatus(200);
        }

        const order = await Order.findOne({
            "payment.razorpayOrderId": payment.order_id,
        });
        if (!order) {
            console.warn(
                `Razorpay webhook: no order for ${payment.order_id} (${payment.id})`
            );
            return res.sendStatus(200);
        }

        if (
            payment.currency !== "INR" ||
            Number(payment.amount) !== Math.round(order.totalAmount * 100) ||
            Number(payment.amount_refunded) > 0
        ) {
            console.error(
                `REVIEW ORDER ${order.orderNumber}: payment ${payment.id} has a different amount or currency, or a refund. Not confirmed.`
            );
            return res.sendStatus(200);
        }

        // Safe for repeat deliveries and for the browser verify running too
        const paid = await claimPaidOrder(order._id, { paymentId: payment.id });

        if (!paid) {
            const latest = await Order.findById(order._id);
            if (latest?.payment?.razorpayPaymentId !== payment.id) {
                console.error(
                    `REVIEW ORDER ${order.orderNumber}: captured payment ${payment.id} doesn't match this order's state (${latest?.status})`
                );
            }
            return res.sendStatus(200);
        }

        console.log(`✓ Order ${paid.orderNumber} confirmed by webhook`);
        res.sendStatus(200); // reply quickly, then do the slow work
        await fulfillPaidOrder(paid);
    } catch (error) {
        console.error("handleRazorpayWebhook", error);
        // A non-2xx reply makes Razorpay send the event again
        if (!res.headersSent) res.sendStatus(500);
    }
};
