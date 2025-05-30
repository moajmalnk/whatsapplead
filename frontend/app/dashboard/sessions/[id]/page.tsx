import SessionChatsClient from './SessionChatsClient';
import { getSessions } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

// Server component can export generateStaticParams
export async function generateStaticParams() {
  try {
    // Fetch sessions from API to generate static params
    const { user, token } = useAuth();
    const sessions = await getSessions(token!);
    return sessions.map((session: any) => ({
      id: session.id,
    }));
  } catch (error) {
    console.error('Failed to fetch sessions for static generation:', error);
    // Return some default session IDs as fallback
    return [
      { id: 1 },
      { id: 2 },
      { id: 3 },
    ];
  }
}

interface PageProps {
  params: {
    id: number;
  };
}

export default function SessionChatsPage({ params }: PageProps) {
  return <SessionChatsClient sessionId={params.id} />;
}