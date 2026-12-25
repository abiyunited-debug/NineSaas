const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');
const fs = require('fs');

dotenv.config();

const app = express();

const corsOptions = {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-auth-token', 'x-access-token', 'x-authorization', 'x-sync-token']
};

app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, x-auth-token, x-access-token, x-authorization, x-sync-token');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
});

app.disable('x-powered-by');
app.use(cors(corsOptions));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Sanitize HTTP 500 error responses
const SENSITIVE_DB_ERROR_REGEX = /max_user_connections|Access denied for user|Unknown column|Table\s+'.*'\s+doesn't exist|You have an error in your SQL syntax|ER_[A-Z0-9_]+|FOREIGN KEY|CONSTRAINT|ECONNREFUSED|PROTOCOL_CONNECTION_LOST|eninteqx_|@[`'"]?localhost[`'"]?/i;
app.use((req, res, next) => {
    const origJson = res.json.bind(res);
    res.json = function (body) {
        if (res.statusCode >= 500 && body && typeof body === 'object') {
            const rawText = `${body.error || ''} ${body.message || ''} ${body.detail || ''}`;
            if (SENSITIVE_DB_ERROR_REGEX.test(rawText)) {
                console.error(`[INTERNAL 500 MASKED] ${req.method} ${req.originalUrl}:`, rawText);
                const safeMsg = 'A temporary server error occurred. Please try again.';
                const cleanBody = { ...body };
                if (cleanBody.error) cleanBody.error = safeMsg;
                if (cleanBody.message && SENSITIVE_DB_ERROR_REGEX.test(cleanBody.message)) cleanBody.message = safeMsg;
                if (cleanBody.detail) delete cleanBody.detail;
                return origJson(cleanBody);
            }
        }
        return origJson(body);
    };
    next();
});

// Support cPanel subpath mounting (e.g. /nineapp/api/... -> /api/...)
app.use((req, res, next) => {
    if (req.url.startsWith('/nineapp/api')) {
        req.url = req.url.replace(/^\/nineapp/, '');
    }
    next();
});

// Initialize NineSaaS Master Database & Super Admin
const { initMasterDatabase } = require('./scripts/init_master_db');
initMasterDatabase().catch(err => console.warn('[NINESAAS STARTUP] Master DB notice:', err.message));

// 1. Public SaaS Platform Routes (Registration, Subdomain Check, SuperAdmin)
app.use('/api/saas', require('./routes/saasRoutes'));

// 2. Multi-Tenant Subdomain Resolver + License + JWT Auth
const { subdomainResolver } = require('./middleware/subdomainResolver');
const { licenseMiddleware } = require('./middleware/licenseMiddleware');
const authMiddleware = require('./middleware/authMiddleware');
app.use('/api', subdomainResolver);
app.use('/api', licenseMiddleware);
app.use('/api', authMiddleware);

// 3. Core Shared Tenant Routes (Unified Login & License)
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/license', require('./routes/licenseRoutes'));

// 4. Auto-Mount ALL Registered NineSaaS Plugin Apps (/api/inv, /api/bmg, /api/hr, ...)
const { getPluginAppsToMount, requireAppType } = require('./apps/registry');
for (const appDef of getPluginAppsToMount()) {
    app.use(`/api${appDef.apiPrefix}`, requireAppType(appDef.id), appDef.mountRoutes());
    console.log(`[NINESAAS] Mounted plugin '${appDef.shortName}' (${appDef.id}) at /api${appDef.apiPrefix}`);
}

// 4B. Backward-compatible alias for ZKTeco Local Bridge Agent (.exe) which posts to /api/attendance/bridge/*
const hrBridge = require('./apps/hr/controllers/bridgeController');
app.get('/api/attendance/bridge/download', hrBridge.downloadBridgeAgent);
app.post('/api/attendance/bridge/ping', hrBridge.bridgePing);
app.post('/api/attendance/bridge/sync', hrBridge.bridgeSyncPunches);
app.post('/api/attendance/bridge/sync-users', hrBridge.bridgeSyncUsers);
app.get('/api/attendance/bridge/commands/pending', hrBridge.bridgeGetPendingCommands);
app.post('/api/attendance/bridge/commands/:id/result', hrBridge.bridgeReportCommandResult);

// Health Check
app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'NineSaaS Multi-App Cloud Platform' }));

// Serve built client/dist static files
const candidateDistPaths = [
    path.join(__dirname, '../client/dist'),
    path.join(__dirname, 'dist'),
    path.join(__dirname, 'public')
];
const clientDist = candidateDistPaths.find(p => fs.existsSync(p) && fs.existsSync(path.join(p, 'index.html')));
if (clientDist) {
    app.use('/nineapp', express.static(clientDist));
    app.use(express.static(clientDist, {
        setHeaders: (res, filePath) => {
            if (filePath.endsWith('sw.js') || filePath.endsWith('index.html')) {
                res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            }
        }
    }));
    app.use((req, res, next) => {
        if (req.method === 'GET' && !req.path.startsWith('/api')) {
            if (/\.(js|mjs|css|png|jpg|jpeg|gif|svg|ico|json|webmanifest|woff|woff2|ttf|eot|map)$/i.test(req.path)) {
                return res.status(404).send('Asset not found');
            }
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            return res.sendFile(path.join(clientDist, 'index.html'));
        }
        next();
    });
} else {
    app.get('/', (req, res) => res.send('NineSaaS Multi-App Cloud Platform API Running (run `npm run build` in client first)'));
}

const PORT = process.env.PORT || 5010;
const isPassengerOrCpanel = Boolean(
    process.env.PASSENGER_APP_ENV ||
    process.env.IN_PASSENGER ||
    isNaN(Number(PORT)) ||
    process.platform === 'linux' ||
    process.env.ENABLE_HTTPS === 'false'
);

if (isPassengerOrCpanel) {
    app.listen(PORT, () => console.log(`NineSaaS Server running on port ${PORT}`));
} else {
    const http = require('http');
    const https = require('https');
    const net = require('net');
    const { getOrCreateSslCert, getNetworkIps } = require('./config/ssl');

    async function startLocalDevServer() {
        try {
            const ssl = await getOrCreateSslCert();
            if (!ssl || !ssl.key || !ssl.cert) {
                app.listen(PORT, '0.0.0.0', () => {
                    console.log(`NineSaaS HTTP Server running on http://0.0.0.0:${PORT}`);
                });
                return;
            }

            const sslOptions = { key: ssl.key, cert: ssl.cert };
            const httpServer = http.createServer(app);
            const httpsServer = https.createServer(sslOptions, app);

            const server = net.createServer((socket) => {
                socket.once('data', (buf) => {
                    socket.pause();
                    socket.unshift(buf);
                    if (buf[0] === 22) {
                        httpsServer.emit('connection', socket);
                    } else {
                        httpServer.emit('connection', socket);
                    }
                    process.nextTick(() => socket.resume());
                });
                socket.on('error', () => {});
            });

            server.on('error', (err) => {
                if (err.code === 'EADDRINUSE') {
                    console.log(`Port ${PORT} is temporarily busy (socket releasing). Retrying in 1.5s...`);
                    setTimeout(() => {
                        try { server.close(); } catch (_) {}
                        server.listen(PORT, '0.0.0.0');
                    }, 1500);
                } else {
                    console.error('[SERVER ERROR]', err.message);
                    process.exit(1);
                }
            });

            server.listen(PORT, '0.0.0.0', () => {
                const networkIps = getNetworkIps().filter(ip => ip !== '127.0.0.1');
                console.log(`\n=== NineSaaS Multi-App Cloud Platform Running ===`);
                console.log(`-> Local HTTPS: https://localhost:${PORT}`);
                console.log(`-> Local HTTP:  http://localhost:${PORT}`);
                networkIps.forEach(ip => {
                    console.log(`-> LAN HTTPS:   https://${ip}:${PORT}`);
                });
                console.log(`Apps Mounted : Nine Inventory (/api/inv) • Nine BMG (/api/bmg) • Nine HR (/api/hr)\n`);
            });
        } catch (err) {
            app.listen(PORT, '0.0.0.0', () => {
                console.log(`Fallback HTTP Server running on port ${PORT}`);
            });
        }
    }

    startLocalDevServer();
}

module.exports = app;
