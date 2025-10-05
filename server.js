// Import necessary packages
const express = require('express');
const { Pool } = require('pg');
const bodyParser = require('body-parser');
const cookieSession = require('cookie-session');
const { exec } = require('child_process');
const http = require('http'); // For SSRF vulnerability
require('dotenv').config();

// Create the Express app
const app = express();
const port = 3000;

// Set up middleware
app.use(express.static('public')); // Serve static files from the 'public' directory
app.use(bodyParser.urlencoded({ extended: true }));
app.use(cookieSession({
    name: 'session',
    keys: ['aVerySecretKeyYouShouldChange'], // Secret key for session signing
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
}));

// Set up PostgreSQL connection pool
const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_DATABASE,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT,
});

// --- Vulnerable Endpoints ---

// 1. Reflected XSS (GET)
app.get('/xss-get', (req, res) => {
    const query = req.query.q || '';
    // VULNERABILITY: User input is directly embedded into the HTML without sanitization.
    res.send(`
        <h1>Search Results</h1>
        <p>You searched for: ${query}</p>
        <p>Try searching for: &lt;script&gt;alert('XSS')&lt;/script&gt;</p>
        <a href="/xss.html">Back</a>
    `);
});

// 2. Stored XSS (POST)
let comments = ['This is the first comment.'];
app.post('/xss-post', (req, res) => {
    const { comment } = req.body;
    // VULNERABILITY: Storing user input without sanitizing it.
    if (comment) {
        comments.push(comment);
    }
    let commentsHtml = comments.map(c => `<div class="comment">${c}</div>`).join('');
    res.send(`
        <h1>Guestbook</h1>
        ${commentsHtml}
        <p>Your comment was added. <a href="/xss.html">Go back</a> to see it.</p>
    `);
});

// Endpoint to view stored comments
app.get('/comments', (req, res) => {
    let commentsHtml = comments.map(c => `<div class="comment">${c}</div>`).join('');
    res.send(`<h1>Guestbook Comments</h1>${commentsHtml}`);
});


// 3. SQL Injection (POST)
app.post('/login', async (req, res) => {
    const { username, password } = req.body;
    // VULNERABILITY: User input is concatenated directly into the SQL query.
    const query = `SELECT * FROM users WHERE username = '${username}' AND password = '${password}'`;
    console.log('Executing vulnerable query:', query);
    try {
        const result = await pool.query(query);
        if (result.rows.length > 0) {
            res.send('<h1>Login Successful!</h1><p>Welcome, admin.</p><a href="/sqli.html">Back</a>');
        } else {
            res.send('<h1>Login Failed</h1><p>Invalid credentials.</p><a href="/sqli.html">Back</a>');
        }
    } catch (err) {
        res.status(500).send(`<h1>Database Error</h1><p>${err.message}</p>`);
    }
});

// 4. OS Command Injection (POST)
app.post('/ping', (req, res) => {
    const { ip } = req.body;
    // VULNERABILITY: User input is passed directly to a shell command.
    exec(`ping -c 4 ${ip}`, (error, stdout, stderr) => {
        if (error) {
            res.send(`<pre>Error: ${error.message}</pre><a href="/cmd_injection.html">Back</a>`);
            return;
        }
        res.send(`<pre>${stdout}${stderr}</pre><a href="/cmd_injection.html">Back</a>`);
    });
});

// 5. Cross-Site Request Forgery (CSRF)
// Endpoint to show the form
app.get('/update-email', (req, res) => {
    // Simulate being logged in
    if (!req.session.email) {
        req.session.email = 'user@example.com';
    }
    res.send(`
        <h1>Update Your Email</h1>
        <p>Your current email is: ${req.session.email}</p>
        <form action="/update-email" method="POST">
            <input type="email" name="email" value="hacker@evil.com">
            <!-- VULNERABILITY: No CSRF token! -->
            <button type="submit">Update</button>
        </form>
    `);
});
// Endpoint to handle the form submission (GET or POST)
app.all('/update-email', (req, res) => {
    const newEmail = req.body.email || req.query.email;
    if (newEmail) {
        req.session.email = newEmail;
        res.send(`<h1>Email Updated!</h1><p>Your new email is: ${req.session.email}</p><a href="/csrf.html">Back</a>`);
    } else {
        res.redirect('/update-email');
    }
});

// 6. Server-Side Request Forgery (SSRF)
app.post('/fetch-url', (req, res) => {
    const { url } = req.body;
    // VULNERABILITY: The server makes an HTTP request to any URL provided by the user.
    // This could be an internal service or a local file.
    http.get(url, (response) => {
        let data = '';
        response.on('data', (chunk) => { data += chunk; });
        response.on('end', () => {
            res.send(`<h1>Content from ${url}</h1><pre>${data.replace(/</g, "&lt;")}</pre><a href="/ssrf.html">Back</a>`);
        });
    }).on('error', (err) => {
        res.send(`<h1>Error</h1><p>${err.message}</p><a href="/ssrf.html">Back</a>`);
    });
});


// Start the server
app.listen(port, () => {
    console.log(`Vulnerable app listening at http://localhost:${port}`);
});
