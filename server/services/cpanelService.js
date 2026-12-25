const axios = require('axios');
const dotenv = require('dotenv');

dotenv.config();

/**
 * Optional cPanel UAPI Integration.
 * 
 * Allows programmatic database creation and user privilege assignment
 * on shared cPanel hosting environments where standard MySQL users do not have
 * global 'CREATE DATABASE' privileges.
 */
class CpanelService {
    constructor() {
        this.cpanelHost = process.env.CPANEL_HOST || '127.0.0.1';
        this.cpanelPort = process.env.CPANEL_PORT || '2083';
        this.cpanelUser = process.env.CPANEL_USER || '';
        this.apiToken = process.env.CPANEL_API_TOKEN || '';
    }

    isConfigured() {
        return Boolean(this.cpanelUser && this.apiToken && this.apiToken !== 'your_cpanel_api_token');
    }

    getAuthHeaders() {
        return {
            'Authorization': `cpanel ${this.cpanelUser}:${this.apiToken}`
        };
    }

    /**
     * Create database via cPanel UAPI: Mysql::create_database
     * @param {string} rawDbName - Name of the database without prefix (cPanel automatically adds user_ prefix)
     */
    async createDatabase(rawDbName) {
        if (!this.isConfigured()) {
            throw new Error('cPanel API credentials are not configured in .env');
        }

        const url = `https://${this.cpanelHost}:${this.cpanelPort}/execute/Mysql/create_database?name=${encodeURIComponent(rawDbName)}`;
        const res = await axios.get(url, {
            headers: this.getAuthHeaders(),
            // cPanel self-signed SSL on localhost
            httpsAgent: new (require('https').Agent)({ rejectUnauthorized: false })
        });

        if (res.data && res.data.status === 0) {
            throw new Error(`cPanel error: ${res.data.errors ? res.data.errors.join(', ') : 'Failed to create database'}`);
        }

        return res.data;
    }

    /**
     * Grant privileges to the default MySQL user for this new database
     * @param {string} fullDbName - Full database name (e.g. cpaneluser_tenant_acme)
     * @param {string} dbUser - Full database user (e.g. cpaneluser_dbuser)
     */
    async setPrivileges(fullDbName, dbUser) {
        if (!this.isConfigured()) return;

        const url = `https://${this.cpanelHost}:${this.cpanelPort}/execute/Mysql/set_privileges_on_database?database=${encodeURIComponent(fullDbName)}&user=${encodeURIComponent(dbUser)}&privileges=ALL%20PRIVILEGES`;
        const res = await axios.get(url, {
            headers: this.getAuthHeaders(),
            httpsAgent: new (require('https').Agent)({ rejectUnauthorized: false })
        });

        return res.data;
    }
}

module.exports = new CpanelService();

