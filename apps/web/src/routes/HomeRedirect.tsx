import { Navigate } from 'react-router-dom';
import { useAuthed } from '@/hooks/useAuthState';

const HomeRedirect = () => {
  const authed = useAuthed();
  return <Navigate to={authed ? '/contracts' : '/markdown-image'} replace />;
};

export default HomeRedirect;
