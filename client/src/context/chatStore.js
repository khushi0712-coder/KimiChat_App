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

  fetchChats: async ({ forceFresh = false } = {}) => {
    set({ loading: true });
    try {
      const res = await api.get('/chats', forceFresh ? { forceFresh: true } : {});
      let chats = res.data.chats;

      if (!chats.some(chat => chat.isAI)) {
        const aiRes = await api.post('/chats/ai');
        chats = [aiRes.data.chat, ...chats];
      }

      set({ chats, loading: false });
      return chats;
    } catch { set({ loading: false }); }
    return [];
  },

  setActiveChat: (chat) => set({ activeChat: chat }),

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

  updateMessage: (message) => {
    const chatId = message.chat?._id || message.chat;
    if (!chatId) return;
    set(state => {
      const current = state.messages[chatId] || [];
      if (!current.some(item => item._id === message._id)) return {};
      return {
        messages: {
          ...state.messages,
          [chatId]: current.map(item => item._id === message._id ? message : item),
        },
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
