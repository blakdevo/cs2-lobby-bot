require('dotenv').config();
const { Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const fs = require('fs');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.MessageContent
    ]
});

const TOKEN = process.env.TOKEN;
const ADMIN_ID = process.env.ADMIN_ID;
const LOBBY_ROLE_ID = process.env.LOBBY_ROLE_ID;
const DATA_FILE = 'lobby.json';

if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, '{}');

client.once('ready', () => {
    console.log(`CS2 Lobby Bot aktif! Rent Lobby sistemi hazır.`);
});

client.on('guildMemberAdd', async member => {
    try {
        await member.send({ content: 'CS2 Nickini Yaz:\nÖrn: `blak4k`' });
        setTimeout(async () => {
            if (!member.roles.cache.has(LOBBY_ROLE_ID)) return;
            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId(`rent_${member.id}`).setLabel('Rent Lobby').setStyle(ButtonStyle.Primary).setEmoji('⏰')
            );
            await member.send({ content: 'Nickin ayarlandı!\nLobby kiralamak için butona tıkla:', components: [row] }).catch(() => {});
        }, 30000);
    } catch (e) {}
});

client.on('messageCreate', async msg => {
    if (msg.author.bot || msg.channel.type !== 1) return;
    if (!msg.member) return;
    const nick = msg.content.trim();
    if (nick.length < 2 || nick.length > 16) return msg.reply('Nick 2-16 karakter olmalı!');
    try {
        await msg.member.setNickname(`[${nick}] ${msg.member.user.username.split('#')[0].substring(0,8)}`);
        await msg.member.roles.add(LOBBY_ROLE_ID);
        msg.reply(`Nickin ayarlandı: **${nick}**\n30 saniye içinde **Rent Lobby** butonu gelecek!`);
    } catch (e) {
        msg.reply('Botun yetkisi yok! Yöneticiye söyle.');
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isButton()) return;
    const [action, userId] = interaction.customId.split('_');
    if (action !== 'rent') return;
    const member = await interaction.guild.members.fetch(userId).catch(() => null);
    if (!member || member.id !== interaction.user.id) return;
    const data = JSON.parse(fs.readFileSync(DATA_FILE));
    if (data[userId]) return interaction.reply({ content: 'Zaten aktif lobbin var!', ephemeral: true });

    const embed = new EmbedBuilder()
        .setTitle('Yeni Lobby Kiralama Talebi')
        .setDescription(`Kullanıcı: ${member}\nNick: \`${member.displayName}\``)
        .setColor('#FFA500')
        .setTimestamp();
    const row = new ActionRowBuilder()
        .addComponents(
            new ButtonBuilder().setCustomId(`onayla_${userId}`).setLabel('Onayla').setStyle(ButtonStyle.Success),
            new ButtonBuilder().setCustomId(`reddet_${userId}`).setLabel('Reddet').setStyle(ButtonStyle.Danger)
        );
    const admin = await client.users.fetch(ADMIN_ID);
    await admin.send({ embeds: [embed], components: [row] });
    await interaction.reply({ content: 'Talebin gönderildi! Onay bekleniyor...', ephemeral: true });
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isButton()) return;
    if (interaction.user.id !== ADMIN_ID) return interaction.reply({ content: 'Yetkin yok!', ephemeral: true });
    const [action, userId] = interaction.customId.split('_');
    if (!['onayla', 'reddet'].includes(action)) return;
    const member = await interaction.guild.members.fetch(userId).catch(() => null);
    if (!member) return interaction.reply({ content: 'Kullanıcı bulunamadı.', ephemeral: true });

    if (action === 'onayla') {
        const endTime = Date.now() + 4 * 3600 * 1000;
        const data = JSON.parse(fs.readFileSync(DATA_FILE));
        data[userId] = { endTime, nick: member.displayName };
        fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
        const userEmbed = new EmbedBuilder()
            .setTitle('Lobby Kiralandı!')
            .setDescription('4 saatlik süren başladı!\nKalan: **4:00:00**')
            .setColor('#00ff00');
        member.send({ embeds: [userEmbed] }).catch(() => {});
        interaction.reply(`**${member.displayName}** onaylandı!`);
        startCountdown(userId, member, interaction.guild);
    }
    if (action === 'reddet') {
        member.send('Kiralama talebin reddedildi.').catch(() => {});
        interaction.reply(`**${member.displayName}** reddedildi.`);
    }
});

function startCountdown(userId, member, guild) {
    const interval = setInterval(() => {
        const data = JSON.parse(fs.readFileSync(DATA_FILE));
        if (!data[userId]) { clearInterval(interval); return; }
        const remaining = data[userId].endTime - Date.now();
        if (remaining <= 0) {
            delete data[userId];
            fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
            member.send('4 saatlik süren bitti! Teşekkürler!').catch(() => {});
            member.roles.remove(LOBBY_ROLE_ID).catch(() => {});
            clearInterval(interval);
            return;
        }
        const h = String(Math.floor(remaining / 3600000)).padStart(2, '0');
        const m = String(Math.floor((remaining % 3600000) / 60000)).padStart(2, '0');
        const s = String(Math.floor((remaining % 60000) / 1000)).padStart(2, '0');
        const timeStr = `${h}:${m}:${s}`;
        if (s === '00' || remaining < 60000) {
            member.send(`Kalan: \`${timeStr}\``).catch(() => {});
        }
    }, 1000);
}

client.login(TOKEN);