const express = require('express');
const statusRouter = express.Router();
const upload = require('../config/multer');
const Status = require('../models/Status');
const Chat = require('../models/Chat');
const Message = require('../models/Message');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const fs = require('fs');
const path = require('path');

statusRouter.get('/', protect, async (req, res) => {
  try {
    const me = await User.findById(req.user._id);
    if (!me) {
      return res.status(401).json({ success: false, message: 'User not found' });
    }

    const friendIds = [me._id];
    if (Array.isArray(me.friends)) {
      me.friends.forEach(fId => {
        if (fId) friendIds.push(fId);
      });
    }

    const expiryCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await Status.deleteMany({ createdAt: { $lt: expiryCutoff } });

    const statuses = await Status.find({
      userId: { $in: friendIds },
      createdAt: { $gte: expiryCutoff },
    })
      .populate('userId', 'name username avatar avatarColor')
      .populate('reactions.user', 'name avatar avatarColor')
      .populate('replies.userId', 'name avatar')
      .populate('views', 'name avatar avatarColor')
      .populate('viewRecords.user', 'name avatar avatarColor')
      .sort({ createdAt: -1 });

    const grouped = {};
    statuses.forEach((s) => {
      if (!s.userId) return;

            const uid = s.userId._id ? s.userId._id.toString() : s.userId.toString();

            if (!grouped[uid]) {
        grouped[uid] = { 
          user: s.userId._id ? s.userId : { _id: uid, name: 'Unknown User' }, 
          statuses: [] 
        };
      }
      grouped[uid].statuses.push(s);
    });

    res.json({
      success: true,
      statusGroups: Object.values(grouped),
    });
  } catch (err) {
    console.error('❌ GET /status error:', err);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to fetch statuses',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});

statusRouter.post('/', protect, upload.fields([
  { name: 'file', maxCount: 1 },
  { name: 'songFile', maxCount: 1 },
]), async (req, res) => {
  try {
    const { type, content, bg } = req.body;
    if (!type) return res.status(400).json({ success: false, message: 'Type required' });

    const file = req.files?.file?.[0]?.filename;
    const songFile = req.files?.songFile?.[0]?.filename;

    const status = await Status.create({
      userId: req.user._id,
      type,
      content: content?.trim() || '',
      bg: bg || 'linear-gradient(135deg,#00c9b1,#1a8cff)',
      fileUrl: file ? `/uploads/${file}` : null,
      songUrl: songFile ? `/uploads/${songFile}` : null,
      fileName: req.files?.file?.[0]?.originalname,
      songFileName: req.files?.songFile?.[0]?.originalname,
    });

    await status.populate('userId', 'name username avatar avatarColor');
    const io = req.app.get('io');
    if (io) {
      const owner = await User.findById(req.user._id).select('friends');
      for (const friendId of owner?.friends || []) {
        io.to(`user:${friendId}`).emit('status:new', status);
      }
    }

    res.status(201).json({ success: true, status });
  } catch (err) {
    console.error('❌ POST / status error:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

statusRouter.put('/:id/reaction', protect, async (req, res) => {
  try {
    const { reactionType } = req.body;
    await Status.findByIdAndUpdate(req.params.id, {
      $pull: { reactions: { user: req.user._id } }
    });

    const status = await Status.findByIdAndUpdate(
      req.params.id,
      { $push: { reactions: { user: req.user._id, type: reactionType } } },
      { new: true }
    )
      .populate('userId', 'name username avatar avatarColor')
      .populate('reactions.user', 'name avatar avatarColor')
      .populate('replies.userId', 'name avatar')
      .populate('views', 'name avatar avatarColor')
      .populate('viewRecords.user', 'name avatar avatarColor');

    const io = req.app.get('io');
    if (io) io.emit('status:updated', status);
    res.json({ success: true, status });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

statusRouter.put('/:id/view', protect, async (req, res) => {
  try {
    const status = await Status.findById(req.params.id);
    if (!status) return res.status(404).json({ success: false, message: 'Status not found' });

    if (status.userId.toString() === req.user._id.toString()) {
      return res.json({ success: true, message: 'Owner view' });
    }

    const viewedAt = new Date();
    const viewedStatus = await Status.findOneAndUpdate(
      {
        _id: req.params.id,
        'viewRecords.user': { $ne: req.user._id },
      },
      {
        $addToSet: { views: req.user._id },
        $push: {
          viewRecords: {
            user: req.user._id,
            viewedAt,
          },
        },
      }
    );

    if (viewedStatus) {
      const io = req.app.get('io');
      if (io) {
        io.to(`user:${status.userId}`).emit('status:viewed', {
          statusId: status._id.toString(),
          viewer: {
            _id: req.user._id,
            name: req.user.name,
            avatar: req.user.avatar,
            avatarColor: req.user.avatarColor,
          },
          viewedAt,
        });
      }
    }

    res.json({ success: true, viewed: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

statusRouter.post('/:id/reply', protect, async (req, res) => {
  try {
    const messageText = typeof req.body.message === 'string' ? req.body.message.trim() : '';
    if (!messageText) {
      return res.status(400).json({ success: false, message: 'Reply cannot be empty' });
    }

    const status = await Status.findById(req.params.id);
    if (!status) {
      return res.status(404).json({ success: false, message: 'Status not found' });
    }

    const ownerId = String(status.userId);
    if (ownerId === String(req.user._id)) {
      return res.status(400).json({ success: false, message: 'You cannot reply to your own status' });
    }

    const owner = await User.findById(ownerId).select('name username avatar avatarColor');
    if (!owner) {
      return res.status(404).json({ success: false, message: 'Status owner not found' });
    }

    let chat = await Chat.findOne({
      isGroup: false,
      isAI: false,
      participants: { $all: [req.user._id, owner._id], $size: 2 },
    });

    if (!chat) {
      chat = await Chat.create({
        participants: [req.user._id, owner._id],
      });
    }

    const message = await Message.create({
      chat: chat._id,
      sender: req.user._id,
      content: messageText,
      statusReply: {
        statusId: String(status._id),
        ownerId,
        ownerName: owner.name || '',
        statusType: status.type,
        preview: status.content || status.fileName || '',
        fileUrl: status.fileUrl || '',
        background: status.bg || '',
      },
      readBy: [req.user._id],
    });

    if (!Array.isArray(status.replies)) status.replies = [];
    status.replies.push({ userId: req.user._id, message: messageText });
    try {
      await status.save();
    } catch (err) {
      await Message.deleteOne({ _id: message._id });
      throw err;
    }

    await Chat.findByIdAndUpdate(chat._id, {
      lastMessage: message._id,
      updatedAt: new Date(),
    });

    const populatedMessage = await message.populate('sender', 'name username avatar avatarColor');
    await status.populate([
      { path: 'userId', select: 'name username avatar avatarColor' },
      { path: 'reactions.user', select: 'name avatar avatarColor' },
      { path: 'replies.userId', select: 'name avatar' },
      { path: 'views', select: 'name avatar avatarColor' },
      { path: 'viewRecords.user', select: 'name avatar avatarColor' },
    ]);

    const io = req.app.get('io');
    if (io) {
      const chatId = String(chat._id);
      const participants = chat.participants.map(id => `user:${id}`);
      io.to([`chat:${chatId}`, ...participants]).emit('message:new', {
        chatId,
        message: populatedMessage,
      });
      io.emit('status:updated', status);
    }
    res.status(201).json({ success: true, status, message: populatedMessage });
  } catch (err) {
    console.error('Failed to send status reply:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

statusRouter.delete('/:id', protect, async (req, res) => {
  try {
    const status = await Status.findOne({ _id: req.params.id, userId: req.user._id });
    if (!status) return res.status(404).json({ success: false, message: 'Not found or unauthorized' });

    const cleanup = (url) => {
      if (!url) return;
      const fullPath = path.join(__dirname, '..', url);
      if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
    };
    cleanup(status.fileUrl);
    cleanup(status.songUrl);

    await Status.findByIdAndDelete(req.params.id);
    const io = req.app.get('io');
    if (io) io.emit('status:deleted', { statusId: req.params.id });
    res.json({ success: true, message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = statusRouter;