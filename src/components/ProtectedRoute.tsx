import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import KenyaMark from '@/components/KenyaMark';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-red-950 to-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 bg-[#18223A] rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg animate-pulse">
            <KenyaMark className="w-11 h-11 text-[#EEF0EF]" dotStroke="#18223A" />
          </div>
          <div className="text-white text-xl mb-2">Verifying Access...</div>
          <div className="text-gray-400">Please wait while we check your credentials</div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/sys-mgmt-portal-auth" replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;
