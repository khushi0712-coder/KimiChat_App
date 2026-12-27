const Message = require('../models/Message');
const Chat = require('../models/Chat');

const SYSTEM_PROMPT = "You are Kimi AI, a helpful, natural, friendly assistant inside KimiChat. Match the user's language and tone, including Hindi or Hinglish. Answer the actual question directly and conversationally. Keep simple answers brief; explain complex topics clearly with short paragraphs and a few useful bullets. Use headings only when they help, and avoid Markdown tables, long introductions, repetitive summaries, and unnecessary filler. Use Markdown formatting only when it improves readability. Remember the conversation context.";

const buildConversation = async (chatId, userMessage) => {
  const history = await Message.find({ chat: chatId, deleted: { $ne: true } })
    .sort({ createdAt: -1 })
    .limit(12)
    .lean();

  const messages = history.reverse()
    .map(message => ({
      role: message.isAI || message.sender == null ? 'assistant' : 'user',
      content: message.content || '',
    }))
    .filter(message => message.content);

  const lastMessage = messages[messages.length - 1];
  if (!lastMessage || lastMessage.role !== 'user' || lastMessage.content !== userMessage) {
    messages.push({ role: 'user', content: userMessage });
  }

  return messages;
};

const triggerAIReply = async (io, chatId, query) => {
  const chat = await Chat.findById(chatId);
  if (!chat) throw new Error(`Cannot reply to missing AI chat ${chatId}`);

  const roomTargets = [`chat:${chatId}`, ...chat.participants.map(id => `user:${id.toString()}`)];
  const emitTyping = isTyping => {
    if (io) {
      io.to(roomTargets).emit('message:typing', {
        chatId,
        userId: 'ai-bot',
        userName: 'Kimi AI',
        isTyping,
      });
    }
  };

  emitTyping(true);

  let aiMessage;
  try {
    aiMessage = await Message.create({
      chat: chatId,
      sender: null,
      content: '',
      type: 'text',
      isAI: true,
      readBy: [],
    });

    if (io) {
      io.to(roomTargets).emit('message:new', {
        chatId,
        message: (await Message.findById(aiMessage._id).populate('chat')).toObject(),
      });
    }

    await Chat.findByIdAndUpdate(chatId, {
      lastMessage: aiMessage._id,
      updatedAt: new Date(),
    });
  } catch (error) {
    emitTyping(false);
    throw error;
  }

  let aiText = '';
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    aiText = 'Kimi AI is not connected yet. Please configure GROQ_API_KEY on the server.';
  } else {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);

    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            ...(await buildConversation(chatId, query)),
          ],
          temperature: 0.7,
          max_tokens: 1024,
          reasoning_effort: 'low',
          stream: true,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const details = await response.text();
        console.error(`Groq API returned ${response.status}: ${details}`);
        aiText = "I'm having trouble thinking right now. Please try again in a moment.";
      } else if (!response.body) {
        aiText = "I'm having trouble receiving a live response. Please try again.";
      } else {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let streamDone = false;

        while (!streamDone) {
          const { done, value } = await reader.read();
          buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          if (done) lines.push(buffer);

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const payload = trimmed.slice(5).trim();
            if (!payload) continue;
            if (payload === '[DONE]') {
              streamDone = true;
              break;
            }

            let event;
            try {
              event = JSON.parse(payload);
            } catch (error) {
              console.warn('Ignoring malformed Groq stream event');
              continue;
            }

            const delta = event.choices?.[0]?.delta?.content || '';
            if (!delta) continue;

            aiText += delta;
            if (io) {
              io.to(roomTargets).emit('ai:chunk', {
                chatId,
                messageId: aiMessage._id.toString(),
                content: aiText,
              });
            }
          }

          if (done) streamDone = true;
        }
      }
    } catch (error) {
      console.error('AI Service Error:', error);
      aiText = error.name === 'AbortError'
        ? 'The response took too long. Please try again.'
        : 'Oops! I ran into an error while processing your request.';
    } finally {
      clearTimeout(timeout);
    }
  }

  if (!aiText.trim()) {
    aiText = "I couldn't generate a response this time. Please try asking again.";
  }

  try {
    aiMessage.content = aiText;
    await aiMessage.save();
    const finalMessage = await Message.findById(aiMessage._id).populate('chat');

    await Chat.findByIdAndUpdate(chatId, {
      lastMessage: aiMessage._id,
      updatedAt: new Date(),
    });

    if (io) {
      io.to(roomTargets).emit('message:updated', { chatId, message: finalMessage });
    }

    return finalMessage;
  } finally {
    emitTyping(false);
  }
};

module.exports = { triggerAIReply };
