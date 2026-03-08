const express = require('express');
const session = require('express-session');
const cors = require('cors');
const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');
const { spawnBot, stopBot, restartBot, getBotStatus, getBotLogs } = require('./src/bots/botManager');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Middleware ───────────────────────────────────────────────
app.use(express.json());
app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  credentials: true
}));
app.use(session({
  secret: process.env.SESSION_SECRET || 'rbxfactory_secret',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 7 * 24 * 60 * 60 * 1000 }
}));

// ─── Data persistence (JSON files) ───────────────────────────
const dataPath = (file) => path.join(__dirname, 'data', file);
const readData = (file) => {
  try { return JSON.parse(fs.readFileSync(dataPath(file), 'utf8')); }
  catch { return []; }
};
const writeData = (file, data) => {
  fs.writeFileSync(dataPath(file), JSON.stringify(data, null, 2));
};

// Init data files
['avis.json','bots.json','products.json','portfolio.json','credits.json','userBots.json','messages.json']
  .forEach(f => { if (!fs.existsSync(dataPath(f))) writeData(f, []); });

// ─── Discord OAuth ────────────────────────────────────────────
const DISCORD_CLIENT_ID = process.env.DISCORD_CLIENT_ID;
const DISCORD_CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET;
const DISCORD_REDIRECT_URI = process.env.DISCORD_REDIRECT_URI;
const DISCORD_BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;
const GUILD_ID = process.env.GUILD_ID || '95guHCs4yH';
const ADMIN_DISCORD_ID = '1310695689042264100';

// Rôles selon plan
const PLAN_ROLES = {
  free:    { gives: '1479196255220535458', requires: null },
  pro:     { gives: '1479196300829262066', requires: '1479195985694560384' },
  premium: { gives: '1479196114686050439', requires: '1478839276924829768' }
};

app.get('/auth/discord', (req, res) => {
  const url = `https://discord.com/api/oauth2/authorize?client_id=${DISCORD_CLIENT_ID}&redirect_uri=${encodeURIComponent(DISCORD_REDIRECT_URI)}&response_type=code&scope=identify+guilds.members.read+guilds.join`;
  res.redirect(url);
});

app.get('/auth/discord/callback', async (req, res) => {
  const { code } = req.query;
  if (!code) return res.redirect('/?error=no_code');

  try {
    // Échange du code contre un token
    const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: DISCORD_CLIENT_ID,
        client_secret: DISCORD_CLIENT_SECRET,
        grant_type: 'authorization_code',
        code,
        redirect_uri: DISCORD_REDIRECT_URI
      })
    });
    const tokenData = await tokenRes.json();
    if (!tokenData.access_token) throw new Error('No access token');

    // Récupère le profil Discord
    const userRes = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    const user = await userRes.json();

    // Récupère les rôles du membre dans le serveur
    let memberRoles = [];
    try {
      const memberRes = await fetch(`https://discord.com/api/guilds/${process.env.GUILD_ID}/members/${user.id}`, {
        headers: { Authorization: `Bot ${DISCORD_BOT_TOKEN}` }
      });
      const member = await memberRes.json();
      memberRoles = member.roles || [];
    } catch (e) { console.log('Could not fetch member roles:', e.message); }

    // Détermine le plan
    let plan = 'free';
    if (memberRoles.includes(PLAN_ROLES.premium.requires)) plan = 'premium';
    else if (memberRoles.includes(PLAN_ROLES.pro.requires)) plan = 'pro';

    // Attribue le rôle correspondant dans le serveur
    try {
      await fetch(`https://discord.com/api/guilds/${process.env.GUILD_ID}/members/${user.id}/roles/${PLAN_ROLES[plan].gives}`, {
        method: 'PUT',
        headers: { Authorization: `Bot ${DISCORD_BOT_TOKEN}` }
      });
    } catch (e) { console.log('Could not assign role:', e.message); }

    // Sauvegarde la session
    req.session.user = {
      id: user.id,
      username: user.username,
      avatar: user.avatar ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png` : null,
      discriminator: user.discriminator,
      roles: memberRoles,
      plan,
      isAdmin: user.id === ADMIN_DISCORD_ID
    };

    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    res.redirect(frontendUrl);
  } catch (err) {
    console.error('OAuth error:', err);
    res.redirect('/?error=auth_failed');
  }
});

app.get('/auth/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

// ─── API Status ───────────────────────────────────────────────
app.get('/api/status', (req, res) => {
  if (req.session.user) {
    res.json({ loggedIn: true, user: req.session.user });
  } else {
    res.json({ loggedIn: false });
  }
});

// ─── Middleware admin ─────────────────────────────────────────
const requireAdmin = (req, res, next) => {
  if (!req.session.user?.isAdmin) return res.status(403).json({ error: 'Accès refusé' });
  next();
};
const requireAuth = (req, res, next) => {
  if (!req.session.user) return res.status(401).json({ error: 'Non connecté' });
  next();
};

// ─── API Avis ─────────────────────────────────────────────────
app.get('/api/avis', (req, res) => res.json(readData('avis.json')));
app.post('/api/avis', requireAdmin, (req, res) => {
  const avis = readData('avis.json');
  const newAvis = { id: Date.now(), ...req.body, date: new Date().toISOString() };
  avis.push(newAvis);
  writeData('avis.json', avis);
  res.json(newAvis);
});
app.delete('/api/avis/:id', requireAdmin, (req, res) => {
  let avis = readData('avis.json');
  avis = avis.filter(a => a.id != req.params.id);
  writeData('avis.json', avis);
  res.json({ success: true });
});

// ─── API Bots (vitrine) ───────────────────────────────────────
app.get('/api/bots', (req, res) => res.json(readData('bots.json')));
app.post('/api/bots', requireAdmin, (req, res) => {
  const bots = readData('bots.json');
  const bot = { id: Date.now(), ...req.body };
  bots.push(bot);
  writeData('bots.json', bots);
  res.json(bot);
});
app.put('/api/bots/:id', requireAdmin, (req, res) => {
  let bots = readData('bots.json');
  bots = bots.map(b => b.id == req.params.id ? { ...b, ...req.body } : b);
  writeData('bots.json', bots);
  res.json({ success: true });
});
app.delete('/api/bots/:id', requireAdmin, (req, res) => {
  let bots = readData('bots.json');
  bots = bots.filter(b => b.id != req.params.id);
  writeData('bots.json', bots);
  res.json({ success: true });
});

// ─── API Boutique ─────────────────────────────────────────────
app.get('/api/boutique/products', (req, res) => res.json(readData('products.json')));
app.post('/api/boutique/products', requireAdmin, (req, res) => {
  const products = readData('products.json');
  const product = { id: Date.now(), ...req.body };
  products.push(product);
  writeData('products.json', products);
  res.json(product);
});
app.put('/api/boutique/products/:id', requireAdmin, (req, res) => {
  let products = readData('products.json');
  products = products.map(p => p.id == req.params.id ? { ...p, ...req.body } : p);
  writeData('products.json', products);
  res.json({ success: true });
});
app.delete('/api/boutique/products/:id', requireAdmin, (req, res) => {
  let products = readData('products.json');
  products = products.filter(p => p.id != req.params.id);
  writeData('products.json', products);
  res.json({ success: true });
});

// ─── API Portfolio ────────────────────────────────────────────
app.get('/api/portfolio', (req, res) => res.json(readData('portfolio.json')));
app.post('/api/portfolio', requireAdmin, (req, res) => {
  const portfolio = readData('portfolio.json');
  const project = { id: Date.now(), ...req.body };
  portfolio.push(project);
  writeData('portfolio.json', portfolio);
  res.json(project);
});
app.delete('/api/portfolio/:id', requireAdmin, (req, res) => {
  let portfolio = readData('portfolio.json');
  portfolio = portfolio.filter(p => p.id != req.params.id);
  writeData('portfolio.json', portfolio);
  res.json({ success: true });
});

// ─── API Crédits équipe ───────────────────────────────────────
app.get('/api/public/developer-credits', (req, res) => res.json(readData('credits.json')));
app.post('/api/public/developer-credits', requireAdmin, (req, res) => {
  const credits = readData('credits.json');
  const member = { id: Date.now(), ...req.body };
  credits.push(member);
  writeData('credits.json', credits);
  res.json(member);
});
app.delete('/api/public/developer-credits/:id', requireAdmin, (req, res) => {
  let credits = readData('credits.json');
  credits = credits.filter(c => c.id != req.params.id);
  writeData('credits.json', credits);
  res.json({ success: true });
});

// ─── API Contact ──────────────────────────────────────────────
app.post('/api/contact', async (req, res) => {
  const { nom, email, sujet, message, type } = req.body;
  if (!nom || !email || !message) return res.status(400).json({ error: 'Champs manquants' });
  const messages = readData('messages.json');
  messages.push({ id: Date.now(), nom, email, sujet, message, type, date: new Date().toISOString() });
  writeData('messages.json', messages);
  res.json({ success: true });
});

// ─── API Hébergement Bots Utilisateurs ───────────────────────
const PLAN_LIMITS = { free: 1, pro: 3, premium: Infinity };

app.get('/api/user-bots', requireAuth, (req, res) => {
  const all = readData('userBots.json');
  const mine = all.filter(b => b.ownerId === req.session.user.id);
  res.json(mine.map(b => ({ ...b, token: undefined }))); // cache le token
});

app.post('/api/user-bots', requireAuth, async (req, res) => {
  const { token, name, color } = req.body;
  if (!token || !name) return res.status(400).json({ error: 'Token et nom requis' });

  const userBots = readData('userBots.json');
  const mine = userBots.filter(b => b.ownerId === req.session.user.id);
  const plan = req.session.user.plan || 'free';
  const limit = PLAN_LIMITS[plan];

  if (mine.length >= limit) {
    return res.status(403).json({ error: `Limite atteinte pour le plan ${plan} (max ${limit} bot${limit > 1 ? 's' : ''})` });
  }

  const botId = `bot_${Date.now()}`;
  const newBot = {
    id: botId,
    name,
    color: color || '#8b5cf6',
    ownerId: req.session.user.id,
    ownerName: req.session.user.username,
    token,
    status: 'starting',
    createdAt: new Date().toISOString(),
    modules: ['moderation', 'tickets']
  };

  userBots.push(newBot);
  writeData('userBots.json', userBots);

  // Lance le bot
  try {
    await spawnBot(botId, token, name, color);
    let bots = readData('userBots.json');
    bots = bots.map(b => b.id === botId ? { ...b, status: 'online' } : b);
    writeData('userBots.json', bots);
  } catch (err) {
    let bots = readData('userBots.json');
    bots = bots.map(b => b.id === botId ? { ...b, status: 'error', error: err.message } : b);
    writeData('userBots.json', bots);
  }

  res.json({ success: true, botId, name });
});

app.post('/api/user-bots/:id/restart', requireAuth, async (req, res) => {
  const userBots = readData('userBots.json');
  const bot = userBots.find(b => b.id === req.params.id && b.ownerId === req.session.user.id);
  if (!bot) return res.status(404).json({ error: 'Bot introuvable' });
  await restartBot(bot.id, bot.token, bot.name, bot.color);
  res.json({ success: true });
});

app.post('/api/user-bots/:id/stop', requireAuth, (req, res) => {
  const userBots = readData('userBots.json');
  const bot = userBots.find(b => b.id === req.params.id && b.ownerId === req.session.user.id);
  if (!bot) return res.status(404).json({ error: 'Bot introuvable' });
  stopBot(bot.id);
  let bots = readData('userBots.json');
  bots = bots.map(b => b.id === req.params.id ? { ...b, status: 'offline' } : b);
  writeData('userBots.json', bots);
  res.json({ success: true });
});

app.delete('/api/user-bots/:id', requireAuth, (req, res) => {
  let userBots = readData('userBots.json');
  const bot = userBots.find(b => b.id === req.params.id && b.ownerId === req.session.user.id);
  if (!bot) return res.status(404).json({ error: 'Bot introuvable' });
  stopBot(bot.id);
  userBots = userBots.filter(b => b.id !== req.params.id);
  writeData('userBots.json', userBots);
  res.json({ success: true });
});

app.get('/api/user-bots/:id/logs', requireAuth, (req, res) => {
  const userBots = readData('userBots.json');
  const bot = userBots.find(b => b.id === req.params.id && b.ownerId === req.session.user.id);
  if (!bot) return res.status(404).json({ error: 'Bot introuvable' });
  const logs = getBotLogs(bot.id);
  res.json({ logs });
});

app.put('/api/user-bots/:id/modules', requireAuth, (req, res) => {
  const { modules } = req.body;
  let userBots = readData('userBots.json');
  userBots = userBots.map(b =>
    b.id === req.params.id && b.ownerId === req.session.user.id ? { ...b, modules } : b
  );
  writeData('userBots.json', userBots);
  res.json({ success: true });
});

// ─── API Admin : voir les messages de contact ─────────────────
app.get('/api/admin/messages', requireAdmin, (req, res) => {
  res.json(readData('messages.json'));
});

// ─── Démarrage ────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`✅ RBX Factory backend lancé sur le port ${PORT}`);
});
