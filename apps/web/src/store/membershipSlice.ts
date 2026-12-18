import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { fetchMembershipStatus } from '@/api/Membership';

export interface MembershipState {
  status: Api.Membership.Status | null;
  loading: boolean;
  error: string | null;
}

const initialState: MembershipState = {
  status: null,
  loading: false,
  error: null,
};

export const refreshMembershipStatus = createAsyncThunk(
  'membership/fetchStatus',
  async (_, { rejectWithValue }) => {
    const { data, error } = await fetchMembershipStatus();
    if (error || !data) return rejectWithValue(error || '会员状态加载失败');
    return data;
  }
);

const membershipSlice = createSlice({
  name: 'membership',
  initialState,
  reducers: {
    clearMembershipStatus: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(refreshMembershipStatus.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(refreshMembershipStatus.fulfilled, (state, action) => {
        state.loading = false;
        state.status = action.payload;
      })
      .addCase(refreshMembershipStatus.rejected, (state, action) => {
        state.loading = false;
        state.error = (action.payload as string) || '会员状态加载失败';
      });
  },
});

export const { clearMembershipStatus } = membershipSlice.actions;
export default membershipSlice.reducer;
