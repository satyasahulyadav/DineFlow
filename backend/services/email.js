import nodemailer from 'nodemailer';

const requiredSettings = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM'];

export function createEmailTransporter() {
    const missingSettings = requiredSettings.filter(name => !process.env[name]);

    if (missingSettings.length) {
        throw new Error(`Missing email settings: ${missingSettings.join(', ')}`);
    }

    const port = Number(process.env.SMTP_PORT || 587);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error('SMTP_PORT must be a valid port number');
    }

    return nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS
        }
    });
}
