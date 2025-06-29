import { Session, Collaborator, Contact, ChatSession } from './utils';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
const JS_API_URL = process.env.NEXT_PUBLIC_REAL_API_URL || 'http://localhost:4000';

export function createMessageStream(sessionId: string, token: string): EventSource {
  const eventSource = new EventSource(
    `${JS_API_URL}/api/sessions/${sessionId}/stream`
  );
  
  // Optional: Add error handling
  eventSource.onerror = (error) => {
    console.error('EventSource error:', error);
  };

  return eventSource;
}

// Authentication API calls
export async function login(email: string, password: string) {
  const response = await fetch(`${API_URL}/auth/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      username: email, 
      password,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.detail || 'Login failed');
  }

  return response.json();
}

export async function register(whatsapp_number: string,full_name:string,role: string, password: string,owner_whatsapp_number?: string) {
  const response = await fetch(`${API_URL}/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      whatsapp_number,
      full_name,
      role,
      password,
      owner_whatsapp_number
    }),
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.detail || 'Registration failed');
  }

  return response.json();
}

// Session API calls
export async function getSessions(token: string): Promise<Session[]> {
  const response = await fetch(`${API_URL}/sessions`, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error('Failed to fetch sessions');
  }

  return response.json();
}

export async function getSession(id: number, token: string): Promise<Session> {
  const response = await fetch(`${API_URL}/sessions/${id}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error('Failed to fetch session');
  }

  return response.json();
}


// export function buildSessionUrl(sessionId: number, username: string,token:string) {
//   if (!token) {
//     throw new Error("Authentication token is missing.");
//   }

//   const baseUrl = `${API_URL}/sessions/${sessionId}_${username}/open`;
//   const url = `${baseUrl}?token=${encodeURIComponent(token)}`;
//   return url;
// }

export async function createSession(token: string, session_id: number = 0): Promise<Session> {
  const response = await fetch(`${JS_API_URL}/api/sessions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      sessionId: session_id,  
    }),
  });

  if (!response.ok) {
    throw new Error('Failed to create session');
  }

  return response.json();
}


export async function deleteSession(id: number, token: string): Promise<void> {
  const response = await fetch(`${API_URL}/sessions/${id}/delete`, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error('Failed to delete session');
  }
}

// Collaborator API calls
export async function getCollaborators(token: string): Promise<Collaborator[]> {
  const response = await fetch(`${API_URL}/auth/collaborators`, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error('Failed to fetch collaborators');
  }

  return response.json();
}

export async function inviteCollaborator(email: string, sessionId: string, token: string): Promise<Collaborator> {
  const response = await fetch(`${API_URL}/collaborators/invite`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ 
      email,
      session_id: sessionId 
    }),
  });

  if (!response.ok) {
    throw new Error('Failed to invite collaborator');
  }

  return response.json();
}

export async function removeCollaborator(id: string, token: string): Promise<void> {
  const response = await fetch(`${API_URL}/collaborators/${id}`, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error('Failed to remove collaborator');
  }
}

export async function assignSession(collaboratorId: string, sessionId: string, token: string): Promise<void> {
  const response = await fetch(`${API_URL}/collaborators/${collaboratorId}/assign`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ 
      session_id: sessionId 
    }),
  });

  if (!response.ok) {
    throw new Error('Failed to assign session');
  }
}

// QR Code handling
export async function getQRCode(sessionId: number, token: string): Promise<string> {
  const response = await fetch(`${JS_API_URL}/api/sessions/${sessionId}/qr`, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error('Failed to get QR code');
  }

  const data = await response.json();
  return data.qr_code;
}

export async function getSessionStatus(sessionId: number, token: string): Promise<string> {
  const response = await fetch(`${API_URL}/sessions/${sessionId}/status`, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error('Failed to connect session');
  }
  const data = await response.json();
  return data.status
}

export async function connectSession(sessionId: number, token: string): Promise<void> {
  const response = await fetch(`${API_URL}/sessions/${sessionId}/connect`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error('Failed to connect session');
  }
}

export async function getSessionChatData(sessionId: number, token: string): Promise<[ChatSession]> {
  const response = await fetch(`${API_URL}/sessions/${sessionId}/connect`, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error('Failed to connect session');
  }
  const data = await response.json();
  return data;
}

export async function disconnectSession(sessionId: number, token: string): Promise<void> {
  const response = await fetch(`${API_URL}/sessions/${sessionId}/disconnect`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error('Failed to disconnect session');
  }
}

export async function getContacts(token: string): Promise<[Contact]> {
  const response = await fetch(`${API_URL}/contacts`, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error('Failed to get contacts');
  }
  const data = await response.json();
  console.log('Fetched contacts:', data); 
  return data;
}


export async function getAllMessages(sessionId: string, skip = 0, limit = 500) {
  try {
    const res = await fetch(
      `${API_URL}/messages?session_id=${sessionId}&skip=${skip}&limit=${limit}`,
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    if (!res.ok) {
      throw new Error(`Failed to fetch messages: ${res.statusText}`);
    }

    const data = await res.json();
    return data;
  } catch (error: any) {
    console.error('Error fetching messages:', error.message);
    return null;
  }
}

export function getMedia(media: string): string {
  return `${API_URL}/media/${media}`;
}