import express from "express";
import dotenv from "dotenv";
import fs from "fs";
import { discoverBuyers } from "./discover.js";
import { GoogleGenAI } from "@google/genai";
import { google } from "googleapis";

dotenv.config();

const app = express();

// Password protection for the whole app
if (!process.env.APP_PASSWORD) {
    throw new Error("Set APP_PASSWORD in your environment.");
}

app.use((req, res, next) => {
    const encoded = (req.headers.authorization || "").split(" ")[1] || "";
    const login = Buffer.from(encoded, "base64").toString();
    if (login === `admin:${process.env.APP_PASSWORD}`) return next();
    res.set("WWW-Authenticate", 'Basic realm="ExportFlow"');
    res.status(401).send("Login required");
});

app.use(express.static("../frontend"));
app.use(express.json());

const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
});

// Google OAuth configuration
const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
);

let gmailTokens = null;
const HISTORY_FILE = "history.json";
let emailHistory = fs.existsSync(HISTORY_FILE)
    ? JSON.parse(fs.readFileSync(HISTORY_FILE, "utf8"))
    : [];

function saveHistory(entry) {
    emailHistory.unshift({ ...entry, date: new Date().toISOString() });
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(emailHistory, null, 2));
}

// AI buyer classification
app.post("/api/classify", async (req, res) => {
    try {
        const { buyers } = req.body;

        if (!Array.isArray(buyers) || buyers.length === 0) {
            return res.status(400).json({
                error: "No buyers provided"
            });
        }

        const response = await ai.models.generateContent({
            model: "gemini-3.5-flash-lite",
            contents: `
                Classify the following buyers.

                Return a JSON array with:
                id, type, reason.

                Type must be Business or Individual.
                Use the available company and buyer information.
                Do not guess when information is insufficient.

                Buyers:
                ${JSON.stringify(buyers)}
            `,
            config: {
                responseMimeType: "application/json"
            }
        });

        const results = JSON.parse(response.text);

        res.json({ results });

    } catch (error) {
        console.error("Gemini error:", error);

        res.status(500).json({
            error: "AI classification failed"
        });
    }
});

// Find buyers in a US city
app.post("/api/discover", async (req, res) => {
    try {
        res.json({ results: await discoverBuyers(String(req.body.city || "")) });
    } catch (error) {
        console.error("Discovery error:", error);
        res.status(500).json({ error: error.message });
    }
});

// Start Google Gmail authentication
app.get("/auth/google", (req, res) => {
    const authUrl = oauth2Client.generateAuthUrl({
        access_type: "offline",
        prompt: "consent",
        scope: [
            "https://www.googleapis.com/auth/gmail.send"
        ]
    });

    res.redirect(authUrl);
});

// Google OAuth callback
app.get("/auth/google/callback", async (req, res) => {
    try {
        const { code } = req.query;

        if (!code) {
            return res.status(400).send("Google authorization code missing.");
        }

        const { tokens } = await oauth2Client.getToken(code);

        gmailTokens = {
            ...gmailTokens,
            ...tokens
        };

        oauth2Client.setCredentials(gmailTokens);

        console.log("Gmail connected successfully!");

        res.redirect(
            "/email-marketing.html?connected=true"
        );

    } catch (error) {
        console.error("Google OAuth error:", error);

        res.status(500).send(
            "Gmail connection failed. Check your OAuth configuration."
        );
    }
});

// Check Gmail connection
app.get("/api/gmail/status", (req, res) => {
    res.json({
        connected: Boolean(gmailTokens?.access_token)
    });
});

// Start server
// Send email through connected Gmail
app.post("/api/gmail/send", async (req, res) => {
    try {
        const { to, subject, message } = req.body;

        // Check Gmail connection
        const tokens = gmailTokens;

        if (!tokens) {
            return res.status(401).json({
                error: "Please connect Gmail first."
            });
        }

        // Validate email details
        if (!to || !subject || !message) {
            return res.status(400).json({
                error: "Recipient, subject and message are required."
            });
        }

        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailPattern.test(to)) {
            return res.status(400).json({
                error: "Invalid recipient email."
            });
        }

        oauth2Client.setCredentials(tokens);

        const gmail = google.gmail({
            version: "v1",
            auth: oauth2Client
        });

        // Create email with the product PDF attached
        if (!fs.existsSync("product.pdf")) {
            return res.status(400).json({
                error: "product.pdf is missing from the backend folder."
            });
        }

        const boundary = "exportflow_boundary";
        const pdf = fs.readFileSync("product.pdf")
            .toString("base64")
            .match(/.{1,76}/g)
            .join("\r\n");

        const email = [
            `To: ${to}`,
            `Subject: ${subject}`,
            "MIME-Version: 1.0",
            `Content-Type: multipart/mixed; boundary="${boundary}"`,
            "",
            `--${boundary}`,
            "Content-Type: text/plain; charset=UTF-8",
            "",
            message,
            "",
            "If you do not wish to receive further emails, reply with UNSUBSCRIBE.",
            "",
            `--${boundary}`,
            'Content-Type: application/pdf; name="product.pdf"',
            'Content-Disposition: attachment; filename="product.pdf"',
            "Content-Transfer-Encoding: base64",
            "",
            pdf,
            `--${boundary}--`
        ].join("\r\n");

        const encodedEmail = Buffer
            .from(email)
            .toString("base64url");

        // Send email
        const result = await gmail.users.messages.send({
            userId: "me",
            requestBody: {
                raw: encodedEmail
            }
        });

        saveHistory({ to, subject, status: "Sent", messageId: result.data.id });

        res.json({
            success: true,
            message: "Email sent successfully!",
            messageId: result.data.id
        });

    } catch (error) {
        console.error("Gmail sending error:", error);
        saveHistory({ to: req.body.to, subject: req.body.subject, status: "Failed" });

        res.status(500).json({
            success: false,
            error: error.message || "Email sending failed."
        });
    }
});

// Get email history
app.get("/api/gmail/history", (req, res) => {
    res.json({
        history: emailHistory
    });
});
app.listen(process.env.PORT || 5000, () => {
    console.log("ExportFlow backend running on port 5000");
});