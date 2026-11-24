import { db } from '../db/database.js';

export const auditController = {
  async list(req, res, query) {
    const limit = Math.min(parseInt(query.get('limit') || '50', 10), 200);
    const logs = db.getAuditLogs(limit);

    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(
      JSON.stringify({
        success: true,
        data: logs
      })
    );
  }
};
