// sessionManager.js
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode');
const path = require('path');
const fs = require('fs').promises;

// Initialize Maps within the session manager
const sessions = new Map();
const sessionStatus = new Map();
const qrCodes = new Map();

// Import your existing variables and functions
// You'll need to pass these as parameters or import them
let db, saveMessage, ensureDirectoryExists;

// Initialize the module with required dependencies
function initializeSessionManager(dependencies) {
    db = dependencies.db;
    saveMessage = dependencies.saveMessage;
    ensureDirectoryExists = dependencies.ensureDirectoryExists;
}

// Getter functions to access Maps from outside
function getSessions() {
    return sessions;
}

function getSessionStatus() {
    return sessionStatus;
}

function getQrCodes() {
    return qrCodes;
}

// Update session status in database
function updateSessionStatus(sessionId, user_id, name, status) {
    db.run(
        'INSERT OR REPLACE INTO whatsapp_sessions (id, user_id, name, status, last_connected) VALUES (?, ?, ?, ?, datetime("now"))',
        [sessionId, user_id, name, status],
        (err) => {
            if (err) {
                console.error('Error updating session status:', err);
            }
        }
    );
}

// Helper function to set up client event listeners
function setupClientEventListeners(client, sessionId, user_id, sessionName) {
    // QR Code generation
    client.on('qr', async (qr) => {
        console.log(`QR Code generated for session: ${sessionName}`);
        updateSessionStatus(sessionId, user_id, sessionName, 'qr_generated');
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
        updateSessionStatus(sessionId, user_id, sessionName, 'connected');
        qrCodes.delete(String(sessionId)); // Remove QR code once connected
    });

    // Authentication failure
    client.on('auth_failure', (msg) => {
        console.error(`Authentication failed for session ${sessionId}:`, msg);
        sessionStatus.set(sessionId, 'auth_failed');
        updateSessionStatus(sessionId, user_id, sessionName, 'auth_failed');
    });

    // Client disconnected
    client.on('disconnected', (reason) => {
        console.log(`Session ${sessionId} disconnected:`, reason);
        sessionStatus.set(sessionId, 'disconnected');
        updateSessionStatus(sessionId, user_id, sessionName, 'disconnected');
        // Remove from active sessions
        sessions.delete(String(sessionId));
        sessionStatus.delete(sessionId);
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
        saveMessage(sessionId, msg, mediaPath);
    });
}

// Create new WhatsApp session
async function createSession(sessionId, currentUser, sessionName = null) {
    const mediaDir = path.join(__dirname, 'media', sessionName);
    await ensureDirectoryExists(mediaDir);

    const client = new Client({
        authStrategy: new LocalAuth({ clientId: sessionName }),
        puppeteer: {
            headless: true,
            args: ['--no-sandbox', '--disable-setuid-sandbox']
        }
    });

    // Set up event listeners using the extracted function
    setupClientEventListeners(client, sessionId, currentUser, sessionName);

    sessions.set(String(sessionId), client);
    sessionStatus.set(sessionId, 'initializing');
    
    // Insert session into database
    db.run(
        'INSERT OR REPLACE INTO whatsapp_sessions (id, user_id, name, status) VALUES (?, ?, ?, ?)',
        [sessionId, currentUser, sessionName || sessionId, 'initializing'],
        (err) => {
            if (err) {
                console.error('Error inserting session into database:', err);
            }
        }
    );

    await client.initialize();
    return client;
}

// Restore connected sessions from database on server start
async function restoreConnectedSessions() {
    console.log('Restoring connected sessions from database...');
    
    try {
        // Get all connected sessions from database using sqlite3 style
        const connectedSessions = await new Promise((resolve, reject) => {
            db.all(
                'SELECT id, user_id, name, status FROM whatsapp_sessions WHERE status = ?', 
                ['connected'],
                (err, rows) => {
                    if (err) {
                        console.error('Database query error:', err);
                        reject(err);
                    } else {
                        resolve(rows || []);
                    }
                }
            );
        });

        console.log(`Found ${connectedSessions.length} connected sessions to restore`);

        for (const sessionData of connectedSessions) {
            const { id: sessionId, user_id, name: sessionName } = sessionData;
            
            try {
                console.log(`Restoring session: ${sessionName} (ID: ${sessionId})`);
                
                // Check if session is already active
                if (sessions.has(String(sessionId))) {
                    console.log(`Session ${sessionId} already exists, skipping...`);
                    continue;
                }

                const mediaDir = path.join(__dirname, 'media', sessionName);
                await ensureDirectoryExists(mediaDir);

                const client = new Client({
                    authStrategy: new LocalAuth({ clientId: sessionName }),
                    puppeteer: {
                        headless: true,
                        args: ['--no-sandbox', '--disable-setuid-sandbox']
                    }
                });

                // Set up event listeners
                setupClientEventListeners(client, sessionId, user_id, sessionName);

                // Add to sessions map before initializing
                sessions.set(String(sessionId), client);
                sessionStatus.set(sessionId, 'initializing');
                
                // Update status to initializing while connecting
                updateSessionStatus(sessionId, user_id, sessionName, 'initializing');

                // Initialize the client
                await client.initialize();
                
                console.log(`Session ${sessionName} restoration initiated`);
                
            } catch (error) {
                console.error(`Failed to restore session ${sessionId}:`, error);
                // Update status to disconnected if restoration fails
                updateSessionStatus(sessionId, user_id, sessionName, 'disconnected');
                // Remove from sessions if it was added
                sessions.delete(String(sessionId));
                sessionStatus.delete(sessionId);
            }
        }
        
        console.log('Session restoration process completed');
        
    } catch (error) {
        console.error('Error restoring connected sessions:', error);
    }
}

// Export all functions and getters
module.exports = {
    initializeSessionManager,
    createSession,
    restoreConnectedSessions,
    updateSessionStatus,
    setupClientEventListeners,
    getSessions,
    getSessionStatus,
    getQrCodes
};