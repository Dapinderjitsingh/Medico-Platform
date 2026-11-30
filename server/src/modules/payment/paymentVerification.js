import crypto from 'crypto';
import ApiError from '../../utils/ApiError.js';

export const verifyRazorpaySignature = ({ orderId, paymentId, signature, secret }) => {
  if (!/^[a-f\d]{64}$/i.test(signature || '')) {
    throw new ApiError(400, 'Payment verification failed — invalid signature');
  }
  const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest();
  const provided = Buffer.from(signature, 'hex');
  if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
    throw new ApiError(400, 'Payment verification failed — invalid signature');
  }
};

export const isCapturedPaymentForAttempt = (payment, attempt) =>
  payment.order_id === attempt.orderId &&
  payment.status === 'captured' &&
  payment.amount === attempt.amount &&
  payment.currency === attempt.currency;