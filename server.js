const express = require('express');
const path = require('path');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const cors = require('cors');
const dotenv = require('dotenv');
const nodemailer = require('nodemailer');
const { OpenAI } = require('openai');

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// 1. MongoDB Connection (validate URI before connecting)
const mongoUri = process.env.MONGO_URI || '';
let dbConnected = false;
let mongoMemoryServer = null;

const isMongoConnected = () => mongoose.connection.readyState === 1;

const connectMongo = async () => {
    let uriToUse = mongoUri;

    if (!uriToUse || !/^mongodb(\+srv)?:\/\//i.test(uriToUse)) {
        console.warn('MONGO_URI missing or invalid; starting in-memory MongoDB server for local development.');
        mongoMemoryServer = await MongoMemoryServer.create();
        uriToUse = mongoMemoryServer.getUri();
        console.log('Using in-memory MongoDB at', uriToUse);
    }

    try {
        await mongoose.connect(uriToUse, {
            serverSelectionTimeoutMS: 5000,
        });
        dbConnected = true;
        console.log('MongoDB connected');
    } catch (err) {
        dbConnected = false;
        console.error('MongoDB connection error:', err.message);
    }
};

mongoose.connection.on('connected', () => {
    dbConnected = true;
    console.log('MongoDB connection established');
});

mongoose.connection.on('disconnected', () => {
    dbConnected = false;
    console.warn('MongoDB disconnected');
});

connectMongo();

// 2. Database Schema (To store queries and answers)
const QuerySchema = new mongoose.Schema({
    userQuery: String,
    botResponse: String,
    timestamp: { type: Date, default: Date.now },
    userEmail: { type: String, default: 'Anonymous' }
});
const QueryModel = mongoose.model('Query', QuerySchema);

const ContactSchema = new mongoose.Schema({
    name: String,
    email: String,
    phone: String,
    subject: String,
    message: String,
    timestamp: { type: Date, default: Date.now }
});
const ContactModel = mongoose.model('Contact', ContactSchema);

// 3. OpenAI Configuration
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const smtpHost = process.env.SMTP_HOST;
const smtpPort = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : null;
const smtpUser = process.env.SMTP_USER;
const smtpPass = process.env.SMTP_PASS;
const emailFrom = process.env.EMAIL_FROM || smtpUser || 'no-reply@example.com';
const emailTo = process.env.EMAIL_TO || smtpUser;

let mailTransporter = null;
if (smtpHost && smtpPort && smtpUser && smtpPass) {
    mailTransporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: { user: smtpUser, pass: smtpPass }
    });
    mailTransporter.verify().catch(err => console.warn('SMTP verification failed:', err.message));
} else {
    console.warn('SMTP not configured; contact form email sending is disabled.');
}

// 4. Health Check Route
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        mongodb: isMongoConnected(),
        message: dbConnected ? 'MongoDB connected' : 'MongoDB not connected'
    });
});

// 5. The Chatbot Route
app.post('/api/chat', async (req, res) => {
    try {
        const { message, email } = req.body;
        if (!message) return res.status(400).json({ error: 'Message is required' });

        const systemPrompt = "You are an AI assistant for Aditya Kumar Singhal's developer portfolio. Aditya is a Software Developer specializing in Web Development, Backend Streaming Pipelines, and Machine Learning. His key projects are: 1. RailTel OMS (centralized operations management platform in React, TanStack Start, and Tailwind CSS v4), 2. IR-DataNexus (high-performance Indian Railways event streaming/scheduling system in Rust, Redpanda, FastAPI, and Redis), 3. AI Email Spam Detector (ML text classification app using Python, Streamlit, and Scikit-Learn). Be professional, helpful, and direct. Guide users to contact Aditya at adityakumarsinghal07@gmail.com for enquiries.";

        const completion = await openai.chat.completions.create({
            model: 'gpt-4o',
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: message }
            ],
        });

        const botResponse = completion.choices?.[0]?.message?.content || 'No response from model';

        // Save the query and response to MongoDB (best-effort)
        if (isMongoConnected()) {
            try {
                const newQuery = new QueryModel({
                    userQuery: message,
                    botResponse,
                    userEmail: email
                });
                await newQuery.save();
            } catch (dbErr) {
                console.warn('Failed to save query to DB:', dbErr.message);
            }
        } else {
            // DB not connected — skip saving but keep service functional
            console.warn('DB not connected: skipping save for query.');
        }

        res.json({ answer: botResponse });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Something went wrong with the AI.' });
    }
});

app.post('/api/contact', async (req, res) => {
    try {
        const { name, email, phone, subject, message } = req.body;
        if (!name || !email || !message) {
            return res.status(400).json({ error: 'Name, email, and message are required.' });
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({ error: 'Please provide a valid email address.' });
        }

        const contactData = {
            name: name.trim(),
            email: email.trim(),
            phone: (phone || '').trim(),
            subject: (subject || 'General enquiry').trim(),
            message: message.trim()
        };

        if (isMongoConnected()) {
            try {
                await ContactModel.create(contactData);
            } catch (dbErr) {
                console.warn('Failed to save contact submission:', dbErr.message);
            }
        }

        if (mailTransporter) {
            try {
                await mailTransporter.sendMail({
                    from: emailFrom,
                    to: emailTo,
                    subject: `Portfolio enquiry: ${contactData.subject || 'New message'}`,
                    replyTo: contactData.email,
                    text: `Name: ${contactData.name}\nEmail: ${contactData.email}\nPhone: ${contactData.phone}\nSubject: ${contactData.subject}\n\nMessage:\n${contactData.message}`
                });
            } catch (mailErr) {
                console.warn('Contact email sending failed:', mailErr.message);
            }
        }

        res.json({ message: 'Thank you! Your enquiry has been received.' });
    } catch (error) {
        console.error('Contact route error:', error);
        res.status(500).json({ error: 'Unable to process your enquiry right now.' });
    }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
