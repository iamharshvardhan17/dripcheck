import { usePathname } from 'next/navigation';

/** The page we are on, like "/wardrobe". In the phone app addresses end with a slash; here they never do. */
export const usePath = () => usePathname().replace(/\/+$/, '') || '/';
