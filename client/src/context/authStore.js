import { create } from 'zustand';
import api from '../utils/api';
import { initSocket, disconnectSocket } from '../utils/socket';
import useChatStore from './chatStore';

let initializationPromise = null;

const readStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem('kimi_user') || localStorage.getItem('user') || 'null');
  } catch (_) {
    return null;
  }
};

const readStoredToken = () =>
  localStorage.getItem('kimi_token') || localStorage.getItem('token') || null;

const persistSession = (token, user) => {
  localStorage.setItem('kimi_token', token);
  localStorage.setItem('token', token);
  localStorage.setItem('kimi_user', JSON.stringify(user));
  localStorage.setItem('user', JSON.stringify(user));
};

const clearStoredSession = () => {
  localStorage.removeItem('kimi_token');
  localStorage.removeItem('kimi_user');
  localStorage.removeItem('token');
  localStorage.removeItem('user');
};

const useAuthStore = create((set, get) => ({
  user: readStoredUser(),
  token: readStoredToken(),
  loading: false,
  error: null,
  initialized: false,

  setUser: (user) => {
    localStorage.setItem('kimi_user', JSON.stringify(user));
    localStorage.setItem('user', JSON.stringify(user));
    set({ user });
  },

  setSession: (token, user) => {
    if (!token || !user?._id) {
      throw new Error('Invalid authentication response');
    }

    persistSession(token, user);
    initSocket(user._id);
    set({ token, user, loading: false, error: null, initialized: true });
  },

  clearSession: () => {
    clearStoredSession();
    disconnectSocket();
    set({
      user: null,
      token: null,
      loading: false,
      error: null,
      initialized: true,
    });
  },

  register: async (data) => {
    set({ loading: true, error: null });
    try {
      const res = await api.post('/auth/register', data);
      const { token, user } = res.data;
      get().setSession(token, user);
      return { success: true };
    } catch (err) {
      const msg = err.response?.data?.message || 'Registration failed';
      set({ error: msg, loading: false });
      return { success: false, message: msg };
    }
  },

  login: async (email, password) => {
    set({ loading: true, error: null });
    try {
      const res = await api.post('/auth/login', { email, password });
      const { token, user } = res.data;
      get().setSession(token, user);
      return { success: true };
    } catch (err) {
      const msg = err.response?.data?.message || 'Login failed';
      set({ error: msg, loading: false });
      return { success: false, message: msg };
    }
  },

  verifyOtp: async (phone, otp) => {
    set({ loading: true, error: null });
    try {
      const res = await api.post('/auth/verify-otp', { phone, otp });
      const { token, user } = res.data;
      get().setSession(token, user);
      try {
        await useChatStore.getState().ensureAiChat();
      } catch (error) {
        console.error('Failed to ensure AI chat after OTP login:', error);
      }
      await useChatStore.getState().fetchChats();
      return { success: true };
    } catch (err) {
      const msg = err.response?.data?.message || 'OTP verification failed';
      set({ error: msg, loading: false });
      return { success: false, message: msg };
    }
  },

  logout: async () => {
    let result = { success: true };
    try {
      await api.post('/auth/logout');
    } catch (err) {
      result = {
        success: false,
        message: err.response?.data?.message || 'Logout request failed',
      };
    }
    get().clearSession();
    return result;
  },

  initAuth: () => {
    if (initializationPromise) return initializationPromise;

    initializationPromise = (async () => {
      const token = readStoredToken();
      if (!token) {
        get().clearSession();
        return false;
      }

      try {
        const res = await api.get('/auth/me');
        const { success, user } = res.data;
        if (!success || !user?._id) {
          throw new Error('Invalid session response');
        }

        get().setSession(token, user);
        return true;
      } catch (_) {
        get().clearSession();
        return false;
      }
    })();

    return initializationPromise;
  },
}));

export default useAuthStore;
