import { useSelector } from 'react-redux';
import { RootState } from '@/store/store';
import { getToken } from '@/utils/storage';

export const useAuthed = (): boolean => {
  const { isLogin, token } = useSelector((state: RootState) => state.auth);
  return isLogin && Boolean(token) && Boolean(getToken());
};
