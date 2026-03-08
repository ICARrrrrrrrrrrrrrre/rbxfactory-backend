const { Client, GatewayIntentBits, EmbedBuilder, REST, Routes, SlashCommandBuilder } = require('discord.js');

const TOKEN = process.env.BOT_TOKEN;
const BOT_NAME = process.env.BOT_NAME || 'Mon Bot';
const BOT_COLOR = process.env.BOT_COLOR || '#8b5cf6';
const BOT_ID = process.env.BOT_ID || 'unknown';

if (!TOKEN) {
  console.error('[ERREUR] Aucun token fourni !');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.MessageContent
  ]
});

// ─── Commandes slash ──────────────────────────────────────────
const commands = [
  new SlashCommandBuilder()
    .setName('help')
    .setDescription('Affiche toutes les commandes disponibles'),

  new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Vérifie la latence du bot'),

  new SlashCommandBuilder()
    .setName('userinfo')
    .setDescription('Affiche les infos d\'un utilisateur')
    .addUserOption(opt => opt.setName('utilisateur').setDescription('L\'utilisateur à inspecter')),

  new SlashCommandBuilder()
    .setName('serverinfo')
    .setDescription('Affiche les informations du serveur'),

  new SlashCommandBuilder()
    .setName('clear')
    .setDescription('Supprime des messages')
    .addIntegerOption(opt => opt.setName('nombre').setDescription('Nombre de messages à supprimer').setRequired(true).setMinValue(1).setMaxValue(100)),

  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Expulse un membre')
    .addUserOption(opt => opt.setName('membre').setDescription('Membre à expulser').setRequired(true))
    .addStringOption(opt => opt.setName('raison').setDescription('Raison')),

  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Bannit un membre')
    .addUserOption(opt => opt.setName('membre').setDescription('Membre à bannir').setRequired(true))
    .addStringOption(opt => opt.setName('raison').setDescription('Raison')),

  new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('Crée un ticket de support'),
];

// ─── Connexion ────────────────────────────────────────────────
client.once('ready', async () => {
  console.log(`[OK] ${BOT_NAME} est en ligne ! (${client.user.tag})`);

  // Enregistre les commandes slash
  try {
    const rest = new REST({ version: '10' }).setToken(TOKEN);
    await rest.put(Routes.applicationCommands(client.user.id), {
      body: commands.map(c => c.toJSON())
    });
    console.log('[OK] Commandes slash enregistrées');
  } catch (err) {
    console.error('[ERREUR] Commandes slash:', err.message);
  }
});

// ─── Gestion des commandes ────────────────────────────────────
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const { commandName } = interaction;

  try {
    // /help
    if (commandName === 'help') {
      const embed = new EmbedBuilder()
        .setTitle(`📋 Commandes de ${BOT_NAME}`)
        .setColor(BOT_COLOR)
        .setDescription('Voici toutes les commandes disponibles :')
        .addFields(
          { name: '/help', value: 'Affiche ce message', inline: true },
          { name: '/ping', value: 'Latence du bot', inline: true },
          { name: '/userinfo', value: 'Info d\'un membre', inline: true },
          { name: '/serverinfo', value: 'Info du serveur', inline: true },
          { name: '/clear [n]', value: 'Supprime des messages', inline: true },
          { name: '/kick @membre', value: 'Expulse un membre', inline: true },
          { name: '/ban @membre', value: 'Bannit un membre', inline: true },
          { name: '/ticket', value: 'Crée un ticket', inline: true },
        )
        .setFooter({ text: '🚀 Bot propulsé par RBX Factory — discord.gg/95guHCs4yH' })
        .setTimestamp();
      return interaction.reply({ embeds: [embed] });
    }

    // /ping
    if (commandName === 'ping') {
      const latency = client.ws.ping;
      return interaction.reply(`🏓 Pong ! Latence : **${latency}ms**`);
    }

    // /userinfo
    if (commandName === 'userinfo') {
      const target = interaction.options.getUser('utilisateur') || interaction.user;
      const member = await interaction.guild.members.fetch(target.id).catch(() => null);
      const embed = new EmbedBuilder()
        .setTitle(`👤 ${target.username}`)
        .setThumbnail(target.displayAvatarURL())
        .setColor(BOT_COLOR)
        .addFields(
          { name: 'ID', value: target.id, inline: true },
          { name: 'Compte créé', value: `<t:${Math.floor(target.createdTimestamp / 1000)}:R>`, inline: true },
          { name: 'Rôles', value: member ? member.roles.cache.map(r => r.toString()).join(', ') || 'Aucun' : 'N/A', inline: false },
        )
        .setFooter({ text: 'RBX Factory' });
      return interaction.reply({ embeds: [embed] });
    }

    // /serverinfo
    if (commandName === 'serverinfo') {
      const { guild } = interaction;
      const embed = new EmbedBuilder()
        .setTitle(`🏠 ${guild.name}`)
        .setThumbnail(guild.iconURL())
        .setColor(BOT_COLOR)
        .addFields(
          { name: 'Membres', value: `${guild.memberCount}`, inline: true },
          { name: 'Créé le', value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:R>`, inline: true },
          { name: 'Owner', value: `<@${guild.ownerId}>`, inline: true },
        );
      return interaction.reply({ embeds: [embed] });
    }

    // /clear
    if (commandName === 'clear') {
      if (!interaction.member.permissions.has('ManageMessages')) {
        return interaction.reply({ content: '❌ Tu n\'as pas la permission.', ephemeral: true });
      }
      const nb = interaction.options.getInteger('nombre');
      await interaction.channel.bulkDelete(nb, true);
      return interaction.reply({ content: `✅ ${nb} messages supprimés.`, ephemeral: true });
    }

    // /kick
    if (commandName === 'kick') {
      if (!interaction.member.permissions.has('KickMembers')) {
        return interaction.reply({ content: '❌ Tu n\'as pas la permission.', ephemeral: true });
      }
      const target = interaction.options.getUser('membre');
      const raison = interaction.options.getString('raison') || 'Aucune raison';
      const member = await interaction.guild.members.fetch(target.id);
      await member.kick(raison);
      return interaction.reply(`✅ **${target.username}** a été expulsé. Raison : ${raison}`);
    }

    // /ban
    if (commandName === 'ban') {
      if (!interaction.member.permissions.has('BanMembers')) {
        return interaction.reply({ content: '❌ Tu n\'as pas la permission.', ephemeral: true });
      }
      const target = interaction.options.getUser('membre');
      const raison = interaction.options.getString('raison') || 'Aucune raison';
      await interaction.guild.members.ban(target.id, { reason: raison });
      return interaction.reply(`✅ **${target.username}** a été banni. Raison : ${raison}`);
    }

    // /ticket
    if (commandName === 'ticket') {
      const channel = await interaction.guild.channels.create({
        name: `ticket-${interaction.user.username}`,
        topic: `Ticket de ${interaction.user.tag}`,
        permissionOverwrites: [
          { id: interaction.guild.id, deny: ['ViewChannel'] },
          { id: interaction.user.id, allow: ['ViewChannel', 'SendMessages'] },
        ]
      });
      const embed = new EmbedBuilder()
        .setTitle('🎫 Ticket créé')
        .setDescription(`Bonjour ${interaction.user}, un membre de l'équipe va vous répondre bientôt.\n\nTapez \`/close\` pour fermer ce ticket.`)
        .setColor(BOT_COLOR)
        .setFooter({ text: 'RBX Factory Support' });
      await channel.send({ embeds: [embed] });
      return interaction.reply({ content: `✅ Ticket créé : ${channel}`, ephemeral: true });
    }

  } catch (err) {
    console.error(`[ERREUR] Commande ${commandName}:`, err.message);
    if (!interaction.replied) {
      interaction.reply({ content: '❌ Une erreur est survenue.', ephemeral: true }).catch(() => {});
    }
  }
});

// ─── Gestion des erreurs ──────────────────────────────────────
client.on('error', (err) => console.error('[ERREUR CLIENT]', err.message));
process.on('unhandledRejection', (err) => console.error('[REJET]', err));

client.login(TOKEN).catch((err) => {
  console.error('[ERREUR LOGIN] Token invalide :', err.message);
  process.exit(1);
});
