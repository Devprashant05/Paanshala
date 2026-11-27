import { Cart } from "../models/cart.model.js";
import { Product } from "../models/product.model.js";
import { Coupon } from "../models/coupon.model.js";
import { calculateCartTotals } from "../utils/cartCalculator.js";
import {
    getLinePricing,
    isValidQuantity,
    findPaanVariant,
} from "../utils/pricing.js";

const getPopulatedCart = async (userId) => {
    return Cart.findOne({ user: userId })
        .populate("items.product")
        .populate("coupon");
};

// =============================
// GET CART
// =============================
export const getCart = async (req, res) => {
    const cart = await Cart.findOne({ user: req.user._id })
        .populate("items.product")
        .populate("coupon");

    if (!cart) {
        return res.status(200).json({
            success: true,
            cart: {
                items: [],
                subtotal: 0,
                discount: 0,
                totalAmount: 0,
            },
        });
    }

    res.status(200).json({ success: true, cart });
};

// =============================
// ADD TO CART
// =============================
export const addToCart = async (req, res) => {
    try {
        // Any price sent by the browser is ignored
        const { productId, variantSetSize } = req.body;
        const quantity = Number(req.body.quantity ?? 1);

        if (!isValidQuantity(quantity)) {
            return res.status(400).json({ message: "Invalid quantity" });
        }

        const product = await Product.findById(productId);
        if (!product || !product.isActive) {
            return res.status(404).json({ message: "Product not available" });
        }

        let setSize; // stays undefined for non-paan products
        if (product.isPaan) {
            const variant = findPaanVariant(product, variantSetSize);
            if (!variant) {
                return res.status(400).json({
                    message: "Invalid paan set selected",
                });
            }
            setSize = variant.setSize;
        }

        let cart = await Cart.findOne({ user: req.user._id });

        if (!cart) {
            cart = await Cart.create({
                user: req.user._id,
                items: [],
            });
        }

        // Each paan set size is a separate line
        const existingItem = cart.items.find(
            (item) =>
                item.product.toString() === String(product._id) &&
                (!product.isPaan ||
                    Number(item.variantSetSize) === Number(setSize))
        );

        const newQuantity = (existingItem?.quantity || 0) + quantity;
        const pricing = getLinePricing(product, newQuantity, setSize);

        if (existingItem) {
            existingItem.quantity = newQuantity;
            existingItem.price = pricing.price;
            existingItem.totalPrice = pricing.totalPrice;
        } else {
            cart.items.push({
                product: product._id,
                variantSetSize: setSize,
                quantity: newQuantity,
                ...pricing,
            });
        }

        const totals = calculateCartTotals(cart.items, cart.discount);
        cart.subtotal = totals.subtotal;
        cart.totalAmount = totals.totalAmount;

        await cart.save();

        const populatedCart = await getPopulatedCart(req.user._id);

        res.status(200).json({
            success: true,
            message: "Item added to cart",
            cart: populatedCart,
        });
    } catch (error) {
        console.error("addToCart", error);
        res.status(500).json({
            message: "Error while adding to cart",
        });
    }
};

// =============================
// UPDATE CART ITEM
// =============================
export const updateCartItem = async (req, res) => {
    try {
        const { productId, variantSetSize } = req.body;
        const quantity = Number(req.body.quantity);

        if (!isValidQuantity(quantity)) {
            return res.status(400).json({ message: "Invalid quantity" });
        }

        const cart = await Cart.findOne({ user: req.user._id });
        if (!cart) return res.status(404).json({ message: "Cart not found" });

        const item = cart.items.find(
            (i) =>
                i.product.toString() === productId &&
                (!variantSetSize ||
                    Number(i.variantSetSize) === Number(variantSetSize))
        );

        if (!item) {
            return res.status(404).json({ message: "Item not found" });
        }

        const product = await Product.findById(productId);
        const pricing =
            product && getLinePricing(product, quantity, item.variantSetSize);

        if (!pricing) {
            return res.status(400).json({ message: "Product not available" });
        }

        item.quantity = quantity;
        item.price = pricing.price;
        item.totalPrice = pricing.totalPrice;

        const totals = calculateCartTotals(cart.items, cart.discount);
        cart.subtotal = totals.subtotal;
        cart.totalAmount = totals.totalAmount;

        await cart.save();

        const populatedCart = await getPopulatedCart(req.user._id);

        res.status(200).json({ success: true, cart: populatedCart });
    } catch (error) {
        console.error("updateCartItem", error);
        res.status(500).json({ message: "Error while updating cart" });
    }
};

import { CouponUsage } from "../models/couponUsage.model.js";

// =============================
// APPLY COUPON
// =============================
export const applyCouponToCart = async (req, res) => {
    const { code } = req.body;

    const cart = await Cart.findOne({ user: req.user._id });
    if (!cart) return res.status(404).json({ message: "Cart not found" });

    const coupon = await Coupon.findOne({
        code: code.toUpperCase(),
        isActive: true,
        expiryDate: { $gte: new Date() },
    });

    if (!coupon) {
        return res.status(400).json({ message: "Invalid coupon" });
    }

    let discount = 0;

    if (coupon.discountType === "percentage") {
        discount = (cart.subtotal * coupon.discountValue) / 100;
        if (coupon.maxDiscount) {
            discount = Math.min(discount, coupon.maxDiscount);
        }
    } else {
        discount = coupon.discountValue;
    }

    cart.coupon = coupon._id;
    cart.discount = discount;

    const totals = calculateCartTotals(cart.items, discount);
    cart.totalAmount = totals.totalAmount;

    await cart.save();

    const populatedCart = await getPopulatedCart(req.user._id);

    res.status(200).json({
        success: true,
        message: "Coupon applied",
        cart: populatedCart,
    });
};

// =============================
// REMOVE FROM CART
// =============================
export const removeFromCart = async (req, res) => {
    const { productId, variantSetSize } = req.body;

    const cart = await Cart.findOne({ user: req.user._id });
    if (!cart) return res.status(404).json({ message: "Cart not found" });

    cart.items = cart.items.filter((item) => {
        if (variantSetSize) {
            return !(
                item.product.toString() === productId &&
                item.variantSetSize === variantSetSize
            );
        }
        return item.product.toString() !== productId;
    });

    const totals = calculateCartTotals(cart.items, cart.discount);
    cart.subtotal = totals.subtotal;
    cart.totalAmount = totals.totalAmount;

    await cart.save();
    const populatedCart = await getPopulatedCart(req.user._id);

    res.status(200).json({ success: true, cart: populatedCart });
};

// =============================
// REMOVE COUPON FROM CART
// =============================
export const removeCouponFromCart = async (req, res) => {
    try {
        const userId = req.user._id;

        const cart = await Cart.findOne({ user: userId });

        cart.coupon = null;
        cart.discount = 0;

        const totals = calculateCartTotals(cart.items, 0);
        cart.totalAmount = totals.totalAmount;

        await cart.save();

        const populatedCart = await getPopulatedCart(userId);

        return res.status(200).json({
            success: true,
            message: "Coupon removed successfully",
            cart: populatedCart,
        });
    } catch (error) {
        console.error("removeCouponFromCart", error);
        return res.status(500).json({
            message: "Error while removing coupon",
        });
    }
};

// =============================
// CLEAR CART
// =============================
export const clearCart = async (req, res) => {
    await Cart.findOneAndDelete({ user: req.user._id });

    res.status(200).json({
        success: true,
        message: "Cart cleared",
    });
};

// =============================
// ADMIN: GET ALL USERS WITH CART DETAILS
// =============================
export const getUsersWithCartDetails = async (req, res) => {
    try {
        const carts = await Cart.find({
            "items.0": { $exists: true }, // only carts with items
        })
            .populate("user", "full_name email profile_image")
            .populate({
                path: "items.product",
                select: "name price discountedPrice images category",
            });

        // Format response (clean structure)
        const result = carts.map((cart) => ({
            user: cart.user,
            cartSummary: {
                totalItems: cart.items.length,
                subtotal: cart.subtotal,
                totalAmount: cart.totalAmount,
            },
            products: cart.items.map((item) => ({
                productId: item.product?._id,
                name: item.product?.name,
                image: item.product?.images?.[0],
                price: item.price,
                quantity: item.quantity,
                variantSetSize: item.variantSetSize || null,
                totalPrice: item.totalPrice,
            })),
        }));

        res.status(200).json({
            success: true,
            count: result.length,
            data: result,
        });
    } catch (error) {
        console.error("getUsersWithCartDetails", error);
        res.status(500).json({
            message: "Error fetching users with cart details",
        });
    }
};
