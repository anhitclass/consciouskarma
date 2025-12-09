// // import 'dotenv/config';
// // import express from 'express';
// // import cors from 'cors';
// // import crypto from 'crypto';
// // import Razorpay from 'razorpay';
// // import axios from 'axios';

// // import { connectMongo } from './lib/mongo.js';
// // import Order from './models/Order.js';
// // import { triggerReportAndEmail } from './lib/aws.js';
// // // import { sendScoreMail } from './lib/sendMail.js';
// // import { sendScoreMail } from './lib/sendScoreMail.js';

// // const app = express();
// // app.use(cors());
// // app.use(express.json({ limit: '1mb' }));

// // await connectMongo();

// // const rp = new Razorpay({
// //   key_id:`rzp_live_RZCPVrVASZ1zBw`,
// //   key_secret:`ru4id2OmNWMU6ZPCB7SOVnjz`,
// // });

// // // Allowlist (comma/space/newline separated in .env)
// // const allowlist = new Set(
// //   (process.env.COUPON_ALLOWLIST || '')
// //     .split(/\s|,|;/)
// //     .map(s => s.trim().toUpperCase())
// //     .filter(Boolean)
// // );
// // const isAllowlisted = (c='') => allowlist.has(String(c).toUpperCase());

// // // Partner redeem
// // async function redeemCoupon(code, mobile){
// //   const url = process.env.CK_COUPON_API_URL;
// //   const key = process.env.CK_COUPON_API_KEY;
// //   if (!url || !key) throw new Error('Coupon API not configured');
// //   const { data } = await axios.post(url, { coupon: code, mobile_number: mobile }, {
// //     headers: { 'Content-Type': 'application/json', 'X-API-Key': key }
// //   });
// //   return data;
// // }

// // // Preview validate (no redemption yet)
// // app.post('/api/coupon/validate', (req,res)=>{
// //   const { code, price } = req.body || {};
// //   const base = Number(price || 0);
// //   if (code && isAllowlisted(code)) {
// //     return res.json({ valid: true, finalAmount: 0, code: String(code).toUpperCase(), allowlisted: true });
// //   }
// //   return res.json({ valid: false, finalAmount: base, message: 'Invalid coupon' });
// // });

// // // Create order (free or paid)
// // app.post('/api/pay/create-order', async (req,res)=>{
// //   try{
// //     const { name, email, phone, coupon, accountChoice, password, price } = req.body || {};
// //     const basePrice = Number(price || 0);
// //     const isFree = coupon && isAllowlisted(coupon);
// //     const amount = isFree ? 0 : basePrice ; // in paise

// //     if (!name || !email || !phone) {
// //       return res.status(400).json({ ok:false, message:'Missing name/email/phone' });
// //     }

// //     const order = await Order.create({
// //       name, email, phone,
// //       amount, currency:'INR',
// //       status: amount === 0 ? 'free' : 'pending',
// //       couponCode: isFree ? String(coupon).toUpperCase() : null,
// //       couponRedeemed: false,
// //       accountChoice: accountChoice || 'guest',
// //     });

// //     if (amount === 0) {
// //       return res.json({ ok:true, orderId: order._id, free:true });
// //     }

// //     const rOrder = await rp.orders.create({ amount, currency:'INR', receipt: String(order._id) });
// //     order.razorpay = { orderId: rOrder.id };
// //     await order.save();

// //     return res.json({ ok:true, orderId: order._id, order: rOrder, keyId: process.env.RAZORPAY_KEY_ID });
// //   }catch(err){
// //     console.error(err);
// //     res.status(500).json({ ok:false, message:'Server error' });
// //   }
// // });

// // // Verify payment (Razorpay)
// // app.post('/api/pay/verify', async (req,res)=>{
// //   try{
// //     const { razorpay_order_id, razorpay_payment_id, razorpay_signature, orderId } = req.body || {};
// //     const order = await Order.findById(orderId);
// //     if (!order) return res.status(404).json({ ok:false, message:'Order not found' });

// //     const payload = `${razorpay_order_id}|${razorpay_payment_id}`;
// //     const expected = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET).update(payload).digest('hex');
// //     if (expected !== razorpay_signature) return res.status(400).json({ ok:false, message:'Invalid signature' });

// //     order.status = 'paid';
// //     order.razorpay = { ...(order.razorpay || {}), paymentId: razorpay_payment_id, signature: razorpay_signature };
// //     await order.save();

// //     res.json({ ok:true });
// //   }catch(err){
// //     console.error(err);
// //     res.status(500).json({ ok:false, message:'Server error' });
// //   }
// // });

// // // Start report: redeem coupon → trigger Lambda (Lambda calls Score API) → email
// // app.post('/api/report/start', async (req,res)=>{
// //   try{
// //     const { orderId } = req.body || {};
// //     const order = await Order.findById(orderId);
// //     if (!order) return res.status(404).json({ ok:false, message:'Order not found' });
// //     if (!(order.status === 'paid' || order.status === 'free')) return res.status(400).json({ ok:false, message:'Order not ready' });

// //     // redeem once per order
// //     if (order.couponCode && !order.couponRedeemed) {
// //       try{
// //         const resp = await redeemCoupon(order.couponCode, order.phone);
// //         order.couponRedeemed = true;
// //         order.couponRedeemResponse = resp; // optional: store raw
// //       }catch(e){
// //         console.error('Coupon redeem failed:', e?.response?.data || e.message);
// //         // proceed or block; choose policy. Proceeding for now.
// //       }
// //     }

// //     order.status = 'processing';
// //     await order.save();

// //     const { pdfKey, pdfUrl } = await triggerReportAndEmail({
// //       _id: order._id,
// //       name: order.name,
// //       email: order.email,
// //       phone: order.phone,
// //     });

// //     order.status = 'emailed';
// //     order.pdfKey = pdfKey; order.pdfUrl = pdfUrl;
// //     await order.save();

// //     res.json({ ok:true, pdfUrl });
// //   }catch(err){
// //     console.error(err);
// //     res.status(500).json({ ok:false, message:'Failed to start report' });
// //   }
// // });

// // app.post('/api/mail/score', async (req, res) => {
// //   try {
// //     const { email, scoreData } = req.body;
// //     await sendScoreMail(email, scoreData);
// //     res.json({ ok: true });
// //   } catch (err) {
// //     console.error('Mail error:', err);
// //     res.status(500).json({ ok: false, message: 'Mail send failed' });
// //   }
// // });

// // app.get('/api/health', (_req,res)=> res.json({ ok:true }));

// // const port = process.env.PORT || 4000;
// // app.listen(port, ()=> console.log('Server listening on', port));

// import 'dotenv/config';
// import express from 'express';
// import cors from 'cors';
// import crypto from 'crypto';
// import Razorpay from 'razorpay';
// import axios from 'axios';
// import twilio from 'twilio';
// import nodemailer from 'nodemailer';

// import { connectMongo } from './lib/mongo.js';
// import Order from './models/Order.js';
// import { triggerReportAndEmail } from './lib/aws.js';
// import { sendScoreMail } from './lib/sendScoreMail.js';

// const app = express();
// app.use(cors());
// app.use(express.json({ limit: '1mb' }));

// await connectMongo();

// /* ---------- Razorpay ---------- */

// const rp = new Razorpay({
//   key_id: process.env.RAZORPAY_KEY_ID,
//   key_secret: process.env.RAZORPAY_KEY_SECRET,
// });

// /* ---------- Twilio Verify ---------- */

// const twilioClient = twilio(
//   process.env.TWILIO_ACCOUNT_SID,
//   process.env.TWILIO_AUTH_TOKEN
// );
// const twilioVerifySid = process.env.TWILIO_VERIFY_SERVICE_SID;

// /* ---------- Nodemailer (admin + user mails) ---------- */

// const transporter = nodemailer.createTransport({
//   host: process.env.SMTP_HOST,
//   port: Number(process.env.SMTP_PORT || 587),
//   secure: !!Number(process.env.SMTP_SECURE || 0),
//   auth: {
//     user: process.env.SMTP_USER,
//     pass: process.env.SMTP_PASS,
//   },
// });

// async function sendEmail({ to, subject, html }) {
//   if (!to) return;
//   await transporter.sendMail({
//     from:
//       process.env.MAIL_FROM ||
//       '"Conscious Karma" <no-reply@consciouskarma.co>',
//     to,
//     subject,
//     html,
//   });
// }

// /* ---------- Coupon allowlist ---------- */

// const allowlist = new Set(
//   (process.env.COUPON_ALLOWLIST || '')
//     .split(/\s|,|;/)
//     .map((s) => s.trim().toUpperCase())
//     .filter(Boolean)
// );
// const isAllowlisted = (c = '') =>
//   allowlist.has(String(c).toUpperCase());

// /* ---------- Partner redeem ---------- */

// async function redeemCoupon(code, mobile) {
//   const url = process.env.CK_COUPON_API_URL;
//   const key = process.env.CK_COUPON_API_KEY;
//   if (!url || !key)
//     throw new Error('Coupon API not configured');

//   const { data } = await axios.post(
//     url,
//     { coupon: code, mobile_number: mobile },
//     {
//       headers: {
//         'Content-Type': 'application/json',
//         'X-API-Key': key,
//       },
//     }
//   );
//   return data;
// }

// /* ---------- Coupon preview validate ---------- */

// app.post('/api/coupon/validate', (req, res) => {
//   const { code, price } = req.body || {};
//   const base = Number(price || 0);

//   if (code && isAllowlisted(code)) {
//     return res.json({
//       valid: true,
//       finalAmount: 0,
//       code: String(code).toUpperCase(),
//       allowlisted: true,
//     });
//   }

//   return res.json({
//     valid: false,
//     finalAmount: base,
//     message: 'Invalid coupon',
//   });
// });

// /* ---------- Twilio: send OTP ---------- */

// app.post('/api/send-otp', async (req, res) => {
//   try {
//     const { number } = req.body || {};
//     if (!number) {
//       return res
//         .status(400)
//         .json({ ok: false, message: 'Number required' });
//     }

//     await twilioClient.verify.v2
//       .services(twilioVerifySid)
//       .verifications.create({
//         to: number,
//         channel: 'sms',
//       });

//     res.json({ ok: true });
//   } catch (err) {
//     console.error('send-otp error:', err?.message || err);
//     res
//       .status(500)
//       .json({ ok: false, message: 'Failed to send OTP' });
//   }
// });

// /* ---------- Twilio: verify OTP ---------- */

// app.post('/api/verify-otp', async (req, res) => {
//   try {
//     const { number, code } = req.body || {};
//     if (!number || !code) {
//       return res.status(400).json({
//         ok: false,
//         message: 'Number and code required',
//       });
//     }

//     const check = await twilioClient.verify.v2
//       .services(twilioVerifySid)
//       .verificationChecks.create({
//         to: number,
//         code,
//       });

//     const verified = check.status === 'approved';
//     res.json({ ok: true, verified });
//   } catch (err) {
//     console.error(
//       'verify-otp error:',
//       err?.response?.data || err.message || err
//     );
//     res.status(500).json({
//       ok: false,
//       verified: false,
//       message: 'Failed to verify OTP',
//     });
//   }
// });

// /* ---------- Create order AFTER OTP verified ---------- */
// /* Frontend sends full form + price once all OTPs are verified */

// app.post('/api/pay/create-order', async (req, res) => {
//   try {
//     const {
//       general,
//       primary,
//       parallels,
//       previousNumbers,
//       coupon,
//       accountChoice,
//       price, // in INR, from your totalPrice
//     } = req.body || {};

//     if (!general?.name || !general?.email || !primary?.number) {
//       return res
//         .status(400)
//         .json({ ok: false, message: 'Missing required fields' });
//     }

//     const basePrice = Number(price || 0); // in INR
//     const allowlisted = coupon && isAllowlisted(coupon);
//     const amount = allowlisted ? 0 : basePrice * 100; // Razorpay paise

//     const primaryFull = `${primary.isd || ''}${primary.number}`;

//     const order = await Order.create({
//       name: general.name,
//       email: general.email,
//       phone: primaryFull,
//       amount,
//       currency: 'INR',
//       status: amount === 0 ? 'free' : 'pending',
//       couponCode: allowlisted
//         ? String(coupon).toUpperCase()
//         : null,
//       couponRedeemed: false,
//       accountChoice: accountChoice || 'guest',
//       otpVerified: true, // all OTPs were verified on UI
//       formData: {
//         general,
//         primary,
//         parallels,
//         previousNumbers,
//         totalPrice: basePrice,
//       },
//     });

//     if (amount === 0) {
//       // free order; no Razorpay checkout
//       return res.json({
//         ok: true,
//         free: true,
//         orderId: order._id,
//         amount,
//       });
//     }

//     const rOrder = await rp.orders.create({
//       amount,
//       currency: 'INR',
//       receipt: String(order._id),
//     });

//     order.razorpay = { orderId: rOrder.id };
//     await order.save();

//     return res.json({
//       ok: true,
//       free: false,
//       orderId: order._id,
//       order: rOrder,
//       keyId: process.env.RAZORPAY_KEY_ID,
//     });
//   } catch (err) {
//     console.error(err);
//     res
//       .status(500)
//       .json({ ok: false, message: 'Server error' });
//   }
// });

// /* ---------- Verify Razorpay payment ---------- */

// app.post('/api/pay/verify', async (req, res) => {
//   try {
//     const {
//       razorpay_order_id,
//       razorpay_payment_id,
//       razorpay_signature,
//       orderId,
//     } = req.body || {};

//     const order = await Order.findById(orderId);
//     if (!order)
//       return res
//         .status(404)
//         .json({ ok: false, message: 'Order not found' });

//     const payload = `${razorpay_order_id}|${razorpay_payment_id}`;
//     const expected = crypto
//       .createHmac(
//         'sha256',
//         process.env.RAZORPAY_KEY_SECRET
//       )
//       .update(payload)
//       .digest('hex');

//     if (expected !== razorpay_signature) {
//       return res
//         .status(400)
//         .json({ ok: false, message: 'Invalid signature' });
//     }

//     order.status = 'paid';
//     order.razorpay = {
//       ...(order.razorpay || {}),
//       paymentId: razorpay_payment_id,
//       signature: razorpay_signature,
//     };
//     await order.save();

//     res.json({ ok: true });
//   } catch (err) {
//     console.error(err);
//     res
//       .status(500)
//       .json({ ok: false, message: 'Server error' });
//   }
// });

// /* ---------- Final submit AFTER payment verified ---------- */
// /* Frontend calls this with orderId once /api/pay/verify is ok */

// app.post('/api/report/submit', async (req, res) => {
//   try {
//     const { orderId } = req.body || {};
//     const order = await Order.findById(orderId);
//     if (!order)
//       return res
//         .status(404)
//         .json({ ok: false, message: 'Order not found' });

//     if (!(order.status === 'paid' || order.status === 'free')) {
//       return res.status(400).json({
//         ok: false,
//         message: 'Payment not completed',
//       });
//     }

//     const fd = order.formData || {};
//     const general = fd.general || {};
//     const primary = fd.primary || {};
//     const parallels = fd.parallels || [];
//     const previousNumbers = fd.previousNumbers || [];
//     const totalPrice = fd.totalPrice || order.amount / 100;

//     const primaryFull = primary
//       ? `${primary.isd || ''}${primary.number || ''}`
//       : order.phone;

//     /* ----- Email to Admin ----- */
//     const adminHtml = `
//       <h2>New Personalized Report Request (Paid)</h2>
//       <p><strong>Name:</strong> ${general.name}</p>
//       <p><strong>Email:</strong> ${general.email}</p>
//       <p><strong>Primary Mobile:</strong> ${primaryFull}</p>
//       <p><strong>Total Price:</strong> ₹${totalPrice}</p>
//       <p><strong>Order ID:</strong> ${order._id}</p>

//       <h3>Full Form Data</h3>
//       <pre>${JSON.stringify(fd, null, 2)}</pre>
//     `;

//     await sendEmail({
//       to: 'fan818199@gmail.com',
//       subject:
//         'New Conscious Karma Report Request (Payment Successful)',
//       html: adminHtml,
//     });

//     /* ----- Email to User ----- */
//     const userHtml = `
//       <p>Hi ${general.name || ''},</p>
//       <p>Thank you for choosing <strong>Conscious Karma</strong>.</p>
//       <p>Your numbers are verified and payment is successful.</p>
//       <p><strong>Your personalized report will be delivered within 3–5 days</strong> to:
//          <strong>${general.email}</strong>.</p>
//       <p>Primary number recorded: <strong>${primaryFull}</strong></p>
//       <p>Regards,<br/>Conscious Karma Team</p>
//     `;

//     await sendEmail({
//       to: general.email,
//       subject:
//         'Your Conscious Karma report is in progress',
//       html: userHtml,
//     });

//     order.status = 'submitted';
//     await order.save();

//     res.json({ ok: true });
//   } catch (err) {
//     console.error('report/submit error:', err);
//     res.status(500).json({
//       ok: false,
//       message: 'Failed to finalize report',
//     });
//   }
// });

// /* ---------- Optional: existing async pipeline (if you still want it) ---------- */
// /* You can keep /api/report/start calling triggerReportAndEmail separately if needed */

// app.post('/api/mail/score', async (req, res) => {
//   try {
//     const { email, scoreData } = req.body;
//     await sendScoreMail(email, scoreData);
//     res.json({ ok: true });
//   } catch (err) {
//     console.error('Mail error:', err);
//     res.status(500).json({
//       ok: false,
//       message: 'Mail send failed',
//     });
//   }
// });

// app.get('/api/health', (_req, res) =>
//   res.json({ ok: true })
// );

// const port = process.env.PORT || 4000;
// app.listen(port, () =>
//   console.log('Server listening on', port)
// );

import "dotenv/config";
import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import crypto from "crypto";
import Razorpay from "razorpay";


import nodemailer from "nodemailer";
import bcrypt from "bcrypt";

import { connectMongo } from "./lib/mongo.js";
import Order from "./models/Order.js";
import User from "./models/User.js";
import Consultation from "./models/Consultation.js";
import { triggerReportAndEmail } from "./lib/aws.js";
import { sendScoreMail } from "./lib/sendScoreMail.js";
import { sendOrderEmails } from "./lib/sendOrderEmails.js";
import { sendConsultationEmails } from "./lib/sendConsultationEmails.js";
import axios from "axios";
const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: !!Number(process.env.SMTP_SECURE || 0),
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});
await connectMongo();

dotenv.config();

// Register the consultation booking endpoint on the main app instance
app.post("/api/consultation/book", async (req, res) => {
  try {
    console.log("--- Consultation formData received ---");
    console.log(JSON.stringify(req.body, null, 2));
    if (req.body && typeof req.body === "object") {
      console.log("Top-level keys:", Object.keys(req.body));
    }
    const consultation = new Consultation({
      formData: req.body.formData,
      planName: req.body.planName,
      price: req.body.price,
    });
    await consultation.save();
    // Send emails to user and admin
    try {
      await sendConsultationEmails({
        formData: req.body.formData,
        docId: consultation._id,
      });
    } catch (mailErr) {
      console.error("Consultation email error:", mailErr);
    }
    res.json({
      ok: true,
      message: "Consultation booked",
      id: consultation._id,
    });
  } catch (err) {
    console.error("Consultation booking error:", err);
    res.status(500).json({ ok: false, message: "Failed to book consultation" });
  }
});
async function sendSignupEmails({ email }) {
  const userHtml = `
    <p>Hi,</p>
    <p>Your account has been created successfully at <strong>Conscious Karma</strong>.</p>
    <p>You may now log in using your email.</p>
    <br/>
    <p>Regards,<br/>Conscious Karma Team</p>
  `;

  const adminHtml = `
    <h2>New User Signup</h2>
    <p><strong>Email:</strong> ${email}</p>
    <p>A new user has registered on the platform.</p>
  `;

  await sendEmail({
    to: email,
    subject: "Welcome to Conscious Karma",
    html: userHtml,
  });

  await sendEmail({
    to: "fan818199@gmail.com", // admin email
    subject: "New User Registration",
    html: adminHtml,
  });
}

app.post("/api/auth/register", async (req, res) => {
  try {
    console.log("Received tu call registration request:", req.body);
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        ok: false,
        message: "Email and password are required",
      });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({
        ok: false,
        message: "Email already registered",
      });
    }

    console.log("Registering new user:", email);

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      email,
      password: hashedPassword,
    });

    console.log("User saved:", user._id);

    // Only send email AFTER successful DB save
    try {
      console.log("Sending signup emails...");
      await sendSignupEmails({ email });
      console.log("Signup emails sent successfully");
    } catch (emailErr) {
      console.error("Signup email error:", emailErr);
      // Not blocking the registration response
    }

    return res.json({
      ok: true,
      message: "Account created",
    });

  } catch (err) {
    console.error("Registration error:", err);
    return res.status(500).json({
      ok: false,
      message: "Server error",
    });
  }
});




// User registration endpoint

// app.post("/api/auth/register", async (req, res) => {
//   console.log("Received registration request:", req.body);
//   try {
//     const { email, password } = req.body;

//     if (!email || !password) {
//       return res.status(400).json({
//         ok: false,
//         message: "Email and password are required",
//       });
//     }

//     const existing = await User.findOne({ email });
//     if (existing) {
//       return res.status(409).json({
//         ok: false,
//         message: "Email already registered",
//       });
//     }

//     console.log("Registering new user:", email);

//     const hashedPassword = await bcrypt.hash(password, 10);

//     const user = await User.create({
//       email,
//       password: hashedPassword,
//     });

//     console.log("User saved:", user._id);

//     // Only send email AFTER successful DB save
//     try {
//       console.log("Sending signup emails...");
//       await sendSignupEmails({ email });
//       console.log("Signup emails sent successfully");
//     } catch (emailErr) {
//       console.error("Signup email error:", emailErr);
//       // Not blocking the registration response
//     }

//     return res.json({
//       ok: true,
//       message: "Account created",
//     });

//   } catch (err) {
//     console.error("Registration error:", err);
//     return res.status(500).json({
//       ok: false,
//       message: "Server error",
//     });
//   }
// });


// User login endpoint
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ ok: false, message: "Email and password required" });
    }

    // Check if user exists
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ ok: false, message: "User not found" });
    }

    // Compare passwords
    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res.status(401).json({ ok: false, message: "Incorrect password" });
    }

    // Return user (no JWT in your current setup)
    res.json({
      ok: true,
      message: "Login successful",
      user: {
        email: user.email,
      },
    });

  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

/* ---------- Razorpay ---------- */

const rp = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

app.post("/api/pay/create-consultation-order", async (req, res) => {
  try {
    const { formData, planName, price } = req.body;

    if (!formData || !planName || !price) {
      return res.json({ ok: false, message: "Missing form data" });
    }

    const amountInPaise = Number(price) * 100;

    const rzpOrder = await rp.orders.create({
      amount: amountInPaise,
      currency: "INR",
    });

    return res.json({
      ok: true,
      keyId: process.env.RAZORPAY_KEY_ID,
      orderId: rzpOrder.id,
      amount: amountInPaise,
    });
  } catch (err) {
    console.error(err);
    return res.json({
      ok: false,
      message: "Failed creating consultation order",
    });
  }
});

app.post("/api/pay/verify-consultation", async (req, res) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      formData,
      planName,
      price,
    } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.json({ ok: false, message: "Missing Razorpay parameters" });
    }

    // Signature Verification
    const body = razorpay_order_id + "|" + razorpay_payment_id;

    const expected = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(body)
      .digest("hex");

    if (expected !== razorpay_signature) {
      return res.json({ ok: false, message: "Invalid signature" });
    }

    // SAVE CONSULTATION (no razorpay fields)
    const consultation = await Consultation.create({
      formData,
      planName,
      price,
    });

    // SEND EMAIL
    await sendConsultationEmails({
      formData,
      docId: consultation._id,
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error("verify-consultation error:", err);
    return res.json({ ok: false, message: "Verification failed" });
  }
});

/* ---------- Twilio Verify ---------- */

async function getAuthToken() {
  try {
    const params = new URLSearchParams({
      customerId: process.env.MC_CUSTOMER_ID,
      key: process.env.MC_API_KEY,
      scope: "NEW",
      country: process.env.MC_COUNTRY_CODE || "91",
      email: process.env.MC_AUTH_EMAIL, // ADD THIS
    });

    const url = `https://cpaas.messagecentral.com/auth/v1/authentication/token?${params.toString()}`;

    console.log("Auth Token URL:", url);

    const { data } = await axios.get(url, {
      headers: { Accept: "*/*" },
    });

    console.log("Auth Token Response:", data);


    if (data?.token) {
      console.log("Obtained auth token",data.token);
      return data.token;
    }

    throw new Error("No auth token returned");
  } catch (err) {
    console.error("Auth Token Error:", err.response?.data || err);
    throw err;
  }
}

/* ---------- Nodemailer (admin + user mails) ---------- */



async function sendEmail({ to, subject, html }) {
  console.log("\n[MAIL] Preparing to send email...");
  if (!to) {
    console.log(`[MAIL] Skipped — empty recipient`);
    return;
  }

  console.log(`\n[MAIL] Sending email...`);
  console.log(`[MAIL] To: ${to}`);
  console.log(`[MAIL] Subject: ${subject}`);

  try {
    const result = await transporter.sendMail({
      from: process.env.MAIL_FROM || '"Conscious Karma" <no-reply@consciouskarma.co>',
      to,
      subject,
      html,
    });

    console.log("[MAIL] SUCCESS → Email delivered");
    console.log("[MAIL] SMTP Response:", result.response || result);

    return result;
  } catch (err) {
    console.error("[MAIL] ERROR → Email failed:");
    console.error("[MAIL] Error message:", err.message);
    console.error("[MAIL] SMTP details:", err);

    throw err;
  }
}

/* ---------- Coupon allowlist ---------- */

const allowlist = new Set(
  (process.env.COUPON_ALLOWLIST || "")
    .split(/\s|,|;/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
);
const isAllowlisted = (c = "") => allowlist.has(String(c).toUpperCase());

/* ---------- Partner redeem ---------- */

async function redeemCoupon(code, mobile) {
  const url = process.env.CK_COUPON_API_URL;
  const key = process.env.CK_COUPON_API_KEY;
  if (!url || !key) throw new Error("Coupon API not configured");

  const { data } = await axios.post(
    url,
    { coupon: code, mobile_number: mobile },
    {
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": key,
      },
    }
  );
  return data;
}

/* ---------- Coupon preview validate ---------- */
app.post("/api/coupon/validate", async (req, res) => {
  const { code, price } = req.body || {};
  const base = Number(price || 0);

  if (!code || !isAllowlisted(code)) {
    return res.json({
      valid: false,
      finalAmount: base,
      message: "Invalid coupon",
    });
  }

  try {
    // Check if coupon was already used
    const existingOrder = await Order.findOne({
      couponCode: String(code).toUpperCase(),
      couponRedeemed: true,
    });

    if (existingOrder) {
      return res.json({
        valid: false,
        finalAmount: base,
        message: "Coupon already used",
      });
    }

    return res.json({
      valid: true,
      finalAmount: 0,
      code: String(code).toUpperCase(),
      allowlisted: true,
    });
  } catch (err) {
    console.error("Coupon validation error:", err);
    return res.json({
      valid: false,
      finalAmount: base,
      message: "Error validating coupon",
    });
  }
});

/* ---------- Twilio: send OTP ---------- */
app.post("/api/send-otp", async (req, res) => {
  try {
    const { number } = req.body;
    console.log("Send OTP request for number:", req.body);
    if (!number) {
      return res.status(400).json({
        ok: false,
        message: "Number is required",
      });
    }

    const authToken = await getAuthToken();

    const url = `https://cpaas.messagecentral.com/verification/v3/send?customerId=${process.env.MC_CUSTOMER_ID}&countryCode=${process.env.MC_COUNTRY_CODE}&flowType=SMS&mobileNumber=${number}`;

    const { data } = await axios.post(url, {}, {
      headers: {
        authToken,
        Accept: "*/*",
      },
    });

    console.log("Send OTP Response:", data);

    if (data?.data?.verificationId) {
      res.json({
        ok: true,
        verificationId: data.data.verificationId,
        timeout: data.data.timeout,
      });
    } else {
      res.json({
        ok: false,
        message: "Could not generate verificationId",
        response: data,
      });
    }

  } catch (err) {
    console.error("Send OTP Error:", err.response?.data || err.message);
    res.status(500).json({
      ok: false,
      message: "Failed to send OTP",
    });
  }
});


/* ---------- Create order AFTER OTP verified ---------- */
/* Frontend sends full form + price once all OTPs are verified */
app.post("/api/pay/create-order", async (req, res) => {
  try {
    const {
      general,
      primary,
      parallels,
      previousNumbers,
      coupon,
      accountChoice,
      price,
    } = req.body || {};

    if (!general?.name || !general?.email || !primary?.number) {
      return res
        .status(400)
        .json({ ok: false, message: "Missing required fields" });
    }

    const basePrice = Number(price || 0); // in INR
    const allowlisted = coupon && isAllowlisted(coupon);
    const amount = allowlisted ? 0 : basePrice * 100; // paise

    // ALWAYS LATEST NUMBER
    const primaryFull = `${primary.isd}${primary.number}`;

    const order = await Order.create({
      name: general.name,
      email: general.email,
      phone: primaryFull,
      amount,
      currency: "INR",
      status: amount === 0 ? "free" : "pending",
      couponCode: allowlisted ? String(coupon).toUpperCase() : null,
      couponRedeemed: false,
      accountChoice: accountChoice || "guest",
      otpVerified: true,
      formData: {
        general,
        primary: {
          isd: primary.isd,
          number: primary.number,
        },
        parallels,
        previousNumbers,
        totalPrice: basePrice,
      },
    });

    // If coupon made it fully free, no Razorpay
    if (amount === 0) {
      return res.json({
        ok: true,
        free: true,
        orderId: order._id,
        amount,
      });
    }

    // Create Razorpay order (fast network hit)
    const rOrder = await rp.orders.create({
      amount,
      currency: "INR",
      receipt: String(order._id),
    });

    order.razorpay = { orderId: rOrder.id };
    await order.save();

    // ❌ NO EMAIL HERE – only return data
    return res.json({
      ok: true,
      free: false,
      orderId: order._id,
      order: rOrder,
      keyId: process.env.RAZORPAY_KEY_ID,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

/* ---------- Verify Razorpay payment ---------- */

app.post("/api/pay/verify", async (req, res) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      orderId,
    } = req.body || {};

    const order = await Order.findById(orderId);
    if (!order)
      return res.status(404).json({ ok: false, message: "Order not found" });

    const payload = `${razorpay_order_id}|${razorpay_payment_id}`;
    const expected = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(payload)
      .digest("hex");

    if (expected !== razorpay_signature) {
      return res.status(400).json({ ok: false, message: "Invalid signature" });
    }

    order.status = "paid";
    order.razorpay = {
      ...(order.razorpay || {}),
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    };
    await order.save();

    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

// try {
//       await sendOrderEmails({
//         general: order.general,
//         primary: order.primary,
//         parallels: order.parallels,
//         previousNumbers: order.previousNumbers,
//         price: order.price,
//         orderId: order._id,
//         paymentId: razorpay_payment_id,
//       });
//     } catch (emailErr) {
//       console.error('Email sending failed:', emailErr);
//       // Don't fail the payment verification if email fails
//     }

/* ---------- Final submit AFTER payment verified ---------- */
/* Frontend calls this with orderId once /api/pay/verify is ok */


app.get("/test-mail", async (req, res) => {
  try {
    await sendEmail({
      to: "fan818199@gmail.com",
      subject: "Test Hostinger Email",
      html: "<h2>Hello! Hostinger SMTP working!</h2>",
    });
    res.json({ ok: true, message: "Mail sent" });
  } catch (err) {
    console.error("Mail Test Error:", err);
    res.json({ ok: false, error: err.message });
  }
});
app.post("/api/verify-otp", async (req, res) => {
  try {
    const { verificationId, code } = req.body || {};
    console.log("Verify OTP request body:", req.body);

    if (!verificationId || !code) {
      return res.status(400).json({
        ok: false,
        verified: false,
        message: "verificationId and code are required",
      });
    }

    const authToken = await getAuthToken(); // yahi token send-otp me bhi use ho raha hai

    // ❗ API docs ke according validateOtp ko GET se call karna hai
    const url = `https://cpaas.messagecentral.com/verification/v3/validateOtp?verificationId=${encodeURIComponent(
      verificationId
    )}&code=${encodeURIComponent(code)}`;

    const { data } = await axios.get(url, {
      headers: {
        authToken,       // EXACT header name docs jaisa
        Accept: "*/*",
      },
    });

    console.log("Verify OTP Response:", data);

    const verified =
      data?.data?.verificationStatus === "VERIFICATION_COMPLETED";

    return res.json({
      ok: true,
      verified,
    });
  } catch (err) {
    console.error(
      "Verify OTP Error:",
      err.response?.status,
      err.response?.data || err.message
    );

    // Debug ke liye providerStatus/body bhej sakte ho – baad me hata dena
    return res.status(200).json({
      ok: false,
      verified: false,
      message: "OTP verification failed",
      providerStatus: err.response?.status,
      providerBody: err.response?.data,
    });
  }
});
// After /api/auth/login

app.post("/api/auth/check-password", async (req, res) => {
  try {
    const { email, oldPassword } = req.body || {};

    if (!email || !oldPassword) {
      return res
        .status(400)
        .json({ ok: false, valid: false, message: "Email and password required" });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res
        .status(404)
        .json({ ok: false, valid: false, message: "User not found" });
    }

    const match = await bcrypt.compare(oldPassword, user.password);
    if (!match) {
      return res
        .status(401)
        .json({ ok: false, valid: false, message: "Incorrect password" });
    }

    res.json({ ok: true, valid: true });
  } catch (err) {
    console.error("check-password error:", err);
    res
      .status(500)
      .json({ ok: false, valid: false, message: "Server error" });
  }
});
app.post("/api/auth/change-password", async (req, res) => {
  try {
    const { email, oldPassword, newPassword } = req.body || {};

    if (!email || !oldPassword || !newPassword) {
      return res
        .status(400)
        .json({ ok: false, message: "Email, old, and new password required" });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res
        .status(404)
        .json({ ok: false, message: "User not found" });
    }

    const match = await bcrypt.compare(oldPassword, user.password);
    if (!match) {
      return res
        .status(401)
        .json({ ok: false, message: "Incorrect current password" });
    }

    const saltRounds = 10;
    user.password = await bcrypt.hash(newPassword, saltRounds);
    await user.save();

    res.json({ ok: true, message: "Password updated" });
  } catch (err) {
    console.error("change-password error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});
// After other APIs, before /api/health

app.get("/api/user-activity", async (req, res) => {
  try {
    const { email } = req.query || {};
    if (!email) {
      return res
        .status(400)
        .json({ ok: false, message: "Email query param is required" });
    }

    // Instant + personalized reports
    const orders = await Order.find({ email }).sort({ createdAt: -1 }).lean();

    // Consultations – assuming email stored under formData.general.email
    const consultations = await Consultation.find({
      "formData.general.email": email,
    })
      .sort({ createdAt: -1 })
      .lean();

    const activity = [];

    for (const o of orders) {
      const hasFormData =
        o.formData && Object.keys(o.formData || {}).length > 0;

      activity.push({
        kind: hasFormData ? "personalized-report" : "instant-report",
        _id: o._id,
        createdAt: o.createdAt,
        status: o.status,
        amount: o.amount,
        phone: o.phone,
        pdfUrl: o.pdfUrl || null,
      });
    }

    for (const c of consultations) {
      activity.push({
        kind: "consultation",
        _id: c._id,
        createdAt: c.createdAt,
        planName: c.planName,
        price: c.price,
      });
    }

    // Sort all together (latest first)
    activity.sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );

    res.json({ ok: true, data: activity });
  } catch (err) {
    console.error("user-activity error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});


app.post("/api/report/submit", async (req, res) => {
  try {
    const { orderId } = req.body || {};
    const order = await Order.findById(orderId);
    if (!order)
      return res.status(404).json({ ok: false, message: "Order not found" });

    if (!(order.status === "paid" || order.status === "free")) {
      return res.status(400).json({ ok: false, message: "Payment not completed" });
    }

    const fd = order.formData || {};
    const general = fd.general || {};
    const primary = fd.primary || {};

    // ALWAYS latest mobile from formData
    const primaryFull = `${primary.isd}${primary.number}`;

    const totalPrice = fd.totalPrice || order.amount / 100;

    /* ----- Admin email ----- */
    const adminHtml = `
      <h2>New Personalized Report Request (Paid)</h2>
      <p><strong>Name:</strong> ${general.name}</p>
      <p><strong>Email:</strong> ${general.email}</p>
      <p><strong>Primary Mobile:</strong> ${primaryFull}</p>
      <p><strong>Total Price:</strong> ₹${totalPrice}</p>
      <p><strong>Order ID:</strong> ${order._id}</p>
      <h3>Full Form Data</h3>
      <pre>${JSON.stringify(fd, null, 2)}</pre>
    `;

    await sendEmail({
      to: "fan818199@gmail.com",
      subject: "New Conscious Karma Report Request (Payment Successful)",
      html: adminHtml,
    });

    /* ----- User email ----- */
    const userHtml = `
      <p>Hi ${general.name || ""},</p>
      <p>Your numbers are verified and payment is successful.</p>
      <p><strong>Your personalized report will be delivered within 3–5 days</strong> to: 
      <strong>${general.email}</strong>.</p>
      <p>Primary number recorded: <strong>${primaryFull}</strong></p>
    `;

    await sendEmail({
      to: general.email,
      subject: "Your Conscious Karma report is in progress",
      html: userHtml,
    });

    order.status = "submitted";
    await order.save();

    res.json({ ok: true });
  } catch (err) {
    console.error("report/submit error:", err);
    res.status(500).json({ ok: false, message: "Failed to finalize report" });
  }
});


/* ---------- Optional: existing async pipeline (if you still want it) ---------- */
/* You can keep /api/report/start calling triggerReportAndEmail separately if needed */

app.post("/api/mail/score", async (req, res) => {
  try {
    const { email, mobileNumber, scoreData } = req.body;
console.log("Final mobile for score mail:", req.body, mobileNumber);
    // ALWAYS latest mobile
    const finalMobile =
      mobileNumber ||
      scoreData?.mobile_number ||
      scoreData?.mobile ||
      scoreData?.primaryMobile ||
      scoreData?.phone ||
      "";

    await sendScoreMail(email, scoreData, finalMobile);

    res.json({ ok: true });
  } catch (err) {
    console.error("Mail error:", err);
    res.status(500).json({ ok: false, message: "Mail send failed" });
  }
});

app.get("/api/health", (_req, res) => res.json({ ok: true }));

const port = process.env.PORT || 4000;
app.listen(port, () => console.log("Server listening on", port));
