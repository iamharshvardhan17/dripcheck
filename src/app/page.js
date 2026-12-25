import AppShell from '@/components/AppShell';
import Landing from '@/components/Landing';

// The website opens on the welcome page, the phone app (npm run build:app) goes straight to Home
export default process.env.CAPSUL_APP === '1' ? AppShell : Landing;
