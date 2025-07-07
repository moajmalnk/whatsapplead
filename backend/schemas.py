from typing import List, Optional
from datetime import datetime
from pydantic import BaseModel,validator

# User schemas
class SessionCreateRequest(BaseModel):
    session_id: int = 0

class SessionResponse(BaseModel):
    name: str
    user_id: int
    id: int
    status: str
    user_name: str
    last_connected: Optional[datetime] = None
    created_at: Optional[datetime] = None
    updated_at:Optional[datetime] = None
  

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
    status: str
    last_connected: Optional[datetime] = None
    user: Optional[User] = None
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True

# Contact schemas
class ContactBase(BaseModel):
    chat: str
    phone: str
    name: str
    message_time: Optional[str] = None

# class ContactCreate(ContactBase):
#     agent: str
#     session: str

class ContactOld(ContactBase):
    id: int
    agent: str
    session: str

    class Config:
        from_attributes = True

class Contact(BaseModel):
    user: str
    session: str
    name: str
    phone_number: str
    whatsapp_id: str
    message_time: str

    class Config:
        from_attributes = True

class ContactCreate(Contact):
    updated_at: datetime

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
    sender: str
    message: str
    timestamp: str
    message_type: str
    is_outgoing: bool
    is_disappearing: bool
    is_forwarded: bool

class Conversation(BaseModel):
    conversation_id: int
    name: str
    unread_count : int
    last_message_time : str
    messages: Optional[List[Message]]

class Message(BaseModel):
    id: Optional[int]
    session_id: int
    message_id: str
    from_number: str
    to_number: str
    body: Optional[str] = None
    type: str
    timestamp: int
    is_group_msg: Optional[int] = 0
    group_name: Optional[str] = None
    sender_name: Optional[str] = None
    media_path: Optional[str] = None
    from_me: Optional[int] = 0
    direction: Optional[str] = "received"
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True

class MediaPathRequest(BaseModel):
    media_path: str