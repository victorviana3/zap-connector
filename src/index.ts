import { Client, LocalAuth, Message } from 'whatsapp-web.js';
import qrcode from 'qrcode-terminal';
import cron from 'node-cron';
import axios from 'axios';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY!;
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent';

// memória temporária para acumular mensagens
let groupMessages: string[] = [];

// inicializa o cliente WhatsApp
const client = new Client({
  authStrategy: new LocalAuth(),
});

client.on('qr', qr => {
  console.log('Escaneie o QR code abaixo para logar no WhatsApp:');
  qrcode.generate(qr, { small: true });
});

client.on('ready', () => {
  console.log('✅ WhatsApp conectado!');
});

// Captura mensagens de um grupo específico
client.on('message', async (msg: Message) => {
  const chat = await msg.getChat();
  if (chat.isGroup && chat.name === 'GrupoTeste123') {
    groupMessages.push(`${msg.author || msg.from}: ${msg.body}`);
  }
});

// Agendamento para rodar 1x por dia às 18h
cron.schedule('0 18 * * *', async () => {
  if (groupMessages.length === 0) {
    console.log('Nenhuma mensagem nova para resumir.');
    return;
  }

  try {
    // Envia para Gemini
    const prompt = `Resuma o seguinte conteúdo do grupo de WhatsApp:\n\n${groupMessages.join('\n')}`;
    const response = await axios.post(
      `${GEMINI_URL}?key=${GEMINI_API_KEY}`,
      {
        contents: [{ parts: [{ text: prompt }] }]
      }
    );

    const summary = response.data.candidates?.[0]?.content?.parts?.[0]?.text || "Não foi possível gerar o resumo.";

    console.log('Resumo gerado:', summary);

    // Envia resumo para o contato EuMesmo
    const chats = await client.getChats();
    const contactChat = chats.find(c => !c.isGroup && c.name === 'EuMesmo');

    if (contactChat) {
      await contactChat.sendMessage(`Resumo diário do grupo ${new Date().toLocaleDateString()}:\n\n${summary}`);
    } else {
      console.warn('Contato "EuMesmo" não encontrado.');
    }

    // Limpa mensagens acumuladas
    groupMessages = [];

  } catch (err) {
    console.error('Erro ao processar resumo:', err);
  }
});

client.initialize();
