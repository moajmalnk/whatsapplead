import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { jwtDecode } from 'jwt-decode';
import { type ClassValue as CVType } from 'clsx';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export type Role = 'owner' | 'collaborator';

export type User = {
  id: string;
  full_name: string;
  role: Role;
};

export type Session = {
  id: number;
  name: string;
  status: string;
  user_id: number;
  user: User;
  last_connected: string;
  created_at: string;
  updated_at: string;
};

export type Collaborator = {
  id: string;
  email: string;
  status: 'active' | 'pending';
  session_id?: string;
  created_at: string;
};

export type Message = {
  sender: string;
  message: string;
  timestamp: string;
  message_type: string
  is_outgoing: boolean
  is_disappearing: boolean
  is_forwarded: boolean
};

export type ChatSession = {
  conversation_id: number;
  name: string;
  unread_count: number;
  last_message_time: string;
  messages: Message[];
};

export type Contact = {
  user: string;
  session:string;
  whatsapp_id: string;
  name: string;
  phone_number: string;
  message_time: string
};

export function parseJwt(token: string): User | null {
  try {
    const decoded = jwtDecode<{
      sub: string;
      full_name: string;
      role: Role;
      exp: number;
    }>(token);
    
    // Check if token is expired
    const currentTime = Date.now() / 1000;
    if (decoded.exp < currentTime) {
      return null;
    }
    
    return {
      id: decoded.sub,
      full_name: decoded.full_name,
      role: decoded.role,
    };
  } catch (error) {
    console.error('Error parsing JWT token:', error);
    return null;
  }
}

export function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function getStatusColor(status: string): string {
  switch (status) {
    case 'active':
      return 'bg-green-500';
    case 'inactive':
      return 'bg-red-500';
    case 'connecting':
      return 'bg-yellow-500';
    case 'pending':
      return 'bg-blue-500';
    default:
      return 'bg-gray-500';
  }
}