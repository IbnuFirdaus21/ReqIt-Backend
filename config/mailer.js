import nodemailer from 'nodemailer';

// Memakai akun Gmail biasa. MAIL_PASS diisi App Password (16 huruf), bukan password Gmail.
const mailUser = process.env.MAIL_USER?.trim();
const mailPass = process.env.MAIL_PASS?.replace(/\s+/g, '');

const transporter = mailUser && mailPass
    ? nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: { user: mailUser, pass: mailPass },
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 15_000
    })
    : null;

const isMailConfigured = () => transporter !== null;

const sendMail = ({ to, subject, text }) =>
    transporter.sendMail({ from: { name: 'ReqIt', address: mailUser }, to, subject, text });

export { isMailConfigured, sendMail };
