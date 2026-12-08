'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Truncates active *.log files (safe while Winston holds open handles on Windows)
 * and removes rotated log archives in LOG_DIR (default: backend/logs).
 */
function clearLogs() {
  const logsDir = process.env.LOG_DIR
    ? path.resolve(process.env.LOG_DIR)
    : path.resolve(__dirname, '..', 'logs');

  if (!fs.existsSync(logsDir)) {
    console.log(`Logs directory does not exist: ${logsDir}`);
    return;
  }

  const entries = fs.readdirSync(logsDir, { withFileTypes: true });
  let truncatedCount = 0;
  let removedCount = 0;

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const filePath = path.join(logsDir, entry.name);

    if (entry.name.endsWith('.log')) {
      fs.truncateSync(filePath, 0);
      truncatedCount += 1;
    } else if (entry.name.includes('.log.') || entry.name.endsWith('.gz')) {
      fs.rmSync(filePath, { force: true });
      removedCount += 1;
    }
  }

  console.log(
    `Cleared logs in ${logsDir} (truncated: ${truncatedCount}, removed rotated: ${removedCount}).`,
  );
}

clearLogs();
