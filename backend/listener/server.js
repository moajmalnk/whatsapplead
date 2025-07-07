const express = require('express');
const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const qrcode = require('qrcode');
const sqlite3 = require('sqlite3').verbose();
const fs = require('fs').promises;

const path = require('path');
const cors = require('cors');
const authenticateJWT = require('./authMiddleware');
const sessionManager = require('./sessionManager');

const app = express();
app.use(express.json());
// app.use(cors());
app.use(cors({
    origin: 'http://localhost:3000', // allow Next.js frontend
    methods: ['GET'],
    credentials: true
  }));

// Store active sessions
const sessions = sessionManager.getSessions();
const sessionStatus = sessionManager.getSessionStatus();
const qrCodes = sessionManager.getQrCodes();

// Initialize SQLite database
const db = new sqlite3.Database('app.db');

// Ensure media directories exist
async function ensureDirectoryExists(dirPath) {
    try {
        await fs.access(dirPath);
    } catch {
        await fs.mkdir(dirPath, { recursive: true });
    }
}

sessionManager.initializeSessionManager({
    db,
    sessions,
    sessionStatus,
    qrCodes,
    saveMessage,
    ensureDirectoryExists
});

// Save message to database
async function saveMessage(sessionId, msg, mediaPath = null) {
    try {
        const stmt = db.prepare(`
            INSERT OR IGNORE INTO messages (
                session_id, message_id, from_number, to_number, body, type, 
                timestamp, is_group_msg, group_name, sender_name, media_path, from_me, direction
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        const direction = msg.fromMe ? 'sent' : 'received';

        let contact, chat;
        try {
            contact = await msg.getContact();
            chat = await msg.getChat();
        } catch (err) {
            console.error('Error fetching contact or chat:', err);
            contact = { name: '', pushname: '', number: '' };
            chat = { name: '' };
        }

        stmt.run(
            sessionId,
            msg.id._serialized,
            msg.from.replace('@c.us', '').replace('@g.us', ''),
            msg.to.replace('@c.us', '').replace('@g.us', ''),
            msg.body || '',
            msg.type,
            msg.timestamp,
            msg.from.includes('@g.us') ? 1 : 0,
            chat.name,
            contact.name || contact.pushname || contact.number,
            mediaPath,
            msg.fromMe ? 1 : 0,
            direction,
            (err) => {
                if (err) {
                    console.error('Error inserting message:', err);
                }
            }
        );

        stmt.finalize();
    } catch (err) {
        console.error('Unexpected error in saveMessage:', err);
    }
}


// Update session status in database
function updateSessionStatus(sessionId,user_id,name, status) {
    db.run(
        'INSERT OR REPLACE INTO whatsapp_sessions (id,user_id,name, status, last_connected) VALUES (?,?,?, ?, datetime("now"))',
        [sessionId, user_id,name,status]
    );
}

// Create new WhatsApp session
async function createSession(sessionId,currentUser, sessionName = null) {
    // if (sessions.has(sessionId)) {
    //     throw new Error('Session already exists');
    // }

    const mediaDir = path.join(__dirname, 'media', sessionName);
    await ensureDirectoryExists(mediaDir);

    const client = new Client({
        authStrategy: new LocalAuth({ clientId: sessionName }),
        puppeteer: {
            headless: true,
            args: ['--no-sandbox', '--disable-setuid-sandbox']
        }
    });

    // QR Code generation
    client.on('qr', async (qr) => {
        console.log(`QR Code generated for session: ${sessionName}`);
        updateSessionStatus(sessionId,currentUser,sessionName,  'qr_generated');
        try {
            const qrCodeDataURL = await qrcode.toDataURL(qr);
            qrCodes.set(String(sessionId), qrCodeDataURL);
        } catch (err) {
            console.error('QR code generation failed:', err);
        }
    });

    // Client ready
    client.on('ready', () => {
        console.log(`WhatsApp session ${sessionId} is ready!`);
        sessionStatus.set(sessionId, 'connected');
        updateSessionStatus(sessionId,currentUser,sessionName, 'connected');
        qrCodes.delete(String(sessionId)); // Remove QR code once connected
    });

    // Authentication failure
    client.on('auth_failure', (msg) => {
        console.error(`Authentication failed for session ${sessionId}:`, msg);
        sessionStatus.set(sessionId, 'auth_failed');
        updateSessionStatus(sessionId,currentUser,sessionName,  'auth_failed');
    });

    // Client disconnected
    client.on('disconnected', (reason) => {
        console.log(`Session ${sessionId} disconnected:`, reason);
        sessionStatus.set(sessionId, 'disconnected');
        updateSessionStatus(sessionId,currentUser,sessionName,  'disconnected');
    });

    // Handle all message creations (both received and sent)
    client.on('message_create', async (msg) => {
        if (msg.from === 'status@broadcast') {
            return;
        }
        const messageDirection = msg.fromMe ? 'sent' : 'received';
        console.log(`Message ${messageDirection} in session ${sessionId}:`, msg.body);
        
        let mediaPath = null;
        
        // Handle media messages
        if (msg.hasMedia) {
            try {
                const media = await msg.downloadMedia();
                const mediaDir = path.join(__dirname, 'media', sessionName);
                const fileName = `${msg.id._serialized}_${msg.type}.${media.mimetype.split('/')[1]}`;
                console.log(`Media saved: ${fileName}`);
                mediaPath = path.join(mediaDir, fileName);
                
                await fs.writeFile(mediaPath, media.data, 'base64');
                console.log(`Media saved: ${mediaPath}`);
                mediaPath =  `${sessionName}/${fileName}`;
            } catch (err) {
                console.error('Failed to save media:', err);
            }
        }
        
        // Save message to database (both sent and received)
        saveMessage(sessionId, msg,mediaPath);
    });

    sessions.set(String(sessionId), client);
    sessionStatus.set(sessionId, 'initializing');
    
    // Insert session into database
    db.run(
        'INSERT OR REPLACE INTO whatsapp_sessions (id,user_id, name, status) VALUES (?, ?, ?, ?)',
        [sessionId,currentUser, sessionName || sessionId, 'initializing']
    );

    await client.initialize();
    return client;
}


// Create new session
app.post('/api/sessions', authenticateJWT, async (req, res) => {
    try {
        const currentUser = req.user?.user_id;
        const rawUserName = req.user?.user_name || 'unknown';
        const userName = rawUserName.trim().toLowerCase().replace(/\s+/g, '_').replace(/[^\w\-]/g, '');
        const sessionName = `${currentUser}_web_${userName}_session`;
        const status = 'initializing';

        // Check if a session already exists for this user
        const selectQuery = `
            SELECT id, user_id, name, status 
            FROM whatsapp_sessions 
            WHERE user_id = ?
        `;

        db.get(selectQuery, [currentUser], (err, row) => {
            if (err) {
                console.error('DB Select Error:', err);
                return res.status(500).json({ error: 'Database error during select' });
            }

            if (row) {
                // Session already exists — return it
                createSession(row.id, currentUser, sessionName).catch(console.error);

                return res.json({
                    success: true,
                    message: 'Session already exists',
                    id: row.id,
                    name: row.name,
                    status: row.status,
                    user_id: row.user_id,
                    createdBy: row.user_id
                });
            }

            // No session found, insert new one
            const insertQuery = `
                INSERT INTO whatsapp_sessions (user_id, name, status)
                VALUES (?, ?, ?)
            `;

            db.run(insertQuery, [currentUser, sessionName, status], function (insertErr) {
                if (insertErr) {
                    console.error('DB Insert Error:', insertErr);
                    return res.status(500).json({ error: 'Database error during insert' });
                }

                const sessionId = this.lastID;

                // Trigger session creation logic
                createSession(sessionId, currentUser, sessionName).catch(console.error);

                return res.json({
                    success: true,
                    message: 'Session created successfully',
                    id: sessionId,
                    name: sessionName,
                    status,
                    user_id: currentUser,
                    user_name: rawUserName,
                    createdBy: currentUser
                });
            });
        });

    } catch (error) {
        console.error('Unexpected Error:', error);
        res.status(500).json({ error: error.message });
    }
});


// Get QR code for session
app.get('/api/sessions/:sessionId/qr',authenticateJWT, (req, res) => {
    const { sessionId } = req.params;

    const qrCode = qrCodes.get(String(sessionId));

    if (!qrCode) {
        return res.status(404).json({ error: 'QR code not available or session already connected' });
    }
    
    res.json({ qr_code: qrCode });
});

// Get session status
app.get('/api/sessions/:sessionId/status', (req, res) => {
    const { sessionId } = req.params;
    
    const status = sessionStatus.get(sessionId) || 'not_found';
    res.json({ sessionId, status });
});

// Get all sessions
app.get('/api/sessions', (req, res) => {
    db.all('SELECT * FROM whatsapp_sessions ORDER BY created_at DESC', (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ sessions: rows });
    });
});

// Send message
app.post('/api/sessions/:sessionId/send', async (req, res) => {
    try {
        const { sessionId } = req.params;
        const { to, message } = req.body;
        
        const client = sessions.get(sessionId);
        if (!client) {
            return res.status(404).json({ error: 'Session not found' });
        }
        
        if (sessionStatus.get(sessionId) !== 'connected') {
            return res.status(400).json({ error: 'Session not connected' });
        }
        
        const result = await client.sendMessage(to, message);
        res.json({ success: true, messageId: result.id._serialized });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get messages for a session
app.get('/api/sessions/:sessionId/messages', (req, res) => {
    const { sessionId } = req.params;
    const { limit = 50, offset = 0 } = req.query;
    
    db.all(
        'SELECT * FROM messages WHERE session_id = ? ORDER BY timestamp DESC LIMIT ? OFFSET ?',
        [sessionId, parseInt(limit), parseInt(offset)],
        (err, rows) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            res.json({ messages: rows });
        }
    );
});

app.get('/api/sessions/:sessionId/stream', async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*'); // Or specify your frontend domain
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Cache-Control');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.flushHeaders();

    const { sessionId } = req.params;
    const client = sessions.get(String(sessionId));

    if (!client) {
        res.write(`data: ${JSON.stringify({ error: 'Session not found' })}\n\n`);
        return res.end();
    }

    // Fetch session data from database
    let sessionName = sessionId; // fallback to sessionId if not found in DB
    try {
        const sessionData = await new Promise((resolve, reject) => {
            db.get('SELECT name FROM whatsapp_sessions WHERE id = ?', [sessionId], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });
        if (sessionData) sessionName = sessionData.name;
        
    } catch (error) {
        console.error('Error fetching session from database:', error);
        // Continue with sessionId as fallback
    }

    res.write(`data: ${JSON.stringify({ type: 'connected', session_name: sessionName })}\n\n`);

    const messageHandler = async (msg) => {
        try {
            const contact = await msg.getContact();
            const chat = await msg.getChat();

            let mediaPath = null;
            if (msg.hasMedia) {
                const media = await msg.downloadMedia();
                // const mediaDir = path.join(__dirname, 'media', sessionName); // Use sessionName instead of sessionId
                const fileName = `${msg.id._serialized}_${msg.type}.${media.mimetype.split('/')[1]}`;
                mediaPath = `${sessionName}/${fileName}`; // Use sessionName for URL path
            }
            
            if (msg.from === 'status@broadcast') {
                return;
            }
            
            const messageData = {
                type: msg.type,
                session_id: sessionId,
                session_name: sessionName, // Include session name in response
                message_id: msg.id._serialized,
                from_number: msg.from.replace('@c.us', '').replace('@g.us', ''),
                to_number: msg.to.replace('@c.us', '').replace('@g.us', ''),
                body: msg.body || '',
                message_type: msg.type,
                timestamp: msg.timestamp,
                is_group_msg: msg.from.includes('@g.us') ? 1 : 0,
                group_name: chat.name, //|| msg.from.includes('@g.us') ? msg.from : null,
                sender_name: contact.name || contact.pushname || contact.number,
                media_path: mediaPath,
                from_me: msg.fromMe ? 1 : 0,
                direction: msg.fromMe ? 'sent' : 'received'
            };
            
            res.write(`data: ${JSON.stringify(messageData)}\n\n`);
        } catch (error) {
            console.error('Error processing message:', error);
            res.write(`data: ${JSON.stringify({ type: 'error', message: 'Error processing message' })}\n\n`);
        }
    };

    client.on('message_create', messageHandler);
    req.on('close', () => {
        res.end();
    });
});


// Delete session
app.delete('/api/sessions/:sessionId', async (req, res) => {
    try {
        const { sessionId } = req.params;
        
        const client = sessions.get(sessionId);
        if (client) {
            await client.destroy();
            sessions.delete(sessionId);
        }
        
        sessionStatus.delete(sessionId);
        qrCodes.delete(String(sessionId));
        
        // Update database
        db.run('UPDATE whatsapp_sessions SET status = ? WHERE id = ?', ['deleted', sessionId]);
        
        res.json({ success: true, message: 'Session deleted successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get media file
app.get('/api/media/:sessionId/:filename', async (req, res) => {
    try {
        const { sessionId, filename } = req.params;
        const filePath = path.join(__dirname, 'media', sessionId, filename);
        
        await fs.access(filePath);
        res.sendFile(filePath);
    } catch (error) {
        res.status(404).json({ error: 'File not found' });
    }
});

// Health check
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'ok', 
        activeSessions: sessions.size,
        timestamp: new Date().toISOString()
    });
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Something went wrong!' });
});

async function startServer() {
    try {
        console.log('Initializing server...');

        
        // Restore connected sessions from database
        console.log('Starting session restoration...');
        await sessionManager.restoreConnectedSessions();
        
        const PORT = process.env.PORT || 3000;
        app.listen(PORT, () => {
            console.log(`WhatsApp Multi-Session Backend running on port ${PORT}`);
            console.log(`Available endpoints:`);
            console.log(`  POST /api/sessions - Create new session`);
            console.log(`  GET /api/sessions - Get all sessions`);
            console.log(`  GET /api/sessions/:id/qr - Get QR code`);
            console.log(`  GET /api/sessions/:id/status - Get session status`);
            console.log(`  GET /api/sessions/:id/stream - Stream messages (SSE)`);
            console.log(`  GET /api/sessions/:id/messages - Get messages`);
            console.log(`  POST /api/sessions/:id/send - Send message`);
            console.log(`  DELETE /api/sessions/:id - Delete session`);
        });
        
    } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
}


// Graceful shutdown
process.on('SIGINT', async () => {
    console.log('Shutting down...');
    
    // Close all sessions
    for (const [sessionId, client] of sessions) {
        try {
            await client.destroy();
            console.log(`Session ${sessionId} closed`);
        } catch (err) {
            console.error(`Error closing session ${sessionId}:`, err);
        }
    }
    
    // Close database
    db.close((err) => {
        if (err) {
            console.error('Error closing database:', err);
        } else {
            console.log('Database connection closed');
        }
        process.exit(0);
    });
});

startServer().catch(console.error);