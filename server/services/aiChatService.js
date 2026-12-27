const Chat = require('../models/Chat');
const Message = require('../models/Message');

const pendingEnsures = new Map();

const ensureAiChat = async (userId) => {
  const ownerId = String(userId);
  if (pendingEnsures.has(ownerId)) return pendingEnsures.get(ownerId);

  const ensurePromise = (async () => {
    const existing = await Chat.find({
      isAI: true,
      participants: userId,
    }).sort({ createdAt: 1, _id: 1 });

    let chat;
    if (existing.length) {
      chat = existing[0];
      for (const duplicate of existing.slice(1)) {
        await Message.updateMany(
          { chat: duplicate._id },
          { $set: { chat: chat._id } }
        );
        await Chat.deleteOne({ _id: duplicate._id });
      }

      await Chat.updateOne(
        { _id: chat._id },
        { $set: { aiOwner: userId } }
      );
      chat.aiOwner = userId;
      const latestMessage = await Message.findOne({ chat: chat._id })
        .sort({ createdAt: -1 })
        .select('_id');
      if (latestMessage) {
        chat.lastMessage = latestMessage._id;
        await chat.save();
      }
      return chat;
    }

    try {
      chat = await Chat.findOneAndUpdate(
        { aiOwner: userId, isAI: true },
        {
          $setOnInsert: {
            aiOwner: userId,
            name: 'Kimi AI Assistant',
            isAI: true,
            participants: [userId],
            avatar: '🤖',
            description: 'Your personal AI companion for help and conversation.',
          },
        },
        { new: true, upsert: true }
      );
    } catch (error) {
      if (error.code !== 11000) throw error;
      chat = await Chat.findOne({ aiOwner: userId, isAI: true });
      if (!chat) throw error;
    }

    return chat;
  })();

  pendingEnsures.set(ownerId, ensurePromise);
  try {
    return await ensurePromise;
  } finally {
    pendingEnsures.delete(ownerId);
  }
};

module.exports = ensureAiChat;
