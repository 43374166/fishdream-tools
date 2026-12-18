// store/markdownSlice.ts
import type { PayloadAction } from '@reduxjs/toolkit';
import { createSlice } from '@reduxjs/toolkit';

export interface MarkdownState {
  content: string;
  lastUpdated: number;
}

// 更健壮的localStorage处理
const loadFromLocalStorage = (): MarkdownState => {
  const defaultState = {
    content: '# 初始内容\n\n开始编辑...',
    lastUpdated: 0,
  };

  try {
    const saved = localStorage.getItem('markdownState');
    if (!saved) return defaultState;

    const parsed = JSON.parse(saved);
    if (typeof parsed.content !== 'string' || typeof parsed.lastUpdated !== 'number') {
      return defaultState;
    }

    return parsed;
  } catch (e) {
    console.error('加载localStorage失败:', e);
    return defaultState;
  }
};

const initialState: MarkdownState = loadFromLocalStorage();

const markdownSlice = createSlice({
  name: 'markdown',
  initialState,
  reducers: {
    updateMarkdown: (state, action: PayloadAction<string>) => {
      state.content = action.payload;
      state.lastUpdated = Date.now();

      try {
        localStorage.setItem('markdownState', JSON.stringify({
          content: state.content,
          lastUpdated: state.lastUpdated
        }));
      } catch (e) {
        console.error('保存到localStorage失败:', e);
      }
    },
    clearMarkdown: (state) => {
      state.content = '# 初始内容\n\n开始编辑...';
      state.lastUpdated = Date.now();
      try {
        localStorage.removeItem('markdownState');
      } catch (e) {
        console.error('清除localStorage失败:', e);
      }
    },
    loadMarkdown: (state) => {
      const savedState = loadFromLocalStorage();
      state.content = savedState.content;
      state.lastUpdated = savedState.lastUpdated;
    }
  },
});

export const { updateMarkdown, clearMarkdown, loadMarkdown } = markdownSlice.actions;
export default markdownSlice.reducer;
