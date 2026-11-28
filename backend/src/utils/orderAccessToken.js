import jwt from "jsonwebtoken";

// A separate secret, so this key can never work as a login token
const secret = () => `${process.env.JWT_SECRET}:order-view`;

export const createOrderAccessToken = (orderId) =>
    jwt.sign({ orderId: String(orderId) }, secret(), { expiresIn: "24h" });

export const hasOrderAccess = (token, orderId) => {
    if (!token) return false;
    try {
        return jwt.verify(token, secret()).orderId === String(orderId);
    } catch {
        return false;
    }
};
