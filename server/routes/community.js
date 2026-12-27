const express = require('express');
const router = express.Router();
const Community = require('../models/Community');
const Chat = require('../models/Chat');
const Message = require('../models/Message');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const upload = require('../config/multer');
const { ensureCommunityChat } = require('../services/communityChatService');

const emitCommunityMembersUpdated = async (req, community, action, affectedUserId) => {
  const io = req.app.get('io');
  if (!io) return;

  await community.populate('members', 'name username avatar isOnline');
  const members = community.members.map(member => member.toObject ? member.toObject() : member);

  io.emit('community:members-updated', {
    communityId: community._id.toString(),
    memberCount: members.length,
    members,
    action,
    affectedUserId: affectedUserId ? affectedUserId.toString() : null,
  });
};
 
router.get('/', protect, async (req, res) => {
  try {
    const { q, category } = req.query;
    let filter = { privacy: 'public' };
    if (q) filter.name = { $regex: q, $options: 'i' };
    if (category) filter.category = category;

    const communities = await Community.find(filter)
      .populate('creator', 'name username avatar')
      .sort({ memberCount: -1 })
      .limit(30);

    const normalized = communities.map(community => {
      const data = community.toObject();
      data.memberCount = community.members.length;
      return data;
    });

    res.json({ success: true, communities: normalized });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

 
router.get('/mine', protect, async (req, res) => {
  try {
    const communities = await Community.find({ members: req.user._id })
      .populate('creator', 'name username avatar')
      .sort({ updatedAt: -1 });
    res.json({ success: true, communities });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

 
router.post('/', protect, upload.fields([
  { name: 'avatar', maxCount: 1 },
  { name: 'banner', maxCount: 1 }
]), async (req, res) => {
  try {
    const { name, description, emoji, category, privacy, tags } = req.body;

    let avatarUrl = '';
    let bannerUrl = '';
    if (req.files) {
      if (req.files.avatar) {
        avatarUrl = `uploads/${req.files.avatar[0].filename}`;
      }
      if (req.files.banner) {
        bannerUrl = `uploads/${req.files.banner[0].filename}`;
      }
    }

    const chat = await Chat.create({
      name: `${name} Community`,
      isGroup: true,
      participants: [req.user._id],
      admins: [req.user._id],
    });

    const community = await Community.create({
      name, description, emoji, category, privacy, tags,
      avatar: avatarUrl,
      banner: bannerUrl,
      creator: req.user._id,
      admins: [req.user._id],
      members: [req.user._id],
      memberCount: 1,
      chat: chat._id,
    });

    res.status(201).json({ success: true, community });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

 
router.post('/:id/join', protect, async (req, res) => {
  try {
    const community = await Community.findById(req.params.id);
    if (!community) return res.status(404).json({ success: false, message: 'Not found' });

    if (community.members.some(id => id.toString() === req.user._id.toString())) {
      return res.status(400).json({ success: false, message: 'Already a member' });
    }

    community.members.push(req.user._id);
    community.memberCount = community.members.length;
    await community.save();

    const communityChat = await ensureCommunityChat(community);

    await emitCommunityMembersUpdated(req, community, 'joined', req.user._id);

    res.json({
      success: true,
      message: 'Joined community',
      chat: communityChat,
      memberCount: community.memberCount,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/:id/leave', protect, async (req, res) => {
  try {
    const community = await Community.findById(req.params.id);
    if (!community) {
      return res.status(404).json({ success: false, message: 'Community not found' });
    }

    const userId = req.user._id.toString();
    const isMember = community.members.some(id => id.toString() === userId);
    if (!isMember) {
      return res.status(400).json({ success: false, message: 'You are not a member of this community' });
    }

    if (community.creator.toString() === userId) {
      return res.status(400).json({
        success: false,
        message: 'The community creator cannot leave. Transfer ownership or delete the community.',
      });
    }

    community.members = community.members.filter(id => id.toString() !== userId);
    community.admins = community.admins.filter(id => id.toString() !== userId);
    community.memberCount = community.members.length;
    await community.save();

    let communityChat = null;
    let chatRemainingParticipants = [];
    let chatRemainingAdmins = [];
    if (community.chat) {
      communityChat = await Chat.findById(community.chat);
      if (communityChat) {
        chatRemainingParticipants = communityChat.participants
          .map(id => id.toString())
          .filter(id => id !== userId);

        chatRemainingAdmins = (communityChat.admins || [])
          .map(id => id.toString())
          .filter(id => id !== userId && chatRemainingParticipants.includes(id));

        if (chatRemainingAdmins.length === 0 && chatRemainingParticipants.length > 0) {
          chatRemainingAdmins = [chatRemainingParticipants[0]];
        }

        await Chat.findByIdAndUpdate(communityChat._id, {
          $pull: { participants: req.user._id },
          $set: { admins: chatRemainingAdmins },
        });
      }
    }
    if (community.rooms?.length) {
      await Chat.updateMany(
        { _id: { $in: community.rooms } },
        { $pull: { participants: req.user._id, admins: req.user._id } }
      );
    }

    await emitCommunityMembersUpdated(req, community, 'left', req.user._id);

    const io = req.app.get('io');
    if (io && communityChat) {
      io.to(`chat:${communityChat._id}`).emit('chat:member-left', {
        chatId: communityChat._id.toString(),
        userId,
        userName: req.user.name,
        participants: chatRemainingParticipants,
        admins: chatRemainingAdmins,
      });
      io.to(`user:${userId}`).emit('chat:removed', {
        chatId: communityChat._id.toString(),
        reason: 'left_community',
      });
    }

    res.json({
      success: true,
      message: 'You left the community',
      memberCount: community.memberCount,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/:id', protect, async (req, res) => {
  try {
    const community = await Community.findById(req.params.id);
    if (!community) {
      return res.status(404).json({ success: false, message: 'Community not found' });
    }
    if (String(community.creator) !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Only the community owner can permanently delete it',
      });
    }

    const communityId = community._id.toString();
    const chatIds = [...new Set(
      [community.chat, ...(community.rooms || [])]
        .filter(Boolean)
        .map(chatId => chatId.toString())
    )];
    const chats = chatIds.length
      ? await Chat.find({ _id: { $in: chatIds } }).select('participants')
      : [];
    const affectedUserIds = [...new Set([
      ...(community.members || []).map(id => id.toString()),
      ...chats.flatMap(chat => (chat.participants || []).map(id => id.toString())),
    ])];

    if (chatIds.length) {
      await Message.deleteMany({ chat: { $in: chatIds } });
      await Chat.deleteMany({ _id: { $in: chatIds } });
    }
    await User.updateMany(
      { communities: community._id },
      { $pull: { communities: community._id } }
    );
    await Community.deleteOne({ _id: community._id });

    const io = req.app.get('io');
    if (io) {
      io.emit('community:deleted', { communityId, name: community.name });
      for (const userId of affectedUserIds) {
        for (const chatId of chatIds) {
          io.to(`user:${userId}`).emit('chat:removed', {
            chatId,
            reason: 'community_deleted',
            communityId,
          });
        }
      }
    }

    res.json({ success: true, message: 'Community permanently deleted' });
  } catch (err) {
    console.error('Failed to permanently delete community:', err);
    res.status(500).json({ success: false, message: 'Failed to delete community' });
  }
});

 
router.post('/:id/add-member', protect, async (req, res) => {
  try {
    const { username } = req.body;
    const community = await Community.findById(req.params.id);
    if (!community.admins.includes(req.user._id) && community.creator.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const User = require('../models/User');
    const userToAdd = await User.findOne({ username });
    if (!userToAdd) return res.status(404).json({ success: false, message: 'User not found' });

    if (community.members.some(id => id.toString() === userToAdd._id.toString())) {
      return res.status(400).json({ success: false, message: 'Already a member' });
    }

    community.members.push(userToAdd._id);
    community.memberCount = community.members.length;
    await community.save();

    if (community.chat) {
      await Chat.findByIdAndUpdate(community.chat, { $addToSet: { participants: userToAdd._id } });
    }

    await emitCommunityMembersUpdated(req, community, 'added', userToAdd._id);

    res.json({ success: true, message: 'User added' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

 
router.get('/:id', protect, async (req, res) => {
  try {
    const community = await Community.findById(req.params.id)
      .populate('creator', 'name username avatar')
      .populate('members', 'name username avatar isOnline')
      .populate('rooms', 'name lastMessage participants');
    if (!community) return res.status(404).json({ success: false, message: 'Not found' });

    community.memberCount = community.members.length;
    res.json({ success: true, community });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

 
router.post('/:id/kick/:userId', protect, async (req, res) => {
  try {
    const community = await Community.findById(req.params.id);
    if (!community) return res.status(404).json({ success: false, message: 'Not found' });

     
    if (!community.admins.includes(req.user._id) && community.creator.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    community.members = community.members.filter(m => m.toString() !== req.params.userId);
    community.memberCount = community.members.length;
    await community.save();

     
    await Chat.findByIdAndUpdate(community.chat, { $pull: { participants: req.params.userId } });
    if (community.rooms?.length) {
      await Chat.updateMany({ _id: { $in: community.rooms } }, { $pull: { participants: req.params.userId } });
    }

    await emitCommunityMembersUpdated(req, community, 'removed', req.params.userId);

    res.json({ success: true, message: 'Member removed' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

 
router.post('/:id/rooms', protect, async (req, res) => {
  try {
    const community = await Community.findById(req.params.id);
    if (!community) return res.status(404).json({ success: false, message: 'Not found' });

    if (!community.admins.includes(req.user._id) && community.creator.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const { name } = req.body;
    const room = await Chat.create({
      name,
      isGroup: true,
      participants: community.members,  
      admins: [req.user._id],
    });

    community.rooms.push(room._id);
    await community.save();

    res.status(201).json({ success: true, room });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

 
router.patch('/:id/rules', protect, async (req, res) => {
  try {
    const { rules } = req.body;
    const community = await Community.findById(req.params.id);
    if (!community.admins.includes(req.user._id) && community.creator.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    community.rules = rules;
    await community.save();
    res.json({ success: true, community });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
