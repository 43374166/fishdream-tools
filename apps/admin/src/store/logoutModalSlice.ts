import { createSlice, PayloadAction } from '@reduxjs/toolkit';

export interface LogoutModalState {
  visible: boolean;
  message: string;
}

const initialState: LogoutModalState = {
  visible: false,
  message: '',
};

const logoutModalSlice = createSlice({
  name: 'logoutModal',
  initialState,
  reducers: {
    showLogoutModal: (state, action: PayloadAction<string>) => {
      state.visible = true;
      state.message = action.payload;
    },
    hideLogoutModal: (state) => {
      state.visible = false;
      state.message = '';
    },
  },
});

export const { showLogoutModal, hideLogoutModal } = logoutModalSlice.actions;
export default logoutModalSlice.reducer;