
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const { createClient } = require("@supabase/supabase-js");
const { Resend } = require("resend");

const app = express();

app.use(cors({
    origin: [
        "https://cezonalsolutions.com",
        "https://www.cezonalsolutions.com"
    ]
}));

app.use(express.json({ limit: "32kb" }));

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

const resend = new Resend(process.env.RESEND_API_KEY);

const FROM_EMAIL = process.env.FROM_EMAIL;
const PORT = process.env.PORT || 3000;

const validEmail = email =>
    typeof email === "string" &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

async function sendEmail(to, subject, message) {
    const { data, error } = await resend.emails.send({
        from: FROM_EMAIL,
        to: [to],
        subject,
        text: message
    });

    if (error) throw new Error(error.message);

    return data;
}

// SERVER STATUS

app.get("/", (req, res) => {
    res.json({
        success: true,
        message: "Cezonal server is running"
    });
});

// EMAIL SUBSCRIPTION

app.post("/api/subscribe", async (req, res) => {
    try {
        const email = String(req.body.email || "")
            .trim().toLowerCase();

        if (!validEmail(email)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address."
            });
        }

        const { error } = await supabase
            .from("cezonal_subscribers")
            .insert({
                email: { email }
            });

        if (error) throw error;

        let emailSent = false;

        try {
            await sendEmail(
                email,
                "Thank you for subscribing to Cezonal",
                `Dear Subscriber,

Thank you for subscribing to Cezonal.

You're now connected to our journey. Stay informed about our latest company announcements, business developments, innovations and important updates across our businesses.

We look forward to keeping you informed as we continue to grow.

Warm regards,
Team Cezonal
Cezonal Solutions Private Limited
https://www.cezonalsolutions.com

Cezonal isn't just a name. It's a mission statement.`
            );

            emailSent = true;

        } catch (error) {
            console.error("Welcome email:", error.message);
        }

        res.json({
            success: true,
            emailSent,
            message: "Successfully subscribed!"
        });

    } catch (error) {
        console.error("Subscription:", error.message);

        res.status(500).json({
            success: false,
            message: "Unable to subscribe. Please try again."
        });
    }
});

// CONTACT FORM

app.post("/api/contact", async (req, res) => {
    try {
        const business = String(req.body.business || "").trim();
        const topic = String(req.body.topic || "").trim();
        const name = String(req.body.name || "").trim();
        const email = String(req.body.email || "")
            .trim().toLowerCase();
        const mobile = String(req.body.mobile || "").trim();
        const message = String(req.body.message || "").trim();

        if (!business || !topic || !name ||
            !validEmail(email) || !message) {

            return res.status(400).json({
                success: false,
                message: "Please complete all required fields."
            });
        }

        const { error } = await supabase
            .from("cezonal_contact")
            .insert({
                business,
                topic,
                name,
                email,
                mobile: mobile || null,
                message
            });

        if (error) throw error;

        let emailSent = false;

        try {
            await sendEmail(
                email,
                "Thank you for contacting Cezonal",
                `Hi ${name},

Thank you for reaching out to us.

We have received your message regarding ${topic}.

Our team will review your enquiry and get back
to you as soon as possible.

Regards,
Cezonal Solutions Private Limited`
            );

            emailSent = true;

        } catch (error) {
            console.error("Contact email:", error.message);
        }

        res.json({
            success: true,
            emailSent,
            message: "Your feedback has been submitted."
        });

    } catch (error) {
        console.error("Contact:", error.message);

        res.status(500).json({
            success: false,
            message: "Unable to submit. Please try again."
        });
    }
});

// PROTECTED ADMIN READ ACCESS

function adminAuth(req, res, next) {
    if (!process.env.ADMIN_API_KEY ||
        req.headers["x-admin-key"] !== process.env.ADMIN_API_KEY) {

        return res.status(401).json({
            success: false,
            message: "Unauthorized"
        });
    }

    next();
}

// READ SUBSCRIBERS

app.get("/api/subscribers", adminAuth, async (req, res) => {
    const { data, error } = await supabase
        .from("cezonal_subscribers")
        .select("*")
        .order("id", { ascending: false })
        .limit(100);

    if (error) {
        return res.status(500).json({
            success: false,
            message: "Unable to read subscribers."
        });
    }

    res.json({ success: true, data });
});

// READ CONTACT MESSAGES

app.get("/api/contacts", adminAuth, async (req, res) => {
    const { data, error } = await supabase
        .from("cezonal_contact")
        .select("*")
        .order("id", { ascending: false })
        .limit(100);

    if (error) {
        return res.status(500).json({
            success: false,
            message: "Unable to read messages."
        });
    }

    res.json({ success: true, data });
});

// START SERVER

app.listen(PORT, "0.0.0.0", () => {
    console.log(`Cezonal server running on port ${PORT}`);
});
