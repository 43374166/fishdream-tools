import React from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '@/store/store';
import { hideLogoutModal } from '@/store/logoutModalSlice';
import LogoutModal from './LogoutModal';

const GlobalLogoutModal: React.FC = () => {
  const dispatch = useDispatch();
  const { visible, message } = useSelector((state: RootState) => state.logoutModal);

  const handleClose = () => {
    dispatch(hideLogoutModal());
  };

  return (
    <LogoutModal
      visible={visible}
      message={message}
      onClose={handleClose}
    />
  );
};

export default GlobalLogoutModal;