const express = require('express');
const router = express.Router();
const Chat = require('../models/Chat');
const Message = require('../models/Message');
const Community = require('../models/Community');
const { protect } = require('../middleware/auth');
const { ensureCommunityChat } = require('../services/communityChatService');
const ensureAiChat = require('../services/aiChatService');

const sanitizePresenceForFriends = (chat, viewer) => {
  if (!chat) return chat;
  const friendIds = new Set((viewer.friends || []).map(id => id.toString()));
  const sanitized = chat.toObject ? chat.toObject() : JSON.parse(JSON.stringify(chat));
  if (Array.isArray(sanitized.participants)) {
    sanitized.participants = sanitized.participants.map(participant => {
      const participantId = participant?._id?.toString();
      if (!participantId || !friendIds.has(participantId)) {
        participant.isOnline = false;
        participant.lastSeen = null;
      }
      return participant;
    });
  }
  return sanitized;
};

router.get('/', protect, async (req, res) => {
  try {
    await ensureAiChat(req.user._id);
    const communities = await Community.find({ members: req.user._id });
    await Promise.all(communities.map(ensureCommunityChat));

    const chats = await Chat.find({ participants: req.user._id })
      .populate('participants', 'name username avatar avatarColor isOnline lastSeen')
      .populate('lastMessage')
      .sort({ updatedAt: -1 });

    const safeChats = chats.map(chat => sanitizePresenceForFriends(chat, req.user));
    res.json({ success: true, chats: safeChats });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/direct', protect, async (req, res) => {
  try {
    const { userId } = req.body;

    let chat = await Chat.findOne({
      isGroup: false,
      isAI: false,
      participants: { $all: [req.user._id, userId], $size: 2 },
    }).populate('participants', 'name username avatar avatarColor isOnline lastSeen');

    if (!chat) {
      chat = await Chat.create({ participants: [req.user._id, userId] });
      chat = await chat.populate('participants', 'name username avatar avatarColor isOnline lastSeen');
    }

    res.json({ success: true, chat: sanitizePresenceForFriends(chat, req.user) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/group', protect, async (req, res) => {
  try {
    const { name, participants, description, avatar } = req.body;

    const allParticipants = [...new Set([req.user._id.toString(), ...participants])];

    const chat = await Chat.create({
      name,
      description,
      avatar,
      isGroup: true,
      participants: allParticipants,
      admins: [req.user._id],
    });

    const populated = await chat.populate('participants', 'name username avatar avatarColor isOnline');
    res.status(201).json({ success: true, chat: populated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/:chatId/messages', protect, async (req, res) => {
  try {
    const { page = 1, limit = 40 } = req.query;

    await Message.updateMany(
      { chat: req.params.chatId, readBy: { $ne: req.user._id } },
      { $addToSet: { readBy: req.user._id } }
    );

    const messages = await Message.find({ chat: req.params.chatId, deleted: false })
      .populate('sender', 'name username avatar avatarColor')
      .populate('replyTo')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    res.json({ success: true, messages: messages.reverse() });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/:chatId', protect, async (req, res) => {
  try {
    const chat = await Chat.findById(req.params.chatId);
    if (!chat) {
      return res.status(404).json({ success: false, message: 'Chat not found' });
    }

    const userId = req.user._id.toString();
    const isParticipant = chat.participants.some(id => id.toString() === userId);
    if (!isParticipant) {
      return res.status(403).json({ success: false, message: 'You are not a member of this chat' });
    }

    if (!chat.isGroup) {
      await Chat.findByIdAndUpdate(chat._id, {
        $pull: { participants: req.user._id }
      });
      return res.json({ success: true, message: 'Chat removed' });
    }

    const community = await Community.findOne({ chat: chat._id });
    if (community) {
      const isCommunityMember = community.members.some(id => id.toString() === userId);
      if (isCommunityMember && community.creator.toString() !== userId) {
        community.members = community.members.filter(id => id.toString() !== userId);
        community.admins = community.admins.filter(id => id.toString() !== userId);
        community.memberCount = community.members.length;
        await community.save();

        if (community.rooms?.length) {
          await Chat.updateMany(
            { _id: { $in: community.rooms } },
            { $pull: { participants: req.user._id, admins: req.user._id } }
          );
        }

        const io = req.app.get('io');
        if (io) {
          await community.populate('members', 'name username avatar isOnline');
          io.emit('community:members-updated', {
            communityId: community._id.toString(),
            memberCount: community.members.length,
            members: community.members.map(member =>
              member.toObject ? member.toObject() : member
            ),
            action: 'left',
            affectedUserId: userId,
          });
        }
      }
    }

    const remainingParticipants = chat.participants
      .map(id => id.toString())
      .filter(id => id !== userId);

    let remainingAdmins = (chat.admins || [])
      .map(id => id.toString())
      .filter(id => id !== userId && remainingParticipants.includes(id));

    if (remainingParticipants.length === 0) {
      await Chat.deleteOne({ _id: chat._id });
    } else {
      if (remainingAdmins.length === 0) {
        remainingAdmins = [remainingParticipants[0]];
      }

      await Chat.findByIdAndUpdate(chat._id, {
        $pull: { participants: req.user._id },
        $set: { admins: remainingAdmins },
      });
    }

    const io = req.app.get('io');
    if (io) {
      io.to(`chat:${chat._id}`).emit('chat:member-left', {
        chatId: chat._id.toString(),
        userId,
        userName: req.user.name,
        participants: remainingParticipants,
        admins: remainingAdmins,
        deleted: remainingParticipants.length === 0,
      });
      io.to(`user:${userId}`).emit('chat:removed', {
        chatId: chat._id.toString(),
        reason: 'left_group',
      });
    }

    res.json({
      success: true,
      message: 'You left the group',
      chatId: chat._id,
      participants: remainingParticipants,
      admins: remainingAdmins,
      deleted: remainingParticipants.length === 0,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/ai', protect, async (req, res) => {
  try {
    const chat = await ensureAiChat(req.user._id);
    await chat.populate('participants', 'name username avatar avatarColor');
    res.json({ success: true, chat });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
