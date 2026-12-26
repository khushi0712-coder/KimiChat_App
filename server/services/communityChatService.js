const Chat = require('../models/Chat');

const ensureCommunityChat = async (community) => {
  let chat = community.chat ? await Chat.findById(community.chat) : null;
  const memberIds = community.members.map(id => id.toString());
  const adminIds = (community.admins || []).map(id => id.toString());
  const fallbackAdmin = community.creator ? community.creator.toString() : null;
  const normalizedAdmins = adminIds.length
    ? adminIds
    : fallbackAdmin
      ? [fallbackAdmin]
      : [];

  if (!chat) {
    chat = await Chat.create({
      name: `${community.name} Community`,
      description: community.description || '',
      isGroup: true,
      participants: memberIds,
      admins: normalizedAdmins,
    });
    community.chat = chat._id;
    await community.save();
  } else {
    chat = await Chat.findByIdAndUpdate(
      chat._id,
      {
        $set: {
          isGroup: true,
          name: chat.name || `${community.name} Community`,
          admins: normalizedAdmins,
        },
        $addToSet: { participants: { $each: memberIds } },
      },
      { new: true }
    );
  }

  return chat.populate(
    'participants',
    'name username avatar avatarColor isOnline lastSeen'
  );
};

module.exports = { ensureCommunityChat };
