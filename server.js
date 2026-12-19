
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

const SERVER_VERSION = "1.0.2";

// REQUEST LOGS

app.use((req, res, next) => {
    console.log(
        `[REQUEST] ${req.method} ${req.path}`
    );
    next();
});

// EMAIL VALIDATION

const validEmail = email =>
    typeof email === "string" &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

// RESEND EMAIL FUNCTION

async function sendEmail(to, subject, message) {

    console.log("[EMAIL] Preparing email");
    console.log("[EMAIL] Sender:", FROM_EMAIL);
    console.log("[EMAIL] Subject:", subject);

    if (!process.env.RESEND_API_KEY) {
        throw new Error("RESEND_API_KEY is missing");
    }

    if (!FROM_EMAIL) {
        throw new Error("FROM_EMAIL is missing");
    }

    try {

        console.log("[RESEND] Sending request...");

        const { data, error } = await resend.emails.send({
            from: FROM_EMAIL,
            to: [to],
            subject,
            text: message
        });

        if (error) {

            console.error("[RESEND FAILED]", {
                name: error.name,
                message: error.message,
                statusCode: error.statusCode
            });

            throw new Error(error.message);
        }

        if (!data || !data.id) {
            throw new Error("Resend returned no email ID");
        }

        console.log("[EMAIL SUCCESS]");
        console.log("[EMAIL ID]", data.id);

        return data;

    } catch (error) {

        console.error("[EMAIL ERROR]", error.message);

        throw error;
    }
}

// SERVER STATUS

app.get("/", (req, res) => {
    res.json({
        success: true,
        message: "Cezonal server is running",
        version: SERVER_VERSION
    });
});

// EMAIL SUBSCRIPTION

app.post("/api/subscribe", async (req, res) => {

    console.log("[SUBSCRIBE] Request received");

    try {

        const email = String(req.body.email || "")
            .trim().toLowerCase();

        if (!validEmail(email)) {

            console.warn("[SUBSCRIBE] Invalid email");

            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address."
            });
        }

        console.log("[SUBSCRIBE] Email validated");
        console.log("[SUPABASE] Saving subscriber...");

        const { error } = await supabase
            .from("cezonal_subscribers")
            .insert({
                email: { email }
            });

        if (error) {

            console.error("[SUPABASE FAILED]", {
                code: error.code,
                message: error.message
            });

            throw error;
        }

        console.log("[SUPABASE] Subscriber saved");

        let emailSent = false;
        let emailId = null;

        try {

            const result = await sendEmail(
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
            emailId = result.id;

            console.log("[SUBSCRIBE] Welcome email accepted by Resend");

        } catch (error) {

            console.error(
                "[SUBSCRIBE] Welcome email failed:",
                error.message
            );
        }

        console.log("[SUBSCRIBE] Completed", {
            saved: true,
            emailSent,
            emailId
        });

        res.json({
            success: true,
            emailSent,
            message: "Successfully subscribed!"
        });

    } catch (error) {

        console.error(
            "[SUBSCRIBE ERROR]",
            error.message
        );

        res.status(500).json({
            success: false,
            message: "Unable to subscribe. Please try again."
        });
    }
});

// CONTACT FORM

app.post("/api/contact", async (req, res) => {

    console.log("[CONTACT] Request received");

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

            console.warn("[CONTACT] Validation failed");

            return res.status(400).json({
                success: false,
                message: "Please complete all required fields."
            });
        }

        console.log("[CONTACT] Validation successful");
        console.log("[SUPABASE] Saving contact message...");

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

        if (error) {

            console.error("[SUPABASE CONTACT FAILED]", {
                code: error.code,
                message: error.message
            });

            throw error;
        }

        console.log("[SUPABASE] Contact message saved");

        let emailSent = false;
        let emailId = null;

        try {

            const result = await sendEmail(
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
            emailId = result.id;

            console.log("[CONTACT] Email accepted by Resend");

        } catch (error) {

            console.error(
                "[CONTACT] Email failed:",
                error.message
            );
        }

        console.log("[CONTACT] Completed", {
            saved: true,
            emailSent,
            emailId
        });

        res.json({
            success: true,
            emailSent,
            message: "Your feedback has been submitted."
        });

    } catch (error) {

        console.error(
            "[CONTACT ERROR]",
            error.message
        );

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

        console.error("[READ SUBSCRIBERS ERROR]", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to read subscribers."
        });
    }

    res.json({
        success: true,
        data
    });
});

// READ CONTACT MESSAGES

app.get("/api/contacts", adminAuth, async (req, res) => {

    const { data, error } = await supabase
        .from("cezonal_contact")
        .select("*")
        .order("id", { ascending: false })
        .limit(100);

    if (error) {

        console.error("[READ CONTACTS ERROR]", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to read messages."
        });
    }

    res.json({
        success: true,
        data
    });
});

// START SERVER

app.listen(PORT, "0.0.0.0", () => {

    console.log("================================");
    console.log("CEZONAL SERVER STARTED");
    console.log("================================");

    console.log("[SERVER] Version:", SERVER_VERSION);
    console.log("[SERVER] Port:", PORT);

    console.log(
        "[CONFIG] SUPABASE_URL:",
        process.env.SUPABASE_URL ? "Configured" : "Missing"
    );

    console.log(
        "[CONFIG] SUPABASE_SERVICE_ROLE_KEY:",
        process.env.SUPABASE_SERVICE_ROLE_KEY
            ? "Configured"
            : "Missing"
    );

    console.log(
        "[CONFIG] RESEND_API_KEY:",
        process.env.RESEND_API_KEY
            ? "Configured"
            : "Missing"
    );

    console.log(
        "[CONFIG] FROM_EMAIL:",
        FROM_EMAIL || "Missing"
    );

    console.log("================================");
});
