/**
 * Confirm an order that Razorpay captured but is still "PENDING_PAYMENT".
 *
 *   Preview (changes nothing):  node scripts/recoverPaidOrder.js PAAN-26-28
 *   Apply:                      node scripts/recoverPaidOrder.js PAAN-26-28 --apply
 *
 * Optional, for steps you've already done by hand:
 *   --skip-stock   --skip-shiprocket   --skip-email (customer and admin)
 * Optional:
 *   --clear-cart   (off by default: the customer's cart may have changed since)
 */
import "dotenv/config"; // must stay first: other modules read env on import
import fs from "fs";
import mongoose from "mongoose";

import { Order } from "../models/order.model.js";
import { User } from "../models/user.model.js";
import { Product } from "../models/product.model.js";
import { Category } from "../models/category.model.js";
import { Cart } from "../models/cart.model.js";
import { Coupon } from "../models/coupon.model.js";
import { CouponUsage } from "../models/couponUsage.model.js";
import { Reward } from "../models/reward.model.js";
import { razorpay } from "../utils/razorpay.js";
import { generateInvoice } from "../utils/invoiceGenerator.js";
import { uploadPdfToCloudinary } from "../utils/cloudinary.js";
import { sendMail } from "../utils/sendMail.js";
import { baseEmailTemplate } from "../utils/emailTemplate.js";
import { notifyAdminsNewOrder } from "../utils/sendAdminOrderNotification.js";
import { createShiprocketOrder } from "../services/shiprocket.service.js";

const args = process.argv.slice(2);
const orderNumber = args.find((a) => !a.startsWith("--"));
const has = (flag) => args.includes(flag);
const APPLY = has("--apply");

const KNOWN_FLAGS = [
    "--apply",
    "--skip-stock",
    "--skip-shiprocket",
    "--skip-email",
    "--clear-cart",
];

class Stop extends Error {}
const failedSteps = [];

// A failed step is reported at the end and doesn't block the others
const step = async (name, fn) => {
    try {
        await fn();
        console.log(`✓ ${name}`);
    } catch (error) {
        failedSteps.push(name);
        console.error(`✗ ${name}:`, error.message || error);
    }
};

// Same rule as checkout: scheduling categories are delivered locally
const needsScheduling = async (productId) => {
    const product = await Product.findById(productId);
    const ids = [product?.category, product?.parentCategory].filter(Boolean);
    for (const id of ids) {
        const category =
            await Category.findById(id).select("requiresScheduling");
        if (category?.requiresScheduling) return true;
    }
    return false;
};

const run = async () => {
    const unknown = args.filter(
        (a) => a.startsWith("--") && !KNOWN_FLAGS.includes(a)
    );
    if (!orderNumber || unknown.length) {
        throw new Stop(
            unknown.length
                ? `Unknown option: ${unknown.join(", ")}`
                : "Usage: node scripts/recoverPaidOrder.js <ORDER_NUMBER> [--apply]"
        );
    }

    // Use the same variable and database name as your server
    const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
    if (!uri) throw new Stop("MONGODB_URI / MONGO_URI is not set");
    await mongoose.connect(
        uri,
        process.env.DB_NAME ? { dbName: process.env.DB_NAME } : {}
    );
    console.log(`Database: ${mongoose.connection.name}`);

    /* ── 1. Load the order ── */
    const order = await Order.findOne({ orderNumber });
    if (!order) {
        throw new Stop(
            `Order ${orderNumber} not found. Check that the database name above is your live one.`
        );
    }
    if (
        order.status !== "PENDING_PAYMENT" ||
        order.payment?.status === "PAID"
    ) {
        throw new Stop(
            `Nothing done: order status is ${order.status}, payment is ${order.payment?.status}.`
        );
    }
    if (order.paymentMethod !== "ONLINE" || !order.payment?.razorpayOrderId) {
        throw new Stop("This is not an online order with a Razorpay order ID.");
    }

    /* ── 2. Verify the payment with Razorpay ── */
    const rzpOrderId = order.payment.razorpayOrderId;
    const { items: payments = [] } =
        await razorpay.orders.fetchPayments(rzpOrderId);
    const captured = payments.filter((p) => p.status === "captured");

    if (captured.length !== 1) {
        throw new Stop(
            `Expected 1 captured payment for ${rzpOrderId}, found ${captured.length}. Check Razorpay.`
        );
    }
    const payment = captured[0];
    const expected = Math.round(order.totalAmount * 100);

    if (Number(payment.amount) !== expected || payment.currency !== "INR") {
        throw new Stop(
            `Amount mismatch: Razorpay ${payment.currency} ${payment.amount / 100}, order INR ${order.totalAmount}.`
        );
    }
    if (Number(payment.amount_refunded) > 0) {
        throw new Stop("This payment has been fully or partly refunded.");
    }

    /* ── 3. Preview ── */
    const user = await User.findById(order.user);

    const items = await Promise.all(
        order.items.map(async (item) => ({
            ...item.toObject(),
            local: await needsScheduling(item.product),
            doc: await Product.findById(item.product),
        }))
    );
    const shippedItems = items.filter((i) => !i.local);
    const fulfillmentType = !shippedItems.length
        ? "LOCAL"
        : shippedItems.length === items.length
          ? "SHIPPED"
          : "MIXED";

    const emailTo = order.shippingAddress?.email || user?.email;
    const redeemPoints = order.rewardRedemption?.redeemedPoints || 0;

    console.log(`
Order       : ${order.orderNumber} (${order.createdAt.toISOString()})
Customer    : ${order.shippingAddress?.fullName}, ${order.shippingAddress?.phone}, ${emailTo}
Razorpay    : ${rzpOrderId} / ${payment.id} captured, INR ${payment.amount / 100}
Fulfilment  : ${fulfillmentType}
Scheduled   : ${order.scheduledDate ? `${order.scheduledDate} ${order.scheduledTime}` : "-"}
Coupon      : ${order.coupon?.code || "-"}
Points used : ${redeemPoints}
Items       :`);
    for (const item of items) {
        const stock = item.variantSetSize
            ? item.doc?.variants.find((v) => v.setSize === item.variantSetSize)
                  ?.stock
            : item.doc?.stock;
        const low = !(stock >= item.quantity) ? "  ⚠ NOT ENOUGH STOCK" : "";
        console.log(
            `  - ${item.name}${item.variantSetSize ? ` (set of ${item.variantSetSize})` : ""} x ${item.quantity} = ₹${item.totalPrice} | stock: ${stock ?? "missing"}${low}`
        );
    }

    // The customer may have ordered again after thinking this one failed
    const others = await Order.find({
        user: order.user,
        _id: { $ne: order._id },
        createdAt: { $gte: order.createdAt },
        status: { $nin: ["PENDING_PAYMENT", "CANCELLED"] },
    }).select("orderNumber totalAmount status");
    if (others.length) {
        console.log(
            `\n⚠ Later orders by this customer: ${others.map((o) => `${o.orderNumber} ₹${o.totalAmount} ${o.status}`).join(", ")}. Check for a duplicate before applying.`
        );
    }

    if (!APPLY) {
        console.log(
            "\nPREVIEW ONLY. Nothing was changed. Add --apply to confirm the order."
        );
        return;
    }

    /* ── 4. Mark paid (only succeeds once) ── */
    const paid = await Order.findOneAndUpdate(
        {
            _id: order._id,
            status: "PENDING_PAYMENT",
            "payment.status": { $ne: "PAID" },
        },
        {
            $set: {
                status: "PAID",
                "payment.status": "PAID",
                "payment.razorpayPaymentId": payment.id,
            },
        },
        { new: true }
    );
    if (!paid) throw new Stop("Order changed while running. Nothing done.");
    console.log("\n✓ Order marked PAID");

    /* ── 5. Reward points ── */
    if (redeemPoints > 0) {
        await step("Reward points deducted", async () => {
            const updated = await User.findOneAndUpdate(
                { _id: paid.user, rewardPoints: { $gte: redeemPoints } },
                {
                    $inc: {
                        rewardPoints: -redeemPoints,
                        totalRewardRedeemed: redeemPoints,
                    },
                },
                { new: true }
            );
            if (!updated) throw new Error("Balance too low, review this order");
            await Reward.create({
                userId: paid.user,
                orderId: paid._id,
                type: "redeemed",
                points: redeemPoints,
                description: `Reward points redeemed on order ${paid.orderNumber}`,
            });
        });
    }

    /* ── 6. Stock ── */
    if (!has("--skip-stock")) {
        await step("Stock decremented", async () => {
            for (const item of items) {
                if (item.variantSetSize) {
                    await Product.updateOne(
                        {
                            _id: item.product,
                            "variants.setSize": item.variantSetSize,
                        },
                        { $inc: { "variants.$.stock": -item.quantity } }
                    );
                } else {
                    await Product.updateOne(
                        { _id: item.product },
                        { $inc: { stock: -item.quantity } }
                    );
                }
            }
        });
    }

    /* ── 7. Coupon usage ── */
    if (paid.coupon?.couponId) {
        await step("Coupon usage recorded", async () => {
            await CouponUsage.findOneAndUpdate(
                { couponId: paid.coupon.couponId, userId: paid.user },
                { $inc: { usedCount: 1 } },
                { upsert: true, new: true, setDefaultsOnInsert: true }
            );
            await Coupon.findByIdAndUpdate(paid.coupon.couponId, {
                $inc: { usedCount: 1 },
            });
        });
    }

    /* ── 8. Invoice ── */
    let invoicePath = null;
    await step("Invoice generated and uploaded", async () => {
        invoicePath = await generateInvoice(paid);
        const upload = await uploadPdfToCloudinary(
            invoicePath,
            paid.orderNumber
        );
        paid.invoiceUrl = upload.secure_url;
        await paid.save();
    });

    /* ── 9. Shiprocket ── */
    if (
        !has("--skip-shiprocket") &&
        fulfillmentType !== "LOCAL" &&
        !paid.shiprocket?.orderId
    ) {
        await step("Shiprocket order created", async () => {
            const payload =
                fulfillmentType === "MIXED"
                    ? {
                          ...paid.toObject(),
                          items: shippedItems.map((i) => ({
                              name: i.name,
                              product: i.product,
                              variantSetSize: i.variantSetSize,
                              quantity: i.quantity,
                              price: i.price,
                              totalPrice: i.totalPrice,
                          })),
                      }
                    : paid;
            const response = await createShiprocketOrder(payload);
            paid.shiprocket = {
                orderId: response.order_id,
                shipmentId: response.shipment_id,
                status: "NEW",
                raw: response,
            };
            await paid.save();
        });
    }

    /* ── 10. Cart (only if asked) ── */
    if (has("--clear-cart")) {
        await step("Cart cleared", () =>
            Cart.findOneAndDelete({ user: paid.user })
        );
    }

    /* ── 11. Emails ── */
    if (!has("--skip-email")) {
        await step("Customer email sent", () =>
            sendMail(
                emailTo,
                "Order Confirmed – Paanshala",
                baseEmailTemplate({
                    title: "Order Confirmed! 🎉",
                    subtitle: `Order #${paid.orderNumber}`,
                    body: `
                        <p style="font-size:16px;color:#333;">Your payment was received and your order is confirmed.</p>
                        <div style="background:#f0f0f0;padding:20px;border-radius:8px;margin:20px 0;">
                            <p style="margin:5px 0;"><strong>Order Total:</strong> ₹${paid.totalAmount}</p>
                            <p style="margin:5px 0;"><strong>Payment Status:</strong> ${paid.payment.status}</p>
                        </div>
                    `,
                }),
                invoicePath
                    ? [
                          {
                              filename: `invoice-${paid.orderNumber}.pdf`,
                              path: invoicePath,
                          },
                      ]
                    : []
            )
        );
        await step("Admin notification sent", () => notifyAdminsNewOrder(paid));
    }

    if (invoicePath && fs.existsSync(invoicePath)) fs.unlinkSync(invoicePath);

    console.log(
        failedSteps.length
            ? `\n⚠ Order is PAID, but these steps failed: ${failedSteps.join(", ")}. Fix them by hand. The script won't run again on this order.`
            : "\nDone. All steps completed."
    );
};

run()
    .catch((error) => {
        console.error(error instanceof Stop ? error.message : error);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
