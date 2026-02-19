import { create } from 'zustand';
import * as authApi from '../api/authApi';

const stored = () => {
  try { return JSON.parse(localStorage.getItem('user')); }
  catch { return null; }
};

const useAuthStore = create((set) => ({
  user:    stored(),
  token:   localStorage.getItem('token') || null,
  loading: false,

  login: async (credentials) => {
    set({ loading: true });
    try {
      const { data } = await authApi.login(credentials);
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      set({ user: data.user, token: data.token, loading: false });
      return data;
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  register: async (credentials) => {
    set({ loading: true });
    try {
      const { data } = await authApi.register(credentials);
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      set({ user: data.user, token: data.token, loading: false });
      return data;
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  logout: () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    set({ user: null, token: null });
  },

  setUser: (user) => {
    localStorage.setItem('user', JSON.stringify(user));
    set({ user });
  },
}));

export default useAuthStore;
