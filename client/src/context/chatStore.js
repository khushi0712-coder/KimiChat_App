import { create } from 'zustand';
import api from '../utils/api';

const useChatStore = create((set, get) => ({
  chats: [],
  activeChat: null,
  messages: {},       
  typing: {},         
  unread: {},         
  invitations: [],    
  loading: false,

  addInvitation: (invite) => set(state => {
    if (state.invitations.some(i => i.roomId === invite.roomId)) return {};
    return { invitations: [invite, ...state.invitations] };
  }),

  removeInvitation: (roomId) => set(state => ({
    invitations: state.invitations.filter(i => i.roomId !== roomId)
  })),

  ensureAiChat: async () => {
    set({ loading: true });
    try {
      const res = await api.post('/chats/ai');
      const aiChat = res.data?.chat;
      if (!aiChat) throw new Error('AI chat was not returned by the server');

      set(state => ({
        chats: [
          aiChat,
          ...state.chats.filter(chat => !chat.isAI && String(chat._id) !== String(aiChat._id)),
        ],
        loading: false,
      }));
      return aiChat;
    } catch (error) {
      set({ loading: false });
      throw error;
    }
  },

  fetchChats: async ({ forceFresh = false } = {}) => {
    set({ loading: true });
    try {
      const res = await api.get('/chats', forceFresh ? { forceFresh: true } : {});
      let chats = res.data.chats || [];
      if (!chats.some(chat => chat.isAI)) {
        const aiRes = await api.post('/chats/ai');
        if (aiRes.data?.chat) chats = [aiRes.data.chat, ...chats];
      }

      const uniqueChats = [];
      let aiChatAdded = false;
      for (const chat of chats) {
        if (chat.isAI) {
          if (aiChatAdded) continue;
          aiChatAdded = true;
        }
        uniqueChats.push(chat);
      }

      set({ chats: uniqueChats, loading: false });
      return uniqueChats;
    } catch (error) {
      console.error('Failed to fetch chats:', error);
      set({ loading: false });
    }
    return [];
  },

  setActiveChat: (chat) => set({ activeChat: chat }),

  updateChatPresence: (userId, isOnline, lastSeen) => set(state => {
    const updateParticipant = participant => {
      if (!participant || String(participant._id || participant) !== String(userId)) return participant;
      return typeof participant === 'object'
        ? { ...participant, isOnline, lastSeen: lastSeen || participant.lastSeen }
        : participant;
    };

    const updateChat = chat => ({
      ...chat,
      participants: (chat.participants || []).map(updateParticipant),
    });

    return {
      chats: state.chats.map(updateChat),
      activeChat: state.activeChat ? updateChat(state.activeChat) : null,
    };
  }),

  removeChat: (chatId) => set(state => {
    const nextMessages = { ...state.messages };
    const nextUnread = { ...state.unread };
    const nextTyping = { ...state.typing };
    delete nextMessages[chatId];
    delete nextUnread[chatId];
    delete nextTyping[chatId];

    return {
      chats: state.chats.filter(chat => chat._id !== chatId),
      activeChat: state.activeChat?._id === chatId ? null : state.activeChat,
      messages: nextMessages,
      unread: nextUnread,
      typing: nextTyping,
    };
  }),

  updateChatParticipants: (chatId, participants, admins) => set(state => ({
    chats: state.chats.map(chat =>
      chat._id === chatId
        ? { ...chat, participants, admins }
        : chat
    ),
  })),

  openChat: (chat) => {
    set(state => {
      const exists = state.chats.some(c => c._id === chat._id);
      return {
        chats: exists ? state.chats : [chat, ...state.chats],
        activeChat: chat,
      };
    });
  },

  fetchMessages: async (chatId) => {
    try {
      const res = await api.get(`/chats/${chatId}/messages`);
      set(state => ({
        messages: { ...state.messages, [chatId]: res.data.messages },
        unread: { ...state.unread, [chatId]: 0 },
      }));
    } catch {}
  },

  sendMessage: async ({ chatId, senderId, content, type = 'text', fileUrl, sticker }) => {
    const tempMsg = {
      _id: 'temp_' + Date.now(),
      chat: chatId,
      sender: { _id: senderId },
      content,
      type,
      fileUrl,
      sticker,
      createdAt: new Date().toISOString(),
      readBy: [senderId],
      isOptimistic: true,
    };
    set(state => ({
      messages: {
        ...state.messages,
        [chatId]: [...(state.messages[chatId] || []), tempMsg],
      },
    }));

    try {
      const res = await api.post('/messages', { chatId, content, type, fileUrl, sticker });
      set(state => ({
        messages: {
          ...state.messages,
          [chatId]: [
            ...(state.messages[chatId] || []).filter(
              message => message._id !== tempMsg._id && message._id !== res.data.message._id
            ),
            res.data.message,
          ].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)),
        },
      }));
      return res.data.message;
    } catch {
      set(state => ({
        messages: {
          ...state.messages,
          [chatId]: (state.messages[chatId] || []).filter(m => m._id !== tempMsg._id),
        },
      }));
    }
  },

  addIncomingMessage: (message) => {
    const chatId = message.chat?._id || message.chat;
    set(state => {
      const existing = state.messages[chatId] || [];
      const isDuplicate = existing.some(m => m._id === message._id);
      if (isDuplicate) return {};
      const activeId = state.activeChat?._id;
      return {
        messages: { ...state.messages, [chatId]: [...existing, message] },
        unread: chatId !== activeId
          ? { ...state.unread, [chatId]: (state.unread[chatId] || 0) + 1 }
          : state.unread,
      };
    });
  },

  updateAIStream: (chatId, messageId, content) => {
    set(state => {
      const current = state.messages[chatId] || [];
      const updated = current.map(message =>
        String(message._id) === String(messageId)
          ? { ...message, content, isAI: true }
          : message
      );
      const updatedChats = state.chats.map(chat => {
        const lastMessageId = chat.lastMessage?._id || chat.lastMessage;
        if (String(chat._id) !== String(chatId) || String(lastMessageId) !== String(messageId)) {
          return chat;
        }

        const lastMessage = typeof chat.lastMessage === 'object' && chat.lastMessage
          ? chat.lastMessage
          : {};
        return {
          ...chat,
          lastMessage: { ...lastMessage, _id: messageId, content, isAI: true, type: lastMessage.type || 'text' },
        };
      });
      return { messages: { ...state.messages, [chatId]: updated }, chats: updatedChats };
    });
  },

  updateMessage: (message) => {
    const chatId = message.chat?._id || message.chat;
    if (!chatId) return;
    set(state => {
      const current = state.messages[chatId] || [];
      const hasMessage = current.some(item => String(item._id) === String(message._id));
      const updatedChats = state.chats.map(chat => {
        const lastMessageId = chat.lastMessage?._id || chat.lastMessage;
        if (String(chat._id) !== String(chatId) || String(lastMessageId) !== String(message._id)) {
          return chat;
        }
        return { ...chat, lastMessage: message };
      });
      if (!hasMessage && updatedChats.every((chat, index) => chat === state.chats[index])) return {};
      return {
        messages: hasMessage
          ? { ...state.messages, [chatId]: current.map(item => String(item._id) === String(message._id) ? message : item) }
          : state.messages,
        chats: updatedChats,
      };
    });
  },

  markMessagesRead: (chatId, userId) => {
    if (!chatId || !userId) return;
    const readerId = String(userId?._id || userId);
    set(state => {
      const current = state.messages[chatId] || [];
      let changed = false;
      const updated = current.map(message => {
        const readBy = message.readBy || [];
        if (readBy.some(reader => String(reader?._id || reader) === readerId)) return message;
        changed = true;
        return { ...message, readBy: [...readBy, userId] };
      });
      return changed
        ? { messages: { ...state.messages, [chatId]: updated } }
        : {};
    });
  },

  setTyping: (chatId, user, isTyping) => {
    set(state => {
      const current = state.typing[chatId] || [];
      const filtered = current.filter(u => u.userId !== user.userId);
      return {
        typing: {
          ...state.typing,
          [chatId]: isTyping ? [...filtered, user] : filtered,
        },
      };
    });
  },

  openDirectChat: async (userId) => {
    const res = await api.post('/chats/direct', { userId });
    const chat = res.data.chat;
    set(state => {
      const exists = state.chats.some(c => c._id === chat._id);
      return {
        chats: exists ? state.chats : [chat, ...state.chats],
        activeChat: chat,
      };
    });
    return chat;
  },

  leaveGroup: async (chatId) => {
    try {
      await api.delete(`/chats/${chatId}`);
      get().removeChat(chatId);
      return { success: true };
    } catch (err) {
      return {
        success: false,
        message: err.response?.data?.message || 'Failed to leave group',
      };
    }
  },

  updateChatLastMsg: (chatId, message) => {
    set(state => ({
      chats: state.chats.map(c =>
        c._id === chatId ? { ...c, lastMessage: message, updatedAt: message.createdAt } : c
      ).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)),
    }));
  },

  callLogs: JSON.parse(localStorage.getItem('kc_call_logs') || '[]'),
  addCallLog: (log) => {
    set(state => {
      const newLogs = [log, ...state.callLogs].slice(0, 50);
      localStorage.setItem('kc_call_logs', JSON.stringify(newLogs));
      return { callLogs: newLogs };
    });
  },
  clearCallLogs: () => {
    localStorage.removeItem('kc_call_logs');
    set({ callLogs: [] });
  },
}));

export default useChatStore;
