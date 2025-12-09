import nodemailer from "nodemailer";
import fs from "fs";
import { generateInstantReportPDF } from "./generateInstantReportPDF.js";

// Create transporter once and reuse (connection pooling)
let transporter = null;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
      pool: true, // Enable connection pooling
      maxConnections: 5, // Max simultaneous connections
      maxMessages: 100, // Max messages per connection
      rateDelta: 1000, // Time window in ms
      rateLimit: 5, // Max emails per rateDelta
      connectionTimeout: 60000, // 60 seconds
      greetingTimeout: 30000, // 30 seconds
      socketTimeout: 60000, // 60 seconds
    });
  }
  return transporter;
}

export async function sendScoreMail(to, scoreData, mobileNumber) {
  let pdfPath;
  try {
    if (!to) throw new Error("Recipient email missing");

    // ALWAYS clean latest mobile number
    const finalMobile =
      mobileNumber ||
      scoreData?.mobile_number ||
      scoreData?.mobile ||
      scoreData?.primaryMobile ||
      scoreData?.phone ||
      "";

    console.log("📱 FINAL MOBILE USED IN SCORE REPORT:", finalMobile);

    pdfPath = await generateInstantReportPDF(scoreData, to, finalMobile);

    const mailTransporter = getTransporter();
    await mailTransporter.verify();

    const mailOptions = {
      from: `"Conscious Karma" <${process.env.EMAIL_USER}>`,
      to,
      subject: "Your Mobile Number Instant Report (PDF)",
      html: `
        <p>Your Instant Report for number <strong>${finalMobile}</strong> is ready.</p>
        <p>Please find the attached PDF.</p>
      `,
      attachments: [
        {
          filename: "Conscious_Karma_Instant_Report.pdf",
          path: pdfPath,
        },
      ],
    };

    await mailTransporter.sendMail(mailOptions);

    fs.unlink(pdfPath, () => {});

    return;
  } catch (error) {
    console.error("❌ Error in sendScoreMail:", error);
    if (pdfPath && fs.existsSync(pdfPath)) fs.unlink(pdfPath, () => {});
    throw error;
  }
}
