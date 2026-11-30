import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { setCredentials } from '../authSlice.js';
import axiosInstance from '../../../lib/axios.js';
import Spinner from '../../../components/ui/Spinner.jsx';
import { ROLES } from '../../../lib/constants.js';

export default function OAuthCallback() {
  const [searchParams] = useSearchParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    const code = searchParams.get('code');
    const error = searchParams.get('error');

    if (error || !code) {
      navigate(`/login?error=${encodeURIComponent(error || 'oauth_failed')}`, { replace: true });
      return;
    }

    // Exchange the one-time code for the access token — the raw token never
    // appears in the URL, so it can't leak into browser history, the Referer
    // header, or server logs.
    axiosInstance
      .post('/auth/oauth/exchange', { code })
      .then(({ data }) => {
        const { accessToken, user } = data.data;
        dispatch(setCredentials({ accessToken, user }));
        const role = user.role;
        if (role === ROLES.DOCTOR) navigate('/doctor/dashboard', { replace: true });
        else if (role === ROLES.ADMIN) navigate('/admin/dashboard', { replace: true });
        else navigate('/dashboard', { replace: true });
      })
      .catch(() => {
        navigate('/login?error=oauth_failed', { replace: true });
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex items-center justify-center min-h-screen flex-col gap-3">
      <Spinner size="lg" />
      <p className="text-sm text-neutral">Signing you in with Google…</p>
    </div>
  );
}
