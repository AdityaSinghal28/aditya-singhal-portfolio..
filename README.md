# aditya-singhal-portfolio..

## MongoDB integration

The server now includes MongoDB support for saving chat queries and responses.

### Setup
1. Copy [.env.example](.env.example) to .env.
2. Set your MongoDB connection string in MONGO_URI.
3. Add your OpenAI API key in OPENAI_API_KEY.
4. Optionally set SMTP values for `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`, and `EMAIL_TO` if you want the contact form to email submissions.
5. Start the server with npm start.

### Verify
- Visit /api/health to confirm the server is running.
- The response will report whether MongoDB is connected.
- Submit the contact form and check the console or email inbox if SMTP is configured.
