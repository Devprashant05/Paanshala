/**
 * The one place where an online order becomes PAID.
 * Used by the logged-in verify, guest verify and Razorpay webhook.
 */
import fs from "fs";
import { Order } from "../models/order.model.js";
import { User } from "../models/user.model.js";
import { Product } from "../models/product.model.js";
import { Category } from "../models/category.model.js";
import { Cart } from "../models/cart.model.js";
import { Coupon } from "../models/coupon.model.js";
import { CouponUsage } from "../models/couponUsage.model.js";
import { Reward } from "../models/reward.model.js";
import { generateInvoice } from "../utils/invoiceGenerator.js";
import { uploadPdfToCloudinary } from "../utils/cloudinary.js";
import { sendMail } from "../utils/sendMail.js";
import { baseEmailTemplate } from "../utils/emailTemplate.js";
import { notifyAdminsNewOrder } from "../utils/sendAdminOrderNotification.js";
import { createShiprocketOrder } from "./shiprocket.service.js";

/**
 * Atomically moves a pending order to PAID.
 * Returns the order only to the ONE caller that wins; everyone else gets null.
 * Only call this after the payment has been verified.
 */
export const claimPaidOrder = (orderId, { paymentId, signature }) =>
    Order.findOneAndUpdate(
        {
            _id: orderId,
            status: "PENDING_PAYMENT",
            "payment.status": { $ne: "PAID" },
        },
        {
            $set: {
                status: "PAID",
                "payment.status": "PAID",
                "payment.razorpayPaymentId": paymentId,
                ...(signature && { "payment.razorpaySignature": signature }),
            },
        },
        { new: true }
    );

const needsScheduling = async (productId) => {
    const product = await Product.findById(productId);
    const ids = [product?.category, product?.parentCategory].filter(Boolean);
    for (const id of ids) {
        const category = await Category.findById(id).select(
            "requiresScheduling"
        );
        if (category?.requiresScheduling) return true;
    }
    return false;
};

// The webhook can't tell whether the cart changed after checkout,
// so clear it only if it still matches what was paid for
const cartKey = (items) =>
    items
        .map(
            (i) =>
                `${i.product?._id || i.product}:${i.variantSetSize || ""}:${i.quantity}`
        )
        .sort()
        .join("|");

/**
 * Everything that happens after payment. Never throws: the money is already
 * taken, so a failed step is logged for review and the rest still run.
 */
export const fulfillPaidOrder = async (order, { emailTo } = {}) => {
    const review = (what, error) =>
        console.error(
            `REVIEW ORDER ${order.orderNumber}: ${what}`,
            error?.message || error || ""
        );
    const step = async (name, fn) => {
        try {
            await fn();
        } catch (error) {
            review(`${name} failed`, error);
        }
    };

    let user = null;
    await step("Loading customer", async () => {
        user = await User.findById(order.user);
    });

    const redeemPoints = order.rewardRedemption?.redeemedPoints || 0;
    if (redeemPoints > 0) {
        await step("Reward points", async () => {
            const updated = await User.findOneAndUpdate(
                { _id: order.user, rewardPoints: { $gte: redeemPoints } },
                {
                    $inc: {
                        rewardPoints: -redeemPoints,
                        totalRewardRedeemed: redeemPoints,
                    },
                },
                { new: true }
            );
            if (!updated) {
                throw new Error(
                    `discount given for ${redeemPoints} points, but the balance was too low`
                );
            }
            await Reward.create({
                userId: order.user,
                orderId: order._id,
                type: "redeemed",
                points: redeemPoints,
                description: `Reward points redeemed on order ${order.orderNumber}`,
            });
        });
    }

    for (const item of order.items) {
        await step(`Stock update for ${item.name}`, async () => {
            const product = await Product.findById(item.product);
            if (!product) throw new Error("product no longer exists");
            const stock = item.variantSetSize
                ? product.variants?.find(
                      (v) => v.setSize === item.variantSetSize
                  )?.stock
                : product.stock;
            if (!(stock >= item.quantity)) {
                review(`not enough stock for ${item.name} (stock ${stock})`);
            }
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
        });
    }

    if (order.coupon?.couponId) {
        await step("Coupon usage", async () => {
            await CouponUsage.findOneAndUpdate(
                { couponId: order.coupon.couponId, userId: order.user },
                { $inc: { usedCount: 1 } },
                { upsert: true, new: true, setDefaultsOnInsert: true }
            );
            await Coupon.findByIdAndUpdate(order.coupon.couponId, {
                $inc: { usedCount: 1 },
            });
        });
    }

    await step("Cart clearing", async () => {
        const cart = await Cart.findOne({ user: order.user });
        if (cart && cartKey(cart.items) === cartKey(order.items)) {
            await Cart.deleteOne({ _id: cart._id });
        }
    });

    let invoicePath = null;
    await step("Invoice", async () => {
        invoicePath = await generateInvoice(order);
        const upload = await uploadPdfToCloudinary(
            invoicePath,
            order.orderNumber
        );
        order.invoiceUrl = upload.secure_url;
        await order.save();
    });

    await step("Shiprocket", async () => {
        const shipped = [];
        for (const item of order.items) {
            if (!(await needsScheduling(item.product))) shipped.push(item);
        }
        if (!shipped.length || order.shiprocket?.orderId) return;

        const payload =
            shipped.length === order.items.length
                ? order
                : {
                      ...order.toObject(),
                      items: shipped.map((i) => ({
                          name: i.name,
                          product: i.product,
                          variantSetSize: i.variantSetSize,
                          quantity: i.quantity,
                          price: i.price,
                          totalPrice: i.totalPrice,
                      })),
                  };
        const response = await createShiprocketOrder(payload);
        order.shiprocket = {
            orderId: response.order_id,
            shipmentId: response.shipment_id,
            status: "NEW",
            raw: response,
        };
        await order.save();
    });

    await step("Customer email", async () => {
        await sendMail(
            emailTo || order.shippingAddress?.email || user?.email,
            "Order Confirmed – Paanshala",
            baseEmailTemplate({
                title: "Order Confirmed! 🎉",
                subtitle: `Order #${order.orderNumber}`,
                body: `
                    <p style="font-size:16px;color:#333;">Thank you for your order! Your purchase has been confirmed.</p>
                    <div style="background:#f0f0f0;padding:20px;border-radius:8px;margin:20px 0;">
                        <p style="margin:5px 0;"><strong>Order Total:</strong> ₹${order.totalAmount}</p>
                        ${order.coupon?.code ? `<p style="margin:5px 0;"><strong>Coupon Applied:</strong> ${order.coupon.code} (–₹${order.coupon.discountAmount})</p>` : ""}
                        <p style="margin:5px 0;"><strong>Payment Status:</strong> ${order.payment.status}</p>
                        <p style="margin:5px 0;"><strong>Order Status:</strong> ${order.status}</p>
                    </div>
                    <p style="font-size:14px;color:#666;">We'll send you another email when your order ships.</p>
                `,
            }),
            invoicePath
                ? [
                      {
                          filename: `invoice-${order.orderNumber}.pdf`,
                          path: invoicePath,
                      },
                  ]
                : []
        );
    });

    await step("Admin notification", () => notifyAdminsNewOrder(order));

    await step("Invoice cleanup", async () => {
        if (invoicePath && fs.existsSync(invoicePath))
            fs.unlinkSync(invoicePath);
    });
};
