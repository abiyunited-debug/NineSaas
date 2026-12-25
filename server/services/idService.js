const pool = require('../config/db');

/**
 * Generates a formatted ID like PREFIX-001
 * @param {string} table - The table name
 * @param {string} prefix - The prefix (e.g., 'TIK')
 * @param {number} padding - Number of digits to pad with (default 3)
 */
async function generateFormattedId(table, prefix, padding = 3) {
    try {
        const query = `SELECT MAX(CAST(SUBSTRING(id, ${prefix.length + 2}) AS UNSIGNED)) AS maxId FROM ${table} WHERE id LIKE '${prefix}-%'`;
        const [[{ maxId }]] = await pool.query(query);
        const nextNum = (maxId || 0) + 1;
        return `${prefix}-${String(nextNum).padStart(padding, '0')}`;
    } catch (error) {
        console.error(`Error generating ID for ${table}:`, error);
        throw error;
    }
}

module.exports = { generateFormattedId };
