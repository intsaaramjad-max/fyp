const express = require('express');
const nodemailer = require('nodemailer');
const Otp = require('../models/Otp');
const router = express.Router();

// Gmail Transporter setup
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
    },
});

// 1. Send OTP API
router.post('/send-otp', async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) return res.status(400).json({ message: 'Email zaroori hai' });
        if (!/^[^\s@]+@gmail\.com$/i.test(String(email).trim())) {
            return res.status(400).json({ message: 'A valid Gmail address is required.' });
        }
        const normalizedEmail = String(email).trim().toLowerCase();

        const otpCode = Math.floor(100000 + Math.random() * 900000).toString();

        await Otp.deleteMany({ email: normalizedEmail }); // purana OTP hatayein
        await Otp.create({ email: normalizedEmail, otp: otpCode });

        await transporter.sendMail({
            from: `"RoadRescue AI" <${process.env.EMAIL_USER}>`,
            to: normalizedEmail,
            subject: 'Your RoadRescue AI Verification Code',
            text: `Your OTP code is: ${otpCode}. It will expire in 5 minutes.`,
        });

        res.status(200).json({ message: 'OTP email par bhej diya gaya hai!' });
    } catch (error) {
        res.status(500).json({ message: 'Error sending OTP', error: error.message });
    }
});

// 2. Verify OTP API
router.post('/verify-otp', async (req, res) => {
    try {
        const { email, otp } = req.body;
        if (!email || !/^[^\s@]+@gmail\.com$/i.test(String(email).trim())) {
            return res.status(400).json({ message: 'A valid Gmail address is required.' });
        }
        const normalizedEmail = String(email).trim().toLowerCase();
        const record = await Otp.findOne({ email: normalizedEmail, otp });

        if (!record) {
            return res.status(400).json({ message: 'Ghalat ya expired OTP!' });
        }

        await Otp.deleteOne({ _id: record._id });
        res.status(200).json({ message: 'Email verified successfully!', verified: true });
    } catch (error) {
        res.status(500).json({ message: 'Verification error', error: error.message });
    }
});

module.exports = router;