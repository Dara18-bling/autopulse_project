import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getRoleHomePath } from '../ProtectedRoute';

export function useBookingNavigation() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  const bookService = useCallback(
    (serviceTypeId?: number) => {
      if (loading) {
        return;
      }

      if (!user) {
        navigate('/login');
        return;
      }

      if (user.role === 'CUSTOMER' || user.role === 'WORKSHOP_MANAGER') {
        navigate(
          '/reservations',
          serviceTypeId ? { state: { serviceTypeId } } : undefined,
        );
        return;
      }

      navigate(getRoleHomePath(user.role));
    },
    [loading, navigate, user],
  );

  return { bookService, sessionLoading: loading };
}
