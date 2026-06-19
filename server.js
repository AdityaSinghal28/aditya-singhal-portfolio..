const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const { OpenAI } = require('openai');

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

// 1. MongoDB Connection (validate URI before connecting)
const mongoUri = process.env.MONGO_URI || '';
let dbConnected = false;
if (!mongoUri) {
    console.warn('Warning: MONGO_URI not set in environment — skipping DB connection');
} else if (!/^mongodb(\+srv)?:\/\//i.test(mongoUri)) {
    console.warn('Warning: MONGO_URI appears invalid — must start with "mongodb://" or "mongodb+srv://". Skipping DB connection.');
} else {
    mongoose.connect(mongoUri, {
            useNewUrlParser: true,
            useUnifiedTopology: true,
    }).then(() => {
            dbConnected = true;
            console.log('MongoDB Connected Globally');
    }).catch(err => console.error('MongoDB connection error:', err));
}

// 2. Database Schema (To store queries and answers)
const QuerySchema = new mongoose.Schema({
    userQuery: String,
    botResponse: String,
    timestamp: { type: Date, default: Date.now },
    userEmail: { type: String, default: 'Anonymous' }
});
const QueryModel = mongoose.model('Query', QuerySchema);

// 3. OpenAI Configuration
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// 4. The Chatbot Route
app.post('/api/chat', async (req, res) => {
    try {
        const { message, email } = req.body;
        if (!message) return res.status(400).json({ error: 'Message is required' });

        const systemPrompt = "You are an AI assistant for [Your Name]'s portfolio. You are helpful, professional, and knowledgeable about their skills in Web Development, UI/UX, and Project Management. Answer questions based on the provided context or guide users to contact [Your Name].";

        const completion = await openai.chat.completions.create({
            model: 'gpt-4o',
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: message }
            ],
        });

        const botResponse = completion.choices?.[0]?.message?.content || 'No response from model';

        // Save the query and response to MongoDB (best-effort)
        if (dbConnected) {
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

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
