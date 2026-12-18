// authSlice.ts
import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { fetchLogin } from '@/api/Auth';
import { getToken, removeToken, setToken } from '@/utils/storage';

export interface AuthState {
  token: string | null;
  loginLoading: boolean;
  isLogin: boolean;
}

const initialState: AuthState = {
  token: getToken(),
  loginLoading: false,
  isLogin: Boolean(getToken()),
};

/**
 * 构造「未登录」状态。
 *
 * ⚠️ 必须是新对象，不能 `return initialState`：
 * createSlice 会把 initialState 冻结（dev 下 Immer freeze），且它在模块级被复用，
 * 直接返回同一个引用时 React-Redux 的 useSelector 可能拿不到变化，
 * 表现为「清了 token 但守卫仍然认为已登录」—— 这正是登录页被弹回首页的原因之一。
 */
const loggedOutState = (): AuthState => ({
  token: null,
  loginLoading: false,
  isLogin: false,
});

export const login = createAsyncThunk(
  'auth/login',
  async (loginForm: Api.Auth.PwdLoginForm, { rejectWithValue }) => {
    try {
      const { data, error } = await fetchLogin(loginForm);

      if (error) {
        return rejectWithValue(error);
      }
      if(data?.token) {
        setToken(data?.token);
      }
      return data;
    } catch (error) {
      return rejectWithValue(error);
    }
  }
);

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    /**
     * 退出登录（手动点退出 / 收到 401 / token 被别处清掉）。
     *
     * 只做一件事：把认证状态清空并同步 localStorage。
     * **不要在这里 navigate** —— 跳转由路由守卫（RequireAuth）根据这个状态完成，
     * 这样「无 token」这件事永远只有一条处理路径，不会再出现
     * 「某个入口忘了跳转」或「两个入口同时跳、互相打断」。
     */
    resetAuthStore: () => {
      removeToken();
      return loggedOutState();
    },

    logout: () => {
      removeToken();
      return loggedOutState();
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(login.pending, (state) => {
        state.loginLoading = true;
      })
      .addCase(login.fulfilled, (state, action) => {
        // payload 理论上必定有 token（否则后端不可能返回成功），
        // 但请求层的返回类型是 data?: T | null，这里按「可能为空」防御一次，
        // 避免万一后端改了响应体时在 reducer 里抛错把整个登录流程打断。
        const { token } = action.payload ?? {};

        // 未返回 token 时不写入登录态，避免存入非法 token
        if (!token) {
          state.loginLoading = false;
          return;
        }

        state.token = token;
        state.isLogin = true;
        state.loginLoading = false;
        setToken(token);
      })
      .addCase(login.rejected, (state) => {
        state.loginLoading = false;
      });
  },
});

export const { resetAuthStore, logout } = authSlice.actions;
export default authSlice.reducer;
