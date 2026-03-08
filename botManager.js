const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

// Stocke les processus actifs en mémoire
const runningBots = new Map(); // botId -> { process, logs[] }

/**
 * Lance un bot Discord dans un processus séparé
 */
async function spawnBot(botId, token, name, color) {
  return new Promise((resolve, reject) => {
    // Tue l'ancien processus si existant
    if (runningBots.has(botId)) {
      stopBot(botId);
    }

    const botScript = path.join(__dirname, 'botTemplate.js');
    const env = {
      ...process.env,
      BOT_TOKEN: token,
      BOT_NAME: name,
      BOT_COLOR: color || '#8b5cf6',
      BOT_ID: botId
    };

    const proc = spawn('node', [botScript], { env, stdio: 'pipe' });
    const logs = [];

    const addLog = (msg) => {
      const entry = { time: new Date().toISOString(), msg: msg.toString().trim() };
      logs.push(entry);
      if (logs.length > 200) logs.shift(); // garde les 200 derniers logs
    };

    proc.stdout.on('data', (data) => addLog(`[INFO] ${data}`));
    proc.stderr.on('data', (data) => addLog(`[ERROR] ${data}`));

    proc.on('exit', (code) => {
      addLog(`[SYSTEM] Bot arrêté (code: ${code})`);
    });

    runningBots.set(botId, { process: proc, logs });

    // Attend 3 secondes pour vérifier que le bot a démarré
    setTimeout(() => {
      if (proc.exitCode !== null && proc.exitCode !== 0) {
        reject(new Error(`Le bot a crashé au démarrage (code ${proc.exitCode})`));
      } else {
        resolve();
      }
    }, 3000);
  });
}

/**
 * Arrête un bot
 */
function stopBot(botId) {
  const entry = runningBots.get(botId);
  if (entry) {
    try { entry.process.kill('SIGTERM'); } catch (e) {}
    runningBots.delete(botId);
  }
}

/**
 * Redémarre un bot
 */
async function restartBot(botId, token, name, color) {
  stopBot(botId);
  await new Promise(r => setTimeout(r, 1000));
  await spawnBot(botId, token, name, color);
}

/**
 * Retourne le statut d'un bot
 */
function getBotStatus(botId) {
  const entry = runningBots.get(botId);
  if (!entry) return 'offline';
  if (entry.process.exitCode !== null) return 'crashed';
  return 'online';
}

/**
 * Retourne les logs d'un bot
 */
function getBotLogs(botId) {
  const entry = runningBots.get(botId);
  return entry ? entry.logs : [];
}

module.exports = { spawnBot, stopBot, restartBot, getBotStatus, getBotLogs };
