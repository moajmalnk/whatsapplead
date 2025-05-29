from typing import List, Optional
from datetime import datetime
from pydantic import BaseModel

# User schemas
class UserBase(BaseModel):
    whatsapp_number: int
    owner_whatsapp_number :Optional[str] = None
    full_name: str
    role: str

class UserCreate(UserBase):
    password: str

class User(UserBase):
    id: int
    is_active: bool
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True

# WhatsApp Session schemas
class WhatsAppSessionBase(BaseModel):
    name: str
    user_id: int

class WhatsAppSession(WhatsAppSessionBase):
    id: int
    is_active: bool
    last_connected: Optional[datetime] = None
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True

# Contact schemas
class ContactBase(BaseModel):
    name: str
    phone_number: str
    whatsapp_id: Optional[str] = None
    notes: Optional[str] = None

class ContactCreate(ContactBase):
    session_id: int

class Contact(ContactBase):
    id: int
    user_id: int
    session_id: int
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True

# Token schemas
class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    whatsapp_number: Optional[str] = None
    role: Optional[str] = None

# QR Code Response
class QRCodeResponse(BaseModel):
    qr_code: str

class Message(BaseModel):
    id: int
    sender: str
    text: str
    timestamp: str

class Conversation(BaseModel):
    conversation_id: int
    name: str
    unread_count : int
    last_message_time : str
    messages: Optional[List[Message]]
